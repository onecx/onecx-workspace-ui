import { TestBed } from '@angular/core/testing'
import { AsyncPipe } from '@angular/common'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { firstValueFrom, of, ReplaySubject, throwError } from 'rxjs'

import { provideTranslateTestingService } from '@onecx/angular-testing'
import { REMOTE_COMPONENT_CONFIG, RemoteComponentConfig } from '@onecx/angular-remote-components'
import { provideAppConfigServiceMock } from '@onecx/angular-integration-interface/mocks'

import { SearchWorkspacesResponse, Workspace, WorkspaceAPIService } from 'src/app/shared/generated'
import { OneCXWorkspaceDataComponent } from './workspace-data.component'
import { TranslateService } from '@ngx-translate/core'

const workspace1: Workspace = {
  id: 'w1',
  name: 'workspace1',
  displayName: 'Workspace 1'
}
const workspace2: Workspace = {
  id: 'w2',
  name: 'workspace2',
  displayName: 'Workspace 2'
}
const workspaces: Workspace[] = [workspace1, workspace2]

describe('OneCXWorkspaceDataComponent', () => {
  // the component injects this token - it must be provided (a ReplaySubject, like the real host)
  const rcConfig = new ReplaySubject<RemoteComponentConfig>(1)
  const defaultRCConfig: RemoteComponentConfig = {
    appId: 'appId',
    productName: 'prodName',
    baseUrl: 'base',
    permissions: ['permission']
  }
  rcConfig.next(defaultRCConfig)

  const workspaceApiSpy = {
    searchWorkspaces: jasmine.createSpy('searchWorkspaces').and.returnValue(of({})),
    getWorkspaceByName: jasmine.createSpy('getWorkspaceByName').and.returnValue(of({}))
  }

  function setUp(inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(OneCXWorkspaceDataComponent)
    const component = fixture.componentInstance
    // input signals must be set before the first change detection (ngOnChanges reads them)
    Object.entries(inputs).forEach(([name, value]) => fixture.componentRef.setInput(name, value))
    fixture.detectChanges()
    return { fixture, component }
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [],
      imports: [OneCXWorkspaceDataComponent, AsyncPipe],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideAppConfigServiceMock(),
        provideTranslateTestingService({
          de: require('src/assets/i18n/de.json'),
          en: require('src/assets/i18n/en.json')
        }),
        { provide: REMOTE_COMPONENT_CONFIG, useValue: rcConfig }
      ]
    })
      .overrideComponent(OneCXWorkspaceDataComponent, {
        set: {
          providers: [{ provide: WorkspaceAPIService, useValue: workspaceApiSpy }]
        }
      })
      .compileComponents()

    const translate = TestBed.inject(TranslateService)
    translate.setFallbackLang('en')
    workspaceApiSpy.searchWorkspaces.calls.reset()
    workspaceApiSpy.getWorkspaceByName.calls.reset()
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

    it('should init remote component', async () => {
      const { component } = setUp()

      component.ocxInitRemoteComponent({ baseUrl: 'base_url' } as RemoteComponentConfig)

      // ocxInitRemoteComponent() pushes the config to the token and re-bases the API service.
      expect((await firstValueFrom(rcConfig))?.baseUrl).toEqual('base_url')
      const workspaceApi = (component as unknown as { workspaceApi: WorkspaceAPIService }).workspaceApi
      expect(workspaceApi.configuration.basePath).toEqual('base_url/bff')
    })
  })

  describe('getting workspaces', () => {
    it('should get workspaces - successful with data', (done) => {
      const { component } = setUp({ dataType: 'workspaces' })
      const mockResponse: SearchWorkspacesResponse = { stream: workspaces }
      workspaceApiSpy.searchWorkspaces.and.returnValue(of(mockResponse))

      component.ngOnChanges()

      component.workspaces$?.subscribe({
        next: (data) => {
          if (data) {
            expect(data).toEqual(workspaces)
          }
          done()
        },
        error: done.fail
      })
    })

    it('should get workspaces - successful without data', (done) => {
      const { component } = setUp({ dataType: 'workspaces' })
      const mockResponse: SearchWorkspacesResponse = { stream: [] }
      workspaceApiSpy.searchWorkspaces.and.returnValue(of(mockResponse))

      component.ngOnChanges()

      component.workspaces$?.subscribe({
        next: (data) => {
          if (data) {
            expect(data).toEqual([])
          }
          done()
        },
        error: done.fail
      })
    })

    it('should get workspaces - successful without stream', (done) => {
      const { component } = setUp({ dataType: 'workspaces' })
      const mockResponse: SearchWorkspacesResponse = { stream: undefined }
      workspaceApiSpy.searchWorkspaces.and.returnValue(of(mockResponse))

      component.ngOnChanges()

      component.workspaces$?.subscribe({
        next: (data) => {
          if (data) {
            expect(data).toEqual([])
          }
          done()
        },
        error: done.fail
      })
    })

    it('should get workspaces - failed', (done) => {
      const { component } = setUp({ dataType: 'workspaces' })
      const errorResponse = { status: 400, statusText: 'Error on getting workspaces' }
      workspaceApiSpy.searchWorkspaces.and.returnValue(throwError(() => errorResponse))
      spyOn(console, 'error')

      component.ngOnChanges()
      component.workspaces$?.subscribe({
        next: (data) => {
          if (data) {
            expect(console.error).toHaveBeenCalledWith('onecx-workspace-data.searchWorkspaces', errorResponse)
          }
          done()
        },
        error: done.fail
      })
    })
  })

  describe('getting workspace', () => {
    it('should get workspace - rejected, missing name', () => {
      const { component } = setUp({ dataType: 'workspace' })
      workspaceApiSpy.getWorkspaceByName.and.returnValue(of())

      component.ngOnChanges()

      expect(workspaceApiSpy.getWorkspaceByName).not.toHaveBeenCalled()
    })

    it('should get workspace - successful with data', (done) => {
      const { component } = setUp({ dataType: 'workspace', workspaceName: workspace1.name })
      workspaceApiSpy.getWorkspaceByName.and.returnValue(of({ resource: workspace1 }))

      component.ngOnChanges()

      component.workspace$?.subscribe({
        next: (data) => {
          expect(data).toEqual(workspace1)
          done()
        },
        error: done.fail
      })
    })

    it('should get workspace - failed', (done) => {
      const { component } = setUp({ dataType: 'workspace', workspaceName: workspace1.name })
      const errorResponse = { status: 400, statusText: 'Error on getting workspaces' }
      workspaceApiSpy.getWorkspaceByName.and.returnValue(throwError(() => errorResponse))
      spyOn(console, 'error')

      component.ngOnChanges()

      component.workspace$?.subscribe({
        next: (data) => {
          expect(console.error).toHaveBeenCalledWith('onecx-workspace-data.getWorkspaceByName', errorResponse)
          done()
        },
        error: done.fail
      })
    })
  })

  describe('provide logo', () => {
    it('should load - initially', (done) => {
      const { component } = setUp({
        logEnabled: true,
        logPrefix: 'get image url',
        workspaceName: workspace1.name,
        dataType: 'logo'
      }) // log with prefix
      const infoSpy = spyOn(console, 'info')

      component.ngOnChanges()
      component.onImageLoad()

      expect(infoSpy).toHaveBeenCalledWith('onecx-workspace-data: get image url => ', 'ngOnChanges')
      expect(infoSpy).toHaveBeenCalledWith('onecx-workspace-data: get image url => ', 'onImageLoad => ok')

      component.imageUrl$?.subscribe({
        next: (data) => {
          if (data) {
            expect(data).toBe('base_url/bff/images/workspace1/logo')
          }
          done()
        },
        error: done.fail
      })
    })

    describe('provide logo - on error', () => {
      it('should load - failed - used: url', () => {
        const { component } = setUp({
          logEnabled: true,
          workspaceName: workspace1.name,
          imageUrl: 'http://image/url',
          dataType: 'logo'
        }) // log without prefix !
        const infoSpy = spyOn(console, 'info')

        component.onImageLoadError(component.imageUrl()!)

        expect(infoSpy).toHaveBeenCalledWith('onecx-workspace-data:  => ', 'onImageLoadError using => http://image/url')
      })

      it('should use image - failed - use default', () => {
        const { component } = setUp({
          logEnabled: false,
          logPrefix: 'default logo',
          workspaceName: workspace1.name,
          dataType: 'logo'
        })

        component.onImageLoadError('base_url/bff/images/workspace1/logo')

        expect().nothing()
      })
    })

    describe('provide logo - get url', () => {
      it('should get image url - data type undefined', () => {
        const { component } = setUp({ dataType: undefined, workspaceName: workspace1.name })

        const url = component.getImageUrl(workspace1.name, 'other')

        expect(url).toBeUndefined()
      })

      it('should get image url - use input image url', () => {
        const { component } = setUp({
          dataType: 'logo',
          logEnabled: false,
          logPrefix: 'url',
          workspaceName: workspace1.name,
          imageUrl: '/url'
        })

        const url = component.getImageUrl(workspace1.name, 'url')

        expect(url).toBe(component.imageUrl())
      })

      it('should get url - use default image url', () => {
        const { component } = setUp({
          dataType: 'logo',
          logEnabled: false,
          logPrefix: 'default url',
          workspaceName: workspace1.name,
          useDefaultLogo: true
        }) // enable use of default image
        component.defaultImageUrl = '/default/url'

        const url = component.getImageUrl(workspace1.name, 'default')

        expect(url).toBe(component.defaultImageUrl)
      })
    })
  })
})
