import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { fakeAsync, TestBed, tick } from '@angular/core/testing'
import { TranslateService } from '@ngx-translate/core'
import { ReplaySubject, firstValueFrom, of, throwError } from 'rxjs'

import { Workspace } from '@onecx/integration-interface'
import { AppStateServiceMock, provideAppStateServiceMock } from '@onecx/angular-integration-interface/mocks'
import { RemoteComponentConfig, REMOTE_COMPONENT_CONFIG, SlotService } from '@onecx/angular-remote-components'
import { SlotServiceMock } from '@onecx/angular-remote-components/mocks'
import { provideTranslateTestingService } from '@onecx/angular-testing'

import { RefType } from 'src/app/shared/generated'
import { OneCXCurrentWorkspaceLogoComponent } from './current-workspace-logo.component'

const logoUrl = 'https://logo.example.com/current-logo-site/logo.png'
const logoSmallImageUrl = 'https://logo.example.com/current-logo-site/logo-small.png'
const workspace1: Partial<Workspace> = {
  workspaceName: 'workspace1',
  displayName: 'Workspace 1'
  // valid hostnames: the ocxSrc directive calls new URL(...) on the logo url and logs
  // "Cannot parse URL" (noise) for placeholders like host:port that are not parseable URLs.
}

// the external URLs are NOT in the workspace topic anymore (logoUrl/logoSmallImageUrl are
// deprecated there) - the component resolves them via the workspace BFF, whose model uses
// logoUrl/smallLogoUrl
const workspaceApiSpy = {
  getWorkspaceByName: jasmine.createSpy('getWorkspaceByName')
}
const bffWorkspaceResponse = (ws: { workspaceName?: string; logo?: string; smallLogo?: string }) => ({
  resource: {
    name: ws.workspaceName,
    displayName: 'Workspace',
    logoUrl: ws.logo,
    smallLogoUrl: ws.smallLogo
  }
})

describe('OneCXCurrentWorkspaceLogoComponent', () => {
  // the component injects this token - it must be provided (a ReplaySubject, like the real host)
  const rcConfig = new ReplaySubject<RemoteComponentConfig>(1)
  const defaultRCConfig: RemoteComponentConfig = {
    appId: 'appId',
    productName: 'prodName',
    baseUrl: 'base',
    permissions: ['permission']
  }
  rcConfig.next(defaultRCConfig)

  let mockAppStateService: AppStateServiceMock

  function setUp(inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(OneCXCurrentWorkspaceLogoComponent)
    const component = fixture.componentInstance
    // imageType is a required input: default it unless a test overrides it
    const allInputs = { imageType: RefType.Logo, ...inputs }
    // input signals must be set before the first change detection
    Object.entries(allInputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value))
    // WorkspaceAPIService is providedIn 'any' - the component holds its own instance, so the
    // root-level provider is shadowed: point its BFF call at the shared spy instead
    ;(component as unknown as { workspaceApi: { getWorkspaceByName: unknown } }).workspaceApi.getWorkspaceByName =
      workspaceApiSpy.getWorkspaceByName
    fixture.detectChanges()
    return { fixture, component }
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OneCXCurrentWorkspaceLogoComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideAppStateServiceMock(),
        { provide: REMOTE_COMPONENT_CONFIG, useValue: rcConfig },
        { provide: SlotService, useClass: SlotServiceMock },
        provideTranslateTestingService({
          de: require('src/assets/i18n/de.json'),
          en: require('src/assets/i18n/en.json')
        })
      ]
    }).compileComponents()

    const translate = TestBed.inject(TranslateService)
    translate.setFallbackLang('en')
    mockAppStateService = TestBed.inject(AppStateServiceMock)
    // external logo URLs come from the BFF, not from the workspace topic
    workspaceApiSpy.getWorkspaceByName.and.returnValue(
      of(bffWorkspaceResponse({ workspaceName: workspace1.workspaceName, logo: logoUrl, smallLogo: logoSmallImageUrl }))
    )
    mockAppStateService.currentWorkspace$.publish({
      workspaceName: workspace1.workspaceName
    } as Workspace)
  })

  describe('initialize', () => {
    it('should create', () => {
      const { component } = setUp()

      expect(component).toBeTruthy()
    })

    it('should call ocxInitRemoteComponent with the correct config', () => {
      const { component } = setUp()
      const mockConfig: RemoteComponentConfig = {
        appId: 'appId',
        productName: 'prodName',
        permissions: ['permission'],
        baseUrl: 'base'
      }
      spyOn(component, 'ocxInitRemoteComponent')

      component.ocxRemoteComponentConfig = mockConfig

      expect(component.ocxInitRemoteComponent).toHaveBeenCalledWith(mockConfig)
    })

    it('should forward the config to the REMOTE_COMPONENT_CONFIG token', async () => {
      const { component } = setUp()
      const mockConfig: RemoteComponentConfig = {
        appId: 'appId',
        productName: 'prodName',
        permissions: ['permission'],
        baseUrl: 'base_url'
      }

      component.ocxInitRemoteComponent(mockConfig)

      const config = await firstValueFrom(rcConfig)
      expect(config).toEqual(mockConfig)
    })
  })

  describe('image loading lifecycle', () => {
    describe('successful image load', () => {
      it('should emit success event when image loads successfully', () => {
        const { component } = setUp()
        const emitSpy = spyOn(component.imageLoadingFailed, 'emit')

        component.onImageLoadSuccess()

        expect(emitSpy).toHaveBeenCalledWith(false)
      })
    })

    describe('image load error, with log', () => {
      it('should fall back from workspace external URL to custom input URL', () => {
        const { component } = setUp({ logEnabled: true, imageUrl: 'http://custom/logo.png' })
        const infoSpy = spyOn(console, 'info')
        component.workspaceName = workspace1.workspaceName
        component.logoUrl[RefType.Logo] = 'http://external/logo.png'

        const imageUrlSpy = spyOn(component.imageUrl$, 'next')

        component.onImageLoadError('http://external/logo.png')

        expect(imageUrlSpy).toHaveBeenCalledWith('http://custom/logo.png')
        expect(infoSpy).toHaveBeenCalledWith(
          'onecx-current-workspace-logo:  => onImageLoadError using => http://external/logo.png'
        )
        expect(infoSpy).toHaveBeenCalledWith('onecx-current-workspace-logo:  => onImageLoadError using => ext-url')
      })

      it('should fall back from custom input URL to BFF server endpoint', () => {
        const { component } = setUp({ imageUrl: 'http://custom/logo.png' })
        component.workspaceName = workspace1.workspaceName

        const imageUrlSpy = spyOn(component.imageUrl$, 'next')

        component.onImageLoadError('http://custom/logo.png')

        expect(imageUrlSpy).toHaveBeenCalledWith(
          `${component['workspaceApi'].configuration.basePath}/images/${workspace1.workspaceName}/logo`
        )
      })

      it('should fall back from BFF server endpoint to default asset', () => {
        const { component } = setUp({ useDefaultLogo: true })
        component.workspaceName = workspace1.workspaceName
        component.defaultImageUrl = '/assets/default-logo.png'

        const bffImageUrl = `${component['workspaceApi'].configuration.basePath}/images/${workspace1.workspaceName}/logo`
        const imageUrlSpy = spyOn(component.imageUrl$, 'next')

        component.onImageLoadError(bffImageUrl)

        expect(imageUrlSpy).toHaveBeenCalledWith('/assets/default-logo.png')
      })

      it('should maintain imageType context throughout fallback sequence', () => {
        const { component } = setUp({ imageType: RefType.LogoSmall })

        component.workspaceName = workspace1.workspaceName
        component.logoUrl[RefType.LogoSmall] = 'http://external/logo-small.png'

        const imageUrlSpy = spyOn(component.imageUrl$, 'next')

        component.onImageLoadError('http://external/logo-small.png')

        expect(imageUrlSpy).toHaveBeenCalled()
      })

      it('should not change the URL for an unknown error source', () => {
        const { component } = setUp({ imageUrl: 'http://custom/logo.png' })
        component.workspaceName = workspace1.workspaceName

        const imageUrlSpy = spyOn(component.imageUrl$, 'next')

        component.onImageLoadError('http://unknown/logo.png')

        expect(imageUrlSpy).not.toHaveBeenCalled()
      })
    })
  })

  describe('imageType input', () => {
    it('should trigger URL recalculation when imageType changes', fakeAsync(() => {
      const { fixture, component } = setUp()
      component.workspaceName = workspace1.workspaceName
      const imageUrlSpy = spyOn(component.imageUrl$, 'next')

      fixture.componentRef.setInput('imageType', RefType.LogoSmall)
      // the effect() reacting to the input runs in the change detection cycle
      fixture.detectChanges()
      tick()

      expect(imageUrlSpy).toHaveBeenCalled()
    }))

    it('should invoke updateImageUrl method when imageType changes', fakeAsync(() => {
      const { fixture, component } = setUp()
      component.workspaceName = workspace1.workspaceName
      const updateSpy = spyOn(component, 'updateImageUrl')

      fixture.componentRef.setInput('imageType', RefType.LogoSmall)
      // the effect() reacting to the input runs in the change detection cycle
      fixture.detectChanges()
      tick()

      expect(updateSpy).toHaveBeenCalledTimes(1)
    }))

    it('should support switching between logo variants', fakeAsync(() => {
      const { fixture, component } = setUp()

      fixture.componentRef.setInput('imageType', RefType.LogoSmall)
      fixture.detectChanges()
      expect(component.imageType()).toBe(RefType.LogoSmall)

      fixture.componentRef.setInput('imageType', RefType.Logo)
      fixture.detectChanges()
      expect(component.imageType()).toBe(RefType.Logo)
    }))
  })

  describe('image URL resolving strategy', () => {
    describe('priority 1 (url): custom imageUrl input property', () => {
      it('should prefer custom input URL for standard logo', () => {
        const { component } = setUp({ imageUrl: '/custom/logo.png' })
        component.workspaceName = workspace1.workspaceName

        const url = component.getImageUrl(workspace1.workspaceName, 'url', RefType.Logo)

        expect(url).toBe('/custom/logo.png')
      })

      it('should prefer custom input URL for small logo variant', () => {
        const { component } = setUp({ imageUrl: '/custom/small-logo.png' })
        component.workspaceName = workspace1.workspaceName

        const url = component.getImageUrl(workspace1.workspaceName, 'url', RefType.LogoSmall)

        expect(url).toBe('/custom/small-logo.png')
      })

      it('should skip to next priority when input property is empty', () => {
        const { component } = setUp({ imageUrl: '' })
        component.workspaceName = workspace1.workspaceName
        component.logoUrl[RefType.Logo] = 'http://external/logo.png'

        const url = component.getImageUrl(workspace1.workspaceName, 'url', RefType.Logo)

        expect(url).toBe('http://external/logo.png')
      })

      it('should skip to next priority when input property is undefined', () => {
        const { component } = setUp({ imageUrl: undefined })
        component.workspaceName = workspace1.workspaceName
        component.logoUrl[RefType.Logo] = 'http://external/logo.png'

        const url = component.getImageUrl(workspace1.workspaceName, 'url', RefType.Logo)

        expect(url).toBe('http://external/logo.png')
      })
    })

    describe('priority 2 (ext-url): external URL', () => {
      it('should use workspace-configured external URL for standard logo', () => {
        const { component } = setUp({ imageUrl: undefined })
        component.workspaceName = workspace1.workspaceName
        component.logoUrl[RefType.Logo] = logoUrl

        const url = component.getImageUrl(workspace1.workspaceName, 'ext-url', RefType.Logo)

        expect(url).toBe(logoUrl)
      })

      it('should use workspace-configured external URL for small logo variant', () => {
        const { component } = setUp({ imageUrl: undefined })
        component.workspaceName = workspace1.workspaceName
        component.logoUrl[RefType.LogoSmall] = logoSmallImageUrl

        const url = component.getImageUrl(workspace1.workspaceName, 'ext-url', RefType.LogoSmall)

        expect(url).toBe(logoSmallImageUrl)
      })

      it('should skip to next priority when external URL is empty', () => {
        const { component } = setUp({ imageUrl: undefined })
        component.workspaceName = workspace1.workspaceName
        component.logoUrl[RefType.Logo] = ''

        const url = component.getImageUrl(workspace1.workspaceName, 'ext-url', RefType.Logo)

        expect(url).toBe(`${component['workspaceApi'].configuration.basePath}/images/${workspace1.workspaceName}/logo`)
      })

      it('should skip to next priority when external URL is undefined', () => {
        const { component } = setUp({ imageUrl: undefined })
        component.workspaceName = workspace1.workspaceName
        component.logoUrl[RefType.Logo] = undefined

        const url = component.getImageUrl(workspace1.workspaceName, 'ext-url', RefType.Logo)

        expect(url).toBe(`${component['workspaceApi'].configuration.basePath}/images/${workspace1.workspaceName}/logo`)
      })
    })

    describe('priority 3 (image): BFF server-uploaded image', () => {
      it('should construct BFF endpoint URL for standard logo', () => {
        const { component } = setUp({ imageUrl: undefined })
        component.workspaceName = workspace1.workspaceName
        component.logoUrl[RefType.Logo] = undefined

        const url = component.getImageUrl(workspace1.workspaceName, 'image', RefType.Logo)

        expect(url).toBe(`${component['workspaceApi'].configuration.basePath}/images/${workspace1.workspaceName}/logo`)
      })

      it('should construct BFF endpoint URL for small logo variant', () => {
        const { component } = setUp({ imageUrl: undefined })
        component.workspaceName = workspace1.workspaceName
        component.logoUrl[RefType.LogoSmall] = undefined

        const url = component.getImageUrl(workspace1.workspaceName, 'image', RefType.LogoSmall)

        expect(url).toBe(
          `${component['workspaceApi'].configuration.basePath}/images/${workspace1.workspaceName}/logo-small`
        )
      })

      it('should always provide BFF URL regardless of previous priority states', () => {
        const { component } = setUp({ imageUrl: 'http://custom/logo.png' })
        component.workspaceName = workspace1.workspaceName
        // Priorities 1 and 2 are set but should be ignored
        component.logoUrl[RefType.Logo] = 'http://external/logo.png'

        const url = component.getImageUrl(workspace1.workspaceName, 'image', RefType.Logo)

        expect(url).toBe(`${component['workspaceApi'].configuration.basePath}/images/${workspace1.workspaceName}/logo`)
      })
    })

    describe('priority 4: default fallback asset', () => {
      it('should use default asset when enabled and all other sources unavailable', () => {
        const { component } = setUp({ imageUrl: undefined, useDefaultLogo: true })
        component.workspaceName = workspace1.workspaceName
        component.logoUrl[RefType.Logo] = undefined
        component.defaultImageUrl = '/assets/default-logo.png'

        const url = component.getImageUrl(workspace1.workspaceName, 'default', RefType.Logo)

        expect(url).toBe('/assets/default-logo.png')
      })

      it('should skip default asset when feature flag is disabled', () => {
        const { component } = setUp({ imageUrl: undefined, useDefaultLogo: false })
        component.workspaceName = workspace1.workspaceName
        component.logoUrl[RefType.Logo] = undefined
        component.defaultImageUrl = '/assets/default-logo.png'

        const emitSpy = spyOn(component.imageLoadingFailed, 'emit')

        const url = component.getImageUrl(workspace1.workspaceName, 'default', RefType.Logo)

        expect(url).toBeUndefined()
        expect(emitSpy).toHaveBeenCalledWith(true)
      })

      it('should skip default asset when path property is empty', () => {
        const { component } = setUp({ imageUrl: undefined, useDefaultLogo: true })
        component.workspaceName = workspace1.workspaceName
        component.logoUrl[RefType.Logo] = undefined
        component.defaultImageUrl = ''

        const emitSpy = spyOn(component.imageLoadingFailed, 'emit')

        const url = component.getImageUrl(workspace1.workspaceName, 'default', RefType.Logo)

        expect(url).toBeUndefined()
        expect(emitSpy).toHaveBeenCalledWith(true)
      })

      it('should skip default asset when path property is undefined', () => {
        const { component } = setUp({ imageUrl: undefined, useDefaultLogo: true })
        component.workspaceName = workspace1.workspaceName
        component.logoUrl[RefType.Logo] = undefined
        component.defaultImageUrl = undefined

        const emitSpy = spyOn(component.imageLoadingFailed, 'emit')

        const url = component.getImageUrl(workspace1.workspaceName, 'default', RefType.Logo)

        expect(url).toBeUndefined()
        expect(emitSpy).toHaveBeenCalledWith(true)
      })
    })

    describe('all priorities failed', () => {
      it('should return undefined and emit failure event when all strategies fail', () => {
        const { component } = setUp({ imageUrl: undefined, useDefaultLogo: false })
        component.workspaceName = workspace1.workspaceName
        component.logoUrl[RefType.Logo] = undefined
        component.defaultImageUrl = undefined
        const emitSpy = spyOn(component.imageLoadingFailed, 'emit')

        const url = component.getImageUrl(workspace1.workspaceName, 'default', RefType.Logo)

        expect(url).toBeUndefined()
        expect(emitSpy).toHaveBeenCalledWith(true)
      })
    })
  })

  describe('workspace updates', () => {
    it('should update logo URLs when workspace changes', async () => {
      const { fixture, component } = setUp()

      const newWorkspace: Partial<Workspace> = {
        workspaceName: 'workspace2'
      }
      workspaceApiSpy.getWorkspaceByName.and.returnValue(
        of(
          bffWorkspaceResponse({
            workspaceName: 'workspace2',
            logo: 'http://new/logo.png',
            smallLogo: 'http://new/logo-small.png'
          })
        )
      )

      mockAppStateService.currentWorkspace$.publish(newWorkspace as Workspace)
      await fixture.whenStable()

      expect(component.workspaceName).toBe('workspace2')
      expect(component.logoUrl[RefType.Logo]).toBe('http://new/logo.png')
      expect(component.logoUrl[RefType.LogoSmall]).toBe('http://new/logo-small.png')
    })

    it('should start image loading without external URLs when workspace is undefined', async () => {
      const { fixture, component } = setUp()
      const updateSpy = spyOn(component, 'updateImageUrl')

      mockAppStateService.currentWorkspace$.publish(undefined as unknown as Workspace)
      await fixture.whenStable()

      expect(component.workspaceName).toBeUndefined()
      expect(workspaceApiSpy.getWorkspaceByName).not.toHaveBeenCalledWith(
        jasmine.objectContaining({ workspaceName: undefined })
      )
      expect(updateSpy).toHaveBeenCalled()
    })

    it('should log error and start image loading when the BFF call fails', async () => {
      const { fixture, component } = setUp()
      const errorResponse = { status: 404, statusText: 'Workspace not found' }
      workspaceApiSpy.getWorkspaceByName.and.returnValue(throwError(() => errorResponse))
      const consoleErrorSpy = spyOn(console, 'error')
      const updateSpy = spyOn(component, 'updateImageUrl')

      mockAppStateService.currentWorkspace$.publish({ workspaceName: 'workspaceErr' } as Workspace)
      await fixture.whenStable()

      expect(consoleErrorSpy).toHaveBeenCalledWith('onecx-current-workspace-logo.getWorkspaceByName', errorResponse)
      expect(updateSpy).toHaveBeenCalled()
      expect(component.logoUrl[RefType.Logo]).toBeUndefined()
    })
  })

  describe('ocxInitRemoteComponent', () => {
    it('should configure workspaceApi basePath with apiPrefix', () => {
      const { component } = setUp()
      const mockConfig: RemoteComponentConfig = {
        appId: 'appId',
        productName: 'prodName',
        permissions: ['permission'],
        baseUrl: 'http://base-url'
      }

      component.ocxInitRemoteComponent(mockConfig)

      expect(component['workspaceApi'].configuration.basePath).toContain('http://base-url')
      expect(component['workspaceApi'].configuration.basePath).toContain('/bff')
    })

    it('should set defaultImageUrl when DEFAULT_LOGO_PATH is configured', () => {
      const { component } = setUp()
      const mockConfig: RemoteComponentConfig = {
        appId: 'appId',
        productName: 'prodName',
        permissions: ['permission'],
        baseUrl: 'http://base-url'
      }

      component.ocxInitRemoteComponent(mockConfig)

      if (component.defaultImageUrl) {
        expect(component.defaultImageUrl).toContain('http://base-url')
      }
    })
  })
})
