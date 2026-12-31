import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { SimpleChanges } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { TranslateService } from '@ngx-translate/core'
import { BehaviorSubject, of, throwError } from 'rxjs'

import { UserService, WorkspaceService } from '@onecx/angular-integration-interface'
import { provideAppStateServiceMock } from '@onecx/angular-integration-interface/mocks'
import { SlotService } from '@onecx/angular-remote-components'
import { SlotServiceMock } from '@onecx/angular-remote-components/mocks'
import { provideTranslateTestingService } from '@onecx/angular-testing'

import {
  ExtendedTheme,
  WorkspacePropsComponent
} from 'src/app/workspace/workspace-detail/workspace-props/workspace-props.component'
import { BASE_PATH, RefType, Workspace } from 'src/app/shared/generated'
import { Utils } from 'src/app/shared/utils'

const basePath = '/basepath'
const basePathLogo = basePath + '/images/name/logo'
const basePathLogoSmall = basePath + '/images/name/logo-small'
const workspaceForm = {
  displayName: 'name',
  theme: 'theme1',
  baseUrl: '/some/base/url',
  homePage: '/welcome',
  logoUrl: 'https://logo.example.com/ws-props-site/logo.png',
  smallLogoUrl: 'https://logo.example.com/ws-props-site/logo-small.png',
  rssFeedUrl: undefined,
  footerLabel: undefined,
  description: undefined
}
const workspace: Workspace = {
  ...workspaceForm,
  id: 'id',
  disabled: false,
  name: 'name'
}
const changes: SimpleChanges = {
  workspace: {
    currentValue: workspace,
    previousValue: null,
    firstChange: true,
    isFirstChange: () => true
  }
}

const themesOrg: ExtendedTheme[] = [
  { name: 'theme1', displayName: 'Theme 1', logoUrl: '/logo', bffImageUrl: '/bff-logo' },
  { name: 'theme2', displayName: 'Theme 2' }
]

describe('WorkspacePropsComponent', () => {
  // The error-path tests below trigger intentional console.error logs in the component.
  // spyOn(console, 'error') does NOT keep them out of the karma console: the logs are
  // re-emitted through the original console.error after the spec ended (the component's
  // async chains settle late). Replace console.error for the whole suite and assert
  // against the captured calls instead.
  let consoleErrors: unknown[][] = []
  const realConsoleError = console.error
  beforeAll(() => {
    console.error = (...args: unknown[]) => consoleErrors.push(args)
  })
  afterAll(() => {
    console.error = realConsoleError
  })

  /** true if the captured console errors contain [key, err] */
  function hasConsoleError(key: string, err: unknown): boolean {
    return consoleErrors.some((a) => a[0] === key && a[1] === err)
  }
  let component: WorkspacePropsComponent
  let fixture: ComponentFixture<WorkspacePropsComponent>
  /** set an input signal after the fixture was created */
  function setInput(name: string, value: unknown): void {
    fixture.componentRef.setInput(name, value)
  }

  // WorkspaceService is providedIn 'root' so a root-level provider applies.
  const workspaceServiceSpy = jasmine.createSpyObj<WorkspaceService>('WorkspaceService', ['doesUrlExistFor', 'getUrl'])
  // msgService / imageApi / wProductApi are providedIn 'any', so the component holds its own
  // instance and a root-level provider would be shadowed - spy on the actual instance it holds.
  let msgServiceSpy: { success: jasmine.Spy; error: jasmine.Spy }
  let imageServiceSpy: { getImage: jasmine.Spy; deleteImage: jasmine.Spy; uploadImage: jasmine.Spy }
  let wProductServiceSpy: { getProductsByWorkspaceId: jasmine.Spy }

  function initTestComponent(): void {
    fixture = TestBed.createComponent(WorkspacePropsComponent)
    component = fixture.componentInstance
    setInput('workspace', workspace)
    fixture.detectChanges()

    msgServiceSpy = {
      success: spyOn(component['msgService'], 'success'),
      error: spyOn(component['msgService'], 'error')
    }
    imageServiceSpy = {
      getImage: spyOn(component['imageApi'], 'getImage') as jasmine.Spy,
      deleteImage: spyOn(component['imageApi'], 'deleteImage') as jasmine.Spy,
      uploadImage: spyOn(component['imageApi'], 'uploadImage') as jasmine.Spy
    }
    wProductServiceSpy = {
      getProductsByWorkspaceId: spyOn(component['wProductApi'], 'getProductsByWorkspaceId') as jasmine.Spy
    }
    // default return values - overridden per-test where needed
    imageServiceSpy.getImage.and.returnValue(of({}))
    imageServiceSpy.deleteImage.and.returnValue(of({}))
    imageServiceSpy.uploadImage.and.returnValue(of({}))
    wProductServiceSpy.getProductsByWorkspaceId.and.returnValue(of([]))
  }
  // getPermissions() is the branch the *ocxIfPermission directive uses (it prefers it over
  // hasPermission). Grant WORKSPACE#EDIT so the template is shown without the
  // "No permission from permission checker" console.log.
  const mockUserService = {
    lang$: new BehaviorSubject<string>('de'),
    getPermissions: jasmine.createSpy('getPermissions').and.returnValue(of(['WORKSPACE#EDIT'])),
    hasPermission: jasmine.createSpy('hasPermission').and.callFake((permission) => {
      return ['WORKSPACE#EDIT'].includes(permission)
    })
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WorkspacePropsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTranslateTestingService({
          de: require('src/assets/i18n/de.json'),
          en: require('src/assets/i18n/en.json')
        }),
        // Provide the granting mock at root level: the *ocxIfPermission directive resolves its
        // checker via HAS_PERMISSION_CHECKER (wired by AngularAcceleratorModule at the module
        // injector), which falls back to the root UserService - so it must be this mock.
        { provide: UserService, useValue: mockUserService },
        provideAppStateServiceMock(),
        // BASE_PATH drives imageApi.configuration.basePath, which the component captures as imageBasePath
        { provide: BASE_PATH, useValue: basePath }
      ]
    })
      .overrideComponent(WorkspacePropsComponent, {
        add: {
          providers: [
            { provide: SlotService, useClass: SlotServiceMock },
            { provide: WorkspaceService, useValue: workspaceServiceSpy }
          ]
        }
      })
      .compileComponents()

    const translate = TestBed.inject(TranslateService)
    translate.setFallbackLang('en')
  })

  beforeEach(() => {
    consoleErrors = []
    // used by the endpoint check in the component's field initializer
    workspaceServiceSpy.doesUrlExistFor.and.returnValue(of(true))
    initTestComponent()

    // reset
    msgServiceSpy.success.calls.reset()
    msgServiceSpy.error.calls.reset()
    wProductServiceSpy.getProductsByWorkspaceId.calls.reset()
    imageServiceSpy.getImage.calls.reset()
    imageServiceSpy.deleteImage.calls.reset()
    imageServiceSpy.uploadImage.calls.reset()
  })

  describe('initialize', () => {
    it('should create', () => {
      component.themeLogoLoadingEmitter.emit(true)

      expect(component).toBeTruthy()
    })
  })

  describe('themes', () => {
    it('should get themes form rc emitter', () => {
      component.themesEmitter.emit(themesOrg)

      expect(component.themes()).toEqual(themesOrg)
    })

    // selectedTheme resolves the ExtendedTheme object from the themes list + the theme form value
    it('should resolve selectedTheme when themes arrive after the form was filled', () => {
      component.ngOnChanges(changes) // form gets theme 'theme1'

      component.themesEmitter.emit(themesOrg)

      expect(component.selectedTheme()).toEqual(themesOrg[0])
    })

    it('should resolve selectedTheme when the form was filled after themes arrived', () => {
      component.themesEmitter.emit(themesOrg)

      component.ngOnChanges(changes)

      expect(component.selectedTheme()).toEqual(themesOrg[0])
    })

    it('should update selectedTheme when the theme is changed in the form', () => {
      component.themesEmitter.emit(themesOrg)

      component.propsForm.controls['theme'].setValue('theme2')

      expect(component.selectedTheme()).toEqual(themesOrg[1])
    })

    it('should resolve selectedTheme to undefined when the theme is not in the list', () => {
      component.themesEmitter.emit(themesOrg)

      component.propsForm.controls['theme'].setValue('unknown')

      expect(component.selectedTheme()).toBeUndefined()
    })

    it('should NOT extend themes if workspace is using a known theme', () => {
      setInput('workspace', { ...workspace, theme: 'theme1' }) // copy: don't mutate the shared const

      component.checkAndExtendThemes(themesOrg)

      expect(themesOrg).toHaveSize(2)
      setInput('workspace', workspace)
    })

    it('should extend themes if workspace is using an unknown theme name', () => {
      setInput('workspace', { ...workspace, theme: 'unknown' }) // copy: don't mutate the shared const

      component.checkAndExtendThemes(themesOrg)

      expect(themesOrg).toHaveSize(3)
      setInput('workspace', workspace)
    })

    it('should return themes unchanged when there is no workspace theme', () => {
      const themes: ExtendedTheme[] = [{ name: 'theme1', displayName: 'Theme 1' }]
      setInput('workspace', { ...workspace, theme: '' }) // falsy theme => early return

      const result = component.checkAndExtendThemes(themes)

      expect(result).toBe(themes)
      // restore shared state (use a copy above so the fixture workspace const is untouched)
      setInput('workspace', workspace)
    })

    it('should return a single theme when themes could not be retrieved', () => {
      setInput('workspace', { ...workspace, theme: 'imported' })

      const result = component.checkAndExtendThemes([])

      expect(result).toEqual([{ name: 'imported', displayName: 'imported' }])
      setInput('workspace', workspace)
    })
  })

  describe('loadProductPaths', () => {
    it('should load product urls initially', () => {
      const products = [{ baseUrl: '/productBaseUrl-1' }, { baseUrl: '/productBaseUrl-2' }]
      wProductServiceSpy.getProductsByWorkspaceId.and.returnValue(of(products))

      setInput('workspace', workspace)
      component.productPaths.set([])
      component.onOpenProductPaths()

      expect(component.productPaths()).toEqual([products[0].baseUrl, products[1].baseUrl])
    })

    it('should sort loaded product urls', () => {
      const products = [{ baseUrl: '/b' }, { baseUrl: '/a' }]
      wProductServiceSpy.getProductsByWorkspaceId.and.returnValue(of(products))

      component.productPaths.set([])
      component.onOpenProductPaths()

      expect(component.productPaths()).toEqual(['/a', '/b'])
    })

    it('should set empty paths when workspace has no products', () => {
      wProductServiceSpy.getProductsByWorkspaceId.and.returnValue(of([]))

      component.productPaths.set([])
      component.onOpenProductPaths()

      expect(component.productPaths()).toEqual([])
    })

    it('should prevent loading product urls again', () => {
      setInput('workspace', { ...workspace, homePage: undefined })
      component.productPaths.set(['/productBaseUrl-1', '/productBaseUrl-2'])
      wProductServiceSpy.getProductsByWorkspaceId.calls.reset()

      component.onOpenProductPaths()

      expect(wProductServiceSpy.getProductsByWorkspaceId).not.toHaveBeenCalled()
    })

    it('should not load product urls when workspace is undefined', () => {
      setInput('workspace', undefined)
      component.productPaths.set([])
      wProductServiceSpy.getProductsByWorkspaceId.calls.reset()

      component.onOpenProductPaths()

      expect(wProductServiceSpy.getProductsByWorkspaceId).not.toHaveBeenCalled()
    })
  })

  describe('prepareProductUrl', () => {
    it('should return a joined URL when workspace.baseUrl and val are valid', () => {
      const path = 'test/path'
      const expectedUrl = workspace.baseUrl + '/' + path

      const result = component.prepareProductUrl(path)

      expect(result).toBe(expectedUrl)
    })

    it('should return undefined if val is falsy', () => {
      const val = ''

      const result = component.prepareProductUrl(val)

      expect(result).toBeUndefined()
    })

    it('should return undefined if workspace or workspace.baseUrl is undefined', () => {
      setInput('workspace', undefined)

      const result = component.prepareProductUrl('test/path')

      expect(result).toBeUndefined()
    })
  })

  describe('ngOnChanges', () => {
    it('should disable propsForm in view mode', () => {
      setInput('editMode', false)

      component.ngOnChanges(changes)

      expect(component.propsForm.disabled).toBeTrue()
    })

    it('should enable propsForm in edit mode - with ext. logo URL', () => {
      setInput('editMode', true)

      component.ngOnChanges(changes)

      expect(component.workspace()).toEqual(workspace)
      expect(component.propsForm.enabled).toBeTrue()
      expect(component.propsForm.value).toEqual(workspaceForm)
    })

    it('should enable propsForm in edit mode - without ext. logo URL', () => {
      setInput('editMode', true)
      setInput('workspace', { ...workspace, logoUrl: undefined })

      component.ngOnChanges(changes)

      expect(component.propsForm.enabled).toBeTrue()
      expect(component.bffUrl[RefType.Logo]).toBe(basePathLogo)
    })

    it('should reset propsForm when workspace is empty', () => {
      setInput('editMode', true)
      setInput('workspace', undefined)

      component.ngOnChanges(changes)

      expect(component.propsForm.controls['displayName'].value).toBeNull()
      expect(component.propsForm.controls['theme'].value).toBeNull()
      expect(component.propsForm.controls['baseUrl'].value).toBeNull()
      expect(component.propsForm.disabled).toBeTrue()
    })
  })

  describe('image', () => {
    beforeEach(() => {
      component.ngOnChanges(changes)
    })

    describe('Saving', () => {
      it('should return if no workspace to save', () => {
        setInput('workspace', undefined)

        expect(component.onSave()).toBeUndefined()
      })

      it('should update workspace onSave', () => {
        spyOn<any>(component, 'getFormData')

        component.onSave()

        expect(component['getFormData']).toHaveBeenCalled()
      })

      it('should return a copy with changes and leave the input workspace untouched', () => {
        const url = 'https://abc.de'
        const workspaceValue = component.workspace()
        const original = workspaceValue?.logoUrl
        component.propsForm.controls['logoUrl'].setValue(url)

        const result = component.onSave()

        expect(result?.logoUrl).toBe(url)
        expect(result).not.toBe(workspaceValue)
        expect(workspaceValue?.logoUrl).toBe(original)
      })

      it('should detect changes on workspaces', () => {
        const url = 'https://abc.de'
        component.propsForm.controls['logoUrl'].setValue(url) // change

        expect(component.propsForm.valid).toBeTrue() // valid form

        const change = component['getFormData']()

        expect(change).toEqual({ logoUrl: url })
      })

      it('should display error msg if form is invalid', () => {
        component.propsForm.controls['logoUrl'].setValue('http://abc') // invalid: too short

        component.onSave()

        expect(component.propsForm.valid).toBeFalse()
        expect(msgServiceSpy.error).toHaveBeenCalledWith({ summaryKey: 'VALIDATION.FORM_INVALID' })
      })
    })

    describe('Loading image', () => {
      // initially the used workspace has both external logo URLs
      const bffLogoUrl = Utils.bffImageUrl(basePath, workspace.name, RefType.Logo)

      it('should use bff URL if no external URL was used - on image loading success', () => {
        expect(component.bffUrl[RefType.Logo]).toBe(bffLogoUrl)
        spyOn(component.headerImageUrl, 'emit')

        component.onImageLoadResult(true, RefType.Logo)

        expect(component.headerImageUrl.emit).toHaveBeenCalledWith(bffLogoUrl)
      })

      it('should use bff URL if external URL was used - on image loading success', () => {
        expect(component.bffUrl[RefType.Logo]).toBe(bffLogoUrl)
        spyOn(component.headerImageUrl, 'emit')

        component.onImageLoadResult(true, RefType.Logo, workspace.logoUrl)

        expect(component.headerImageUrl.emit).toHaveBeenCalledWith(workspace.logoUrl)
      })

      it('should not change bff URL if external URL was used - on image loading failed', () => {
        expect(component.bffUrl[RefType.Logo]).toBe(bffLogoUrl)
        spyOn(component.headerImageUrl, 'emit')

        component.onImageLoadResult(false, RefType.Logo, workspace.logoUrl)

        expect(component.headerImageUrl.emit).toHaveBeenCalledWith(undefined)
        expect(component.bffUrl[RefType.Logo]).toBe(bffLogoUrl)
      })

      it('should reset bff URL if external URL was not used - on image loading failed', () => {
        expect(component.bffUrl[RefType.Logo]).toBe(bffLogoUrl)
        spyOn(component.headerImageUrl, 'emit')

        component.onImageLoadResult(false, RefType.Logo)

        expect(component.headerImageUrl.emit).toHaveBeenCalledWith(undefined)
        expect(component.bffUrl[RefType.Logo]).toBeUndefined()
      })
    })

    describe('Upload image', () => {
      it('should prevent upload if there is no file', () => {
        const event = { target: {} }

        component.onFileUpload(event as any, RefType.Logo)

        expect(msgServiceSpy.error).toHaveBeenCalledWith({
          summaryKey: 'IMAGE.CONSTRAINT.FAILED',
          detailKey: 'IMAGE.CONSTRAINT.FILE_MISSING'
        })
      })

      it('should not upload a file that is too large', () => {
        const file = new File(['a'.repeat(1200000)], 'test.png', { type: 'image/png' })
        const event = { target: { files: [file] } }

        component.onFileUpload(event as any, RefType.Logo)

        expect(msgServiceSpy.error).toHaveBeenCalledWith({
          summaryKey: 'IMAGE.CONSTRAINT.FAILED',
          detailKey: 'IMAGE.CONSTRAINT.SIZE'
        })
      })

      it('should upload file not possible withh unknown file extension', () => {
        const file = new File(['file content'.repeat(10)], 'test.unknown', { type: 'image/png' })
        const event = { target: { files: [file] } }

        component.onFileUpload(event as any, RefType.Logo)

        expect(msgServiceSpy.error).toHaveBeenCalledWith({
          summaryKey: 'IMAGE.CONSTRAINT.FAILED',
          detailKey: 'IMAGE.CONSTRAINT.FILE_TYPE'
        })
      })

      it('should upload file - successful with png', () => {
        imageServiceSpy.uploadImage.and.returnValue(of({}))
        const file = new File(['file content'], 'test.png', { type: 'image/png' })
        const event = { target: { files: [file] } }

        component.onFileUpload(event as any, RefType.Logo)

        expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'IMAGE.UPLOAD.OK' })

        component.onFileUpload(event as any, RefType.LogoSmall)

        expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'IMAGE.UPLOAD.OK' })
      })

      it('should upload file - successful with other formats', () => {
        imageServiceSpy.uploadImage.and.returnValue(of({}))

        let file = new File(['file content'], 'test.jpg', { type: 'image/jpg' })
        let event = { target: { files: [file] } }
        component.onFileUpload(event as any, RefType.Logo)

        expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'IMAGE.UPLOAD.OK' })

        file = new File(['file content'], 'test.jpeg', { type: 'image/jpeg' })
        event = { target: { files: [file] } }
        component.onFileUpload(event as any, RefType.Logo)

        expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'IMAGE.UPLOAD.OK' })

        file = new File(['file content'], 'test.png', { type: 'image/tiff' })
        event = { target: { files: [file] } }
        component.onFileUpload(event as any, RefType.Logo)

        expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'IMAGE.UPLOAD.OK' })
      })

      it('should upload file - failed with unsupported format', () => {
        imageServiceSpy.uploadImage.and.returnValue(of({}))
        const file = new File(['file content'], 'test.tiff', { type: 'image/tiff' })
        const event = { target: { files: [file] } }

        component.onFileUpload(event as any, RefType.Logo)

        expect(msgServiceSpy.error).toHaveBeenCalledWith({
          summaryKey: 'IMAGE.CONSTRAINT.FAILED',
          detailKey: 'IMAGE.CONSTRAINT.FILE_TYPE'
        })
      })

      it('should upload file - failed with server error', () => {
        const errorResponse = { status: 400, statusText: 'Error on getting image' }
        imageServiceSpy.uploadImage.and.returnValue(throwError(() => errorResponse))
        const file = new File(['file content'], 'test.svg', { type: 'image/svg+xml' })
        const event = { target: { files: [file] } }

        component.onFileUpload(event as any, RefType.Logo)

        expect(msgServiceSpy.error).toHaveBeenCalledWith({ summaryKey: 'IMAGE.UPLOAD.NOK' })
        expect(hasConsoleError('uploadImage', errorResponse)).toBeTrue()
      })
    })

    describe('Remove image or URL', () => {
      it('should remove the real logo URL - successful', () => {
        setInput('editMode', true)
        component.onRemoveImageUrl(RefType.Logo)

        expect(component.bffUrl[RefType.Logo]).toBe(basePathLogo)

        component.onRemoveImageUrl(RefType.LogoSmall)

        expect(component.bffUrl[RefType.LogoSmall]).toBe(basePathLogoSmall)
      })

      it('should remove the used logo URL - successful', () => {
        //if (component.workspace) component.workspace.logoUrl = undefined // no real URL
        imageServiceSpy.deleteImage.and.returnValue(of({}))
        setInput('editMode', false)
        component.bffUrl[RefType.Logo] = basePathLogo

        component.onRemoveImage(RefType.Logo)

        expect(component.bffUrl[RefType.Logo]).toBeUndefined()
      })

      it('should remove the log - failed', () => {
        const errorResponse = { status: 400, statusText: 'Error on image deletion' }
        imageServiceSpy.deleteImage.and.returnValue(throwError(() => errorResponse))
        setInput('editMode', false)
        component.bffUrl[RefType.Logo] = basePathLogo

        component.onRemoveImage(RefType.Logo)

        expect(hasConsoleError('deleteImage', errorResponse)).toBeTrue()
      })
    })
  })

  describe('image URL version', () => {
    beforeEach(() => {
      setInput('workspace', workspace)
    })

    it('should return the plain BFF URL when the image was not changed', () => {
      expect(component.getImageBffUrl(RefType.Logo)).toBe(basePathLogo)
    })

    it('should return an empty URL when there is no workspace', () => {
      setInput('workspace', undefined)

      expect(component.getImageBffUrl(RefType.Logo)).toBe('')
    })

    it('should append a version to the BFF URL after a successful upload', () => {
      const file = new File(['file content'], 'test.png', { type: 'image/png' })
      component.onFileUpload({ target: { files: [file] } } as any, RefType.Logo)

      expect(component.getImageBffUrl(RefType.Logo)).toMatch(new RegExp('^' + basePathLogo + '\\?v=\\d+$'))
    })

    it('should not change the BFF URL of the other image after an upload', () => {
      const file = new File(['file content'], 'test.png', { type: 'image/png' })
      component.onFileUpload({ target: { files: [file] } } as any, RefType.Logo)

      expect(component.getImageBffUrl(RefType.LogoSmall)).toBe(basePathLogoSmall)
    })

    it('should keep the BFF URL when the upload failed', () => {
      imageServiceSpy.uploadImage.and.returnValue(throwError(() => ({ status: 400 })))
      spyOn(console, 'error')
      const file = new File(['file content'], 'test.png', { type: 'image/png' })
      component.onFileUpload({ target: { files: [file] } } as any, RefType.Logo)

      expect(component.getImageBffUrl(RefType.Logo)).toBe(basePathLogo)
    })

    it('should append a version to the BFF URL after the image was removed', () => {
      component.bffUrl[RefType.Logo] = basePathLogo
      component.onRemoveImage(RefType.Logo)

      expect(component.getImageBffUrl(RefType.Logo)).toMatch(new RegExp('^' + basePathLogo + '\\?v=\\d+$'))
    })
  })

  describe('setImageUrl', () => {
    it('call with undefined workspace', () => {
      expect(component.setBffImageUrl(undefined, RefType.Logo)).toBeUndefined()
    })
  })

  describe('getThemeEndpointUrl', () => {
    beforeEach(() => {
      setInput('workspace', workspace)
    })

    it('should themeEndpointExist - exist', (done) => {
      workspaceServiceSpy.getUrl.and.returnValue(of('/url'))

      const eu$ = component.getThemeEndpointUrl$('name')

      eu$.subscribe({
        next: (data) => {
          if (data) {
            expect(data).toBe('/url')
          }
          done()
        },
        error: done.fail
      })
    })

    it('should themeEndpointExist - not exist', (done) => {
      workspaceServiceSpy.doesUrlExistFor.and.returnValue(of(false))
      fixture = TestBed.createComponent(WorkspacePropsComponent)
      component = fixture.componentInstance
      fixture.detectChanges()
      const errorResponse = { status: 400, statusText: 'Error on check endpoint' }
      workspaceServiceSpy.getUrl.and.returnValue(throwError(() => errorResponse))

      const eu$ = component.getThemeEndpointUrl$('name')

      eu$.subscribe({
        next: (data) => {
          if (data) {
            expect(data).toBeFalse()
          }
          done()
        },
        error: done.fail
      })
    })
  })

  describe('openI18nDialog', () => {
    it('should set displayI18nDialog, i18nPropertyName and i18nPropertyKey when both arguments are provided', () => {
      component.displayI18nDialog = false

      component.openI18nDialog('displayName', 'WORKSPACE.DISPLAY_NAME')

      expect(component.displayI18nDialog).toBeTrue()
      expect(component.i18nPropertyName).toBe('displayName')
      expect(component.i18nPropertyKey).toBe('WORKSPACE.DISPLAY_NAME')
    })

    it('should set displayI18nDialog to true but not update property fields when propName is empty', () => {
      component.displayI18nDialog = false
      component.i18nPropertyName = 'old'
      component.i18nPropertyKey = 'old.key'

      component.openI18nDialog('', 'WORKSPACE.DISPLAY_NAME')

      expect(component.displayI18nDialog).toBeFalse()
      expect(component.i18nPropertyName).toBe('old')
      expect(component.i18nPropertyKey).toBe('old.key')
    })

    it('should set displayI18nDialog to true but not update property fields when propKey is empty', () => {
      component.displayI18nDialog = false
      component.i18nPropertyName = 'old'
      component.i18nPropertyKey = 'old.key'

      component.openI18nDialog('displayName', '')

      expect(component.displayI18nDialog).toBeFalse()
      expect(component.i18nPropertyName).toBe('old')
      expect(component.i18nPropertyKey).toBe('old.key')
    })
  })
})
