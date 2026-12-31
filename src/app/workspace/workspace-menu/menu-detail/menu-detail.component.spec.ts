import { Location } from '@angular/common'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { ChangeDetectionStrategy, Component } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { FormControl, FormGroup, FormsModule, Validators } from '@angular/forms'
import { By } from '@angular/platform-browser'
import { ActivatedRoute, ActivatedRouteSnapshot, provideRouter } from '@angular/router'
import { BehaviorSubject, of, throwError } from 'rxjs'

import { PortalMessageService, UserService } from '@onecx/angular-integration-interface'
import { provideTranslateTestingService } from '@onecx/angular-testing'

import {
  WorkspaceMenuItem,
  WorkspaceProductAPIService,
  MenuItemAPIService,
  MenuItem,
  Product,
  Microfrontend,
  Scope,
  Target
} from 'src/app/shared/generated'
import { provideTestNoopAnimations } from 'src/app/shared/legacy-animations'

import { MenuDetailComponent, MenuURL } from './menu-detail.component'

const form = new FormGroup({
  parentItemId: new FormControl('some parent id'),
  key: new FormControl('key', Validators.minLength(2)),
  name: new FormControl('name'),
  position: new FormControl('1'),
  disabled: new FormControl<boolean>(false),
  external: new FormControl<boolean>(false),
  target: new FormControl<string>('_self'),
  url: new FormControl('url'),
  badge: new FormControl('badge'),
  scope: new FormControl('scope'),
  description: new FormControl('description')
})

const mockMenuItems: MenuItem[] = [
  {
    id: 'id1',
    modificationCount: 0,
    parentItemId: 'parentId',
    key: 'key',
    name: 'menu name',
    position: 0,
    external: false,
    target: Target.Self,
    disabled: false,
    badge: 'badge',
    scope: Scope.App,
    description: 'description',
    url: '/workspace'
  },
  {
    id: 'id2',
    parentItemId: 'parentId',
    key: 'key2',
    name: 'menu2 name',
    i18n: { ['es']: 'es' },
    url: '/workspace',
    modificationCount: 0
  },
  {
    id: 'id',
    modificationCount: 0,
    parentItemId: 'parentId',
    key: 'key',
    name: 'menu name',
    position: 0,
    external: false,
    target: Target.Blank,
    disabled: false,
    badge: 'badge',
    scope: Scope.App,
    description: 'description',
    url: 'http://testdomain/workspace'
  },
  {
    id: 'id',
    modificationCount: 0,
    parentItemId: 'parentId',
    key: 'key',
    name: 'menu name',
    position: 0,
    external: false,
    target: Target.Self,
    disabled: false,
    badge: 'badge',
    scope: Scope.App,
    description: 'description',
    url: 'path'
  },
  {
    id: 'id',
    modificationCount: 0,
    parentItemId: 'parentId',
    key: 'key',
    name: 'menu name',
    position: 0,
    external: false,
    target: Target.Self,
    disabled: false,
    badge: 'badge',
    scope: Scope.App,
    description: 'description',
    url: 'PATHEXT'
  }
]

const microfrontend: Microfrontend = {
  id: 'id',
  appId: 'appId',
  basePath: '/path'
}

const product: Product = {
  id: 'prod id',
  baseUrl: '/base',
  productName: 'prod name',
  displayName: 'display name',
  description: 'description',
  microfrontends: [microfrontend],
  modificationCount: 1
}

describe('MenuDetailComponent', () => {
  let component: MenuDetailComponent
  let fixture: ComponentFixture<MenuDetailComponent>
  let mockUserService: any

  const msgServiceSpy = jasmine.createSpyObj<PortalMessageService>('PortalMessageService', ['success', 'error'])
  const wProductApiServiceSpy = {
    getProductsByWorkspaceId: jasmine.createSpy('getProductsByWorkspaceId').and.returnValue(of([]))
  }
  const menuApiServiceSpy = {
    getMenuItemById: jasmine.createSpy('getMenuItemById').and.returnValue(of(mockMenuItems)),
    createMenuItemForWorkspace: jasmine.createSpy('createMenuItemForWorkspace').and.returnValue(of(mockMenuItems)),
    updateMenuItem: jasmine.createSpy('updateMenuItem').and.returnValue(of(mockMenuItems))
  }
  const translateServiceSpy = jasmine.createSpyObj('TranslateService', ['get'])
  const locationSpy = jasmine.createSpyObj<Location>('Location', ['back'])

  const mockActivatedRouteSnapshot: Partial<ActivatedRouteSnapshot> = { params: { id: 'mockId' } }
  const mockActivatedRoute: Partial<ActivatedRoute> = {
    snapshot: mockActivatedRouteSnapshot as ActivatedRouteSnapshot
  }

  function initTestComponent(displayDetailDialog = false): void {
    fixture = TestBed.createComponent(MenuDetailComponent)
    component = fixture.componentInstance
    fixture.componentRef.setInput('workspaceId', 'workspaceId')
    fixture.componentRef.setInput('displayDetailDialog', displayDetailDialog)
    fixture.detectChanges()
  }

  /** set input signals after the fixture was created (no re-render needed for logic-only tests) */
  function setInput(name: string, value: unknown): void {
    fixture.componentRef.setInput(name, value)
  }

  beforeEach(async () => {
    mockUserService = { lang$: new BehaviorSubject('de') }
    await TestBed.configureTestingModule({
      imports: [MenuDetailComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTestNoopAnimations(),
        provideRouter([{ path: '', component: MenuDetailComponent }]),
        provideTranslateTestingService({
          de: require('src/assets/i18n/de.json'),
          en: require('src/assets/i18n/en.json')
        }),
        { provide: ActivatedRoute, useValue: mockActivatedRoute },
        { provide: Location, useValue: locationSpy },
        { provide: UserService, useValue: mockUserService },
        { provide: PortalMessageService, useValue: msgServiceSpy },
        { provide: WorkspaceProductAPIService, useValue: wProductApiServiceSpy },
        { provide: MenuItemAPIService, useValue: menuApiServiceSpy }
      ]
    })
      .overrideComponent(MenuDetailComponent, {
        set: {
          providers: [
            { provide: MenuItemAPIService, useValue: menuApiServiceSpy },
            { provide: WorkspaceProductAPIService, useValue: wProductApiServiceSpy },
            { provide: PortalMessageService, useValue: msgServiceSpy }
          ]
        }
      })
      .compileComponents()

    msgServiceSpy.success.calls.reset()
    msgServiceSpy.error.calls.reset()
    wProductApiServiceSpy.getProductsByWorkspaceId.calls.reset()
    menuApiServiceSpy.getMenuItemById.calls.reset()
    menuApiServiceSpy.createMenuItemForWorkspace.calls.reset()
    menuApiServiceSpy.updateMenuItem.calls.reset()
    translateServiceSpy.get.calls.reset()
    // to spy data: refill with neutral data
    wProductApiServiceSpy.getProductsByWorkspaceId.and.returnValue(of([]))
  })

  beforeEach(() => {
    initTestComponent()
    component.menuItemForm = form
  })

  it('should create', () => {
    expect(component).toBeTruthy()
  })

  describe('ngOnChanges', () => {
    it('should init menuItem and set menuItemForm in create mode onChanges', () => {
      setInput('changeMode', 'CREATE')
      spyOn(component.menuItemForm, 'reset')
      setInput('menuItemOrg', { id: 'menuItemId' })
      setInput('displayDetailDialog', true)

      component.ngOnChanges()

      expect(component.menuItemForm.reset).toHaveBeenCalled()
      expect(component.menuItem?.parentItemId).toBe('menuItemId')
      expect(component.menuItemForm.controls['parentItemId'].value).toBe('menuItemId')
    })

    it('should init menuItem and set menuItemForm in create mode onChanges - no parent', () => {
      setInput('changeMode', 'CREATE')
      setInput('menuItemOrg', undefined)
      setInput('displayDetailDialog', true)
      spyOn(component, 'getMaxChildrenPosition')

      component.ngOnChanges()

      expect(component.menuItem?.parentItemId).toBeUndefined()
      expect(component.menuItem?.position).toBe(0)
      expect(component.getMaxChildrenPosition).toHaveBeenCalledTimes(0)
    })

    it('should init menuItem and set menuItemForm in create mode onChanges - no children', () => {
      const item: WorkspaceMenuItem = {
        id: 'id',
        position: 0,
        children: []
      }
      expect(component.getMaxChildrenPosition(item)).toEqual(0)
    })

    it('should init menuItem and set menuItemForm in create mode onChanges - 1 children', () => {
      const item: WorkspaceMenuItem = {
        id: 'id',
        position: 0,
        children: [{ id: 'id2' }]
      }
      expect(component.getMaxChildrenPosition(item)).toEqual(1)
    })

    it('should get menu item in view mode onChanges with extra ROOT menu url entry', async () => {
      const menuItem = { ...mockMenuItems[0], url: '/' }
      menuApiServiceSpy.getMenuItemById.and.returnValue(of(menuItem))
      wProductApiServiceSpy.getProductsByWorkspaceId.and.returnValue(of([product]))
      setInput('changeMode', 'VIEW')
      setInput('menuItemOrg', { id: menuItem.id })
      setInput('displayDetailDialog', true)

      component.ngOnChanges()
      await fixture.whenStable()

      expect(component.menuItem).toEqual(menuItem)
    })

    it('should prepare mfe paths for menu items - empty product path', () => {
      setInput('changeMode', 'VIEW')
      setInput('workspaceId', 'wId')
      setInput('displayDetailDialog', true)
      setInput('menuItems', mockMenuItems)
      menuApiServiceSpy.getMenuItemById.and.returnValue(of(mockMenuItems[0]))
      const mfe: Microfrontend = { id: 'id', appId: 'appId', basePath: '/mfePath' }
      const prod: Product = {
        baseUrl: undefined,
        productName: 'prod name',
        displayName: 'display name',
        microfrontends: [mfe]
      }
      wProductApiServiceSpy.getProductsByWorkspaceId.and.returnValue(of([prod]))

      component.ngOnChanges()

      expect(component.menuItems()).toHaveSize(5)
    })

    it('should prepare mfe paths for menu items - empty mfe path', () => {
      setInput('changeMode', 'VIEW')
      setInput('workspaceId', 'wId')
      setInput('displayDetailDialog', true)
      setInput('menuItems', mockMenuItems)
      menuApiServiceSpy.getMenuItemById.and.returnValue(of(mockMenuItems[0]))
      const mfe: Microfrontend = { id: 'id', appId: 'appId', basePath: undefined }
      const prod: Product = {
        baseUrl: '/prod-base',
        productName: 'prod name',
        displayName: 'display name',
        microfrontends: [mfe]
      }
      wProductApiServiceSpy.getProductsByWorkspaceId.and.returnValue(of([prod]))

      component.ngOnChanges()

      expect(component.menuItems()?.length).toEqual(5)
    })

    it('should call getMenuItem in view mode onChanges and fetch undefined menuItem', () => {
      menuApiServiceSpy.getMenuItemById.and.returnValue(of(undefined))
      setInput('changeMode', 'VIEW')
      setInput('menuItemOrg', { id: 'menuItemId' })
      setInput('displayDetailDialog', true)

      component.ngOnChanges()

      expect(component.menuItem).toBeUndefined()
    })

    it('should call getMenuItem in view mode onChanges and catch error if api call fails', async () => {
      const errorResponse = { status: 400, statusText: 'Error on getting menu items' }
      menuApiServiceSpy.getMenuItemById.and.returnValue(throwError(() => errorResponse))
      setInput('changeMode', 'VIEW')
      setInput('menuItemOrg', { id: 'menuItemId' })
      setInput('displayDetailDialog', true)
      spyOn(console, 'error')

      component.ngOnChanges()
      await fixture.whenStable()

      expect(msgServiceSpy.error).toHaveBeenCalledWith({ summaryKey: 'DIALOG.MENU.MENU_ITEM_NOT_FOUND' })
      expect(console.error).toHaveBeenCalledWith('getMenuItemById', errorResponse)
    })

    it('should log an error when getMenuItem rejects', async () => {
      const error = new Error('getMenuItem failed')
      spyOn(component as any, 'getMenuItem').and.returnValue(Promise.reject(error))
      const consoleErrorSpy = spyOn(console, 'error')
      setInput('changeMode', 'VIEW')
      setInput('displayDetailDialog', true)

      component.ngOnChanges()
      await Promise.resolve()

      expect(consoleErrorSpy).toHaveBeenCalledOnceWith(error)
    })

    it('should filter out items with isSpecial set to true', () => {
      component.mfeItems = [{ isSpecial: false }, { isSpecial: true }, { isSpecial: false }, { isSpecial: true }]

      component['cleanupMfeUrls']()

      expect(component.mfeItems).toEqual([{ isSpecial: false }, { isSpecial: false }])
    })

    describe('loadMfeUrls', () => {
      it('should loadMfeUrls: with product display name', async () => {
        menuApiServiceSpy.getMenuItemById.and.returnValue(of(mockMenuItems[0]))
        wProductApiServiceSpy.getProductsByWorkspaceId.and.returnValue(of([product]))
        setInput('changeMode', 'VIEW')
        setInput('menuItemOrg', { id: 'menuItemId' })
        setInput('workspaceId', 'workspaceId')
        setInput('displayDetailDialog', true)

        component.ngOnChanges()
        await fixture.whenStable()

        const controlMfeItems: MenuURL[] = []
        controlMfeItems.push({ mfePath: '/workspace', product: 'MENU_ITEM.URL.UNKNOWN.PRODUCT', isSpecial: true })
        controlMfeItems.push({ mfePath: '', product: 'MENU_ITEM.URL.EMPTY' })
        controlMfeItems.push({ ...microfrontend, mfePath: '/base/path', product: 'display name', isSpecial: false })
        expect(component.mfeItems).toEqual(controlMfeItems)
      })

      it('should display error when trying to loadMfeUrls', async () => {
        const errorResponse = { status: 400, statusText: 'Error on getting workspace products' }
        menuApiServiceSpy.getMenuItemById.and.returnValue(of(mockMenuItems[0]))
        wProductApiServiceSpy.getProductsByWorkspaceId.and.returnValue(throwError(() => errorResponse))
        setInput('changeMode', 'VIEW')
        setInput('workspaceId', 'workspaceId')
        setInput('menuItemOrg', { id: 'menuItemId' })
        setInput('displayDetailDialog', true)
        spyOn(console, 'error')

        component.ngOnChanges()
        await fixture.whenStable()

        expect(console.error).toHaveBeenCalledWith('getProductsByWorkspaceId', errorResponse)
      })

      it('should return if no mfeItems are there to load', () => {
        const controlMfeItems: MenuURL[] = []
        controlMfeItems.push({ mfePath: '/workspace', product: 'MENU_ITEM.URL.UNKNOWN.PRODUCT', isSpecial: true })
        controlMfeItems.push({ mfePath: '', product: 'MENU_ITEM.URL.EMPTY' })
        component.mfeItems = controlMfeItems

        component['loadMfeUrls']()

        expect(wProductApiServiceSpy.getProductsByWorkspaceId).not.toHaveBeenCalled()
      })
    })

    describe('sort mfe pathes', () => {
      it('should sort urls by path 1 - non-empty', () => {
        const a: MenuURL = { mfePath: 'a' }
        const b: MenuURL = { mfePath: 'b' }
        const urls: MenuURL[] = [b, a]

        urls.sort((x, y) => component.sortMfesByPath(x, y))

        expect(urls).toEqual([a, b])
      })

      it('should sort urls by path 1 - empty', () => {
        const a: MenuURL = { mfePath: undefined }
        const b: MenuURL = { mfePath: 'b' }
        let urls: MenuURL[] = [a, b]

        urls.sort((x, y) => component.sortMfesByPath(x, y))

        expect(urls).toEqual([a, b])

        urls = [b, a]

        urls.sort((x, y) => component.sortMfesByPath(x, y))

        expect(urls).toEqual([a, b])
      })
    })
  })

  describe('prepareUrlList', () => {
    it('should prepare URL list with correct mfePath', () => {
      component.mfeItems = [microfrontend]

      const result = component['prepareUrlList']('http://url')

      expect(result).toEqual({
        mfePath: 'http://url',
        product: 'MENU_ITEM.URL.HTTP',
        isSpecial: true
      } as MenuURL)
    })

    it('should return the matching item for a perfect match', () => {
      const mfeItems: MenuURL[] = [
        { mfePath: 'http://url/path1', product: 'Product 1' },
        { mfePath: 'http://url/path2', product: 'Product 2' }
      ]

      component.mfeItems = mfeItems

      const [result, itemCreated] = component['searchMfeForBasePathMatch']('http://url/path1')

      expect(result).toEqual(mfeItems[0])
      expect(itemCreated).toBe(false)
    })

    it('should return a special item for an extended match', () => {
      const mfeItems: MenuURL[] = [
        { mfePath: 'http://url/path1', product: 'Product 1' },
        { mfePath: 'http://url/path2', product: 'Product 2' }
      ]

      component.mfeItems = mfeItems

      const [result, itemCreated] = component['searchMfeForBasePathMatch']('http://url/path1/subpath')

      expect(result).toEqual({ ...mfeItems[0], mfePath: 'http://url/path1/subpath', isSpecial: true })
      expect(itemCreated).toBe(true)
    })
  })

  /***************************************************************************
   * SAVE => CREATE + UPDATE
   **************************************************************************/

  it('should log error and return if form invalid onMenuSave', () => {
    const form = new FormGroup({
      parentItemId: new FormControl('some parent id'),
      key: new FormControl('key', Validators.minLength(2))
    })
    form.controls['key'].setValue('')
    form.controls['key'].setErrors({ minLength: true })
    component.menuItemForm = form
    spyOn(console, 'error')

    component.onMenuSave()

    expect(console.error).toHaveBeenCalledWith('invalid form', component.menuItemForm)
  })

  it('should retrieve mfePath from url form control if it is an object onMenuSave', () => {
    const form = new FormGroup({
      parentItemId: new FormControl('some parent id'),
      key: new FormControl('key', Validators.minLength(2)),
      name: new FormControl('name'),
      position: new FormControl('1'),
      disabled: new FormControl<boolean>(false),
      external: new FormControl<boolean>(false),
      target: new FormControl<string>('_self'),
      url: new FormControl({
        mfePath: 'url mfePath'
      }),
      badge: new FormControl('badge'),
      scope: new FormControl('scope'),
      description: new FormControl('description')
    })
    component.menuItemForm = form
    component.menuItem = mockMenuItems[0]

    component.onMenuSave()

    expect(component.menuItem.url).toBe('url mfePath')
  })

  describe('creation', () => {
    it('should save a menu: create', () => {
      menuApiServiceSpy.createMenuItemForWorkspace.and.returnValue(of({}))
      component.menuItemForm = new FormGroup({
        parentItemId: new FormControl('some parent id'),
        key: new FormControl('key', Validators.minLength(2)),
        name: new FormControl('name'),
        position: new FormControl('1'),
        disabled: new FormControl<boolean>(false),
        external: new FormControl<boolean>(false),
        target: new FormControl<string>('_self'),
        url: new FormControl('url'),
        badge: new FormControl('badge'),
        scope: new FormControl('scope'),
        description: new FormControl('description')
      })
      component.menuItem = mockMenuItems[0]
      setInput('changeMode', 'CREATE')
      component.languagesDisplayed = [{ label: 'English', value: 'en', data: 'data' }]

      component.onMenuSave()

      expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'ACTIONS.CREATE.MESSAGE.MENU_CREATE.OK' })
    })

    it('should display error message on save menu: create', () => {
      const errorResponse = { status: 400, statusText: 'Error on creating a menu item' }
      menuApiServiceSpy.createMenuItemForWorkspace.and.returnValue(throwError(() => errorResponse))
      component.menuItemForm = form
      component.menuItem = mockMenuItems[0]
      setInput('changeMode', 'CREATE')
      spyOn(console, 'error')

      component.onMenuSave()

      expect(msgServiceSpy.error).toHaveBeenCalledWith({ summaryKey: 'ACTIONS.CREATE.MESSAGE.MENU_CREATE.NOK' })
      expect(console.error).toHaveBeenCalledWith('createMenuItemForWorkspace', errorResponse)
    })
  })

  describe('editing', () => {
    it('should save a menu: edit', () => {
      menuApiServiceSpy.updateMenuItem.and.returnValue(of(mockMenuItems))
      component.menuItemForm = form
      component.menuItem = mockMenuItems[0]
      setInput('menuItems', mockMenuItems)
      setInput('menuItemOrg', { id: 'id' })
      setInput('changeMode', 'EDIT')

      component.onMenuSave()

      expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'ACTIONS.EDIT.MESSAGE.MENU.OK' })
    })

    it('should display error message on save menu: edit', () => {
      const errorResponse = { status: 400, statusText: 'Error on creating a menu item' }
      menuApiServiceSpy.updateMenuItem.and.returnValue(throwError(() => errorResponse))
      spyOn(console, 'error')
      component.menuItemForm = form
      component.menuItem = mockMenuItems[0]
      setInput('changeMode', 'EDIT')
      setInput('menuItemOrg', { id: 'menuItemId' })

      component.onMenuSave()

      expect(msgServiceSpy.error).toHaveBeenCalledWith({ summaryKey: 'ACTIONS.EDIT.MESSAGE.MENU.NOK' })
      expect(console.error).toHaveBeenCalledWith('updateMenuItem', errorResponse)
    })
  })

  describe('tabs', () => {
    it('should update selectedTabIndex onTabChange', () => {
      const tabValue = '1'

      component.onTabChange(tabValue)

      expect(component.selectedTabIndex).toBe(tabValue)
    })

    it('should convert a numeric tab value to its string form on onTabChange', () => {
      // a number (not a string) tab value exercises the `e.toString()` side of the ternary
      component.onTabChange(2)

      expect(component.selectedTabIndex).toBe('2')
    })
  })

  describe('translations', () => {
    it('should return if no languagesDisplayed on prepareLanguagePanel', () => {
      const languagesDisplayed = [
        { label: component.languageNames['de'], value: 'de', data: '' },
        { label: component.languageNames['en'], value: 'en', data: '' }
      ]
      component.languagesDisplayed = languagesDisplayed

      component.prepareLanguagePanel()

      expect(component.languagesDisplayed).toBe(languagesDisplayed)
    })

    it('should prepareLanguagePanel: language of menuItem is added', () => {
      const languagesDisplayed: any = []
      component.languagesDisplayed = languagesDisplayed
      component.menuItem = mockMenuItems[1]
      spyOn(component, 'onAddLanguage')

      component.prepareLanguagePanel()

      expect(component.onAddLanguage).toHaveBeenCalled()
    })

    it('should prepareLanguagePanel: language of menuItem exists', () => {
      const languagesDisplayed: any = []
      component.languagesDisplayed = languagesDisplayed
      const mockMenuItem: MenuItem = {
        id: 'id2',
        parentItemId: 'parentId',
        key: 'key2',
        name: 'menu2 name',
        i18n: { ['en']: 'en' },
        url: '/workspace',
        modificationCount: 0
      }
      component.menuItem = mockMenuItem

      component.prepareLanguagePanel()

      expect(component.languagesDisplayed[1].value).toBe('en')
    })

    it('should remove language from languagesDisplayed, add it to languagesAvailable', () => {
      component.languagesDisplayed = [{ label: 'French', value: 'fr', data: 'Data' }]
      component.languagesAvailable = [{ label: 'German', value: 'de', data: 'Data' }]

      component.onRemoveLanguage('fr')

      expect(component.languagesDisplayed).toHaveSize(0)
      expect(component.languagesAvailable).toHaveSize(2)

      component.languagesDisplayed = [{ label: 'German', value: 'de', data: 'Data' }]

      component.onRemoveLanguage('de')

      expect(component.languagesDisplayed).toHaveSize(1)

      component.languagesDisplayed = []

      component.onRemoveLanguage('de')
    })

    it('should add language to languagesDisplayed from languagesAvailable using string value', () => {
      component.languagesDisplayed = []
      component.languagesAvailable = [{ label: 'English', value: 'en', data: '' }]

      component.onAddLanguage('en')

      expect(component.languagesDisplayed).toEqual(
        jasmine.arrayContaining([{ label: 'English', value: 'en', data: '' }])
      )
      expect(component.languagesAvailable).toHaveSize(0)
    })

    it('should return label of language if in languagesDisplayed', () => {
      component.languagesDisplayed = [{ label: 'English', value: 'en', data: '' }]

      const label = component.getLanguageLabel('en')

      expect(label).toBe('English')
    })

    it('should return undefined if not exactly one match with languagesDisplayed', () => {
      component.languagesDisplayed = [
        { label: 'English', value: 'en1', data: '' },
        { label: 'English2', value: 'en2', data: '' }
      ]

      const label = component.getLanguageLabel('en')

      expect(label).toBeUndefined()
    })

    it('if not in languagesDisplayed: return undefined on getLanguageLabel', () => {
      component.languagesDisplayed = []

      const label = component.getLanguageLabel('en')

      expect(label).toBeUndefined()
    })

    it('should return true if language not in languagesDisplayed', () => {
      component.languagesDisplayed = [{ label: 'English', value: 'en', data: '' }]

      expect(component.displayLanguageField('de')).toBeTrue()
      expect(component.displayLanguageField('en')).toBeFalse()
    })
  })

  describe('UI events', () => {
    it('onDropDownClick: expect filteredMfes filled', () => {
      const event: any = { overlayVisible: false }
      const mfeItems: MenuURL[] = [
        { mfePath: 'http://url/path1', product: 'Product 1' },
        { mfePath: 'http://url/path2', product: 'Product 2' }
      ]
      component.mfeItems = mfeItems

      component.onDropdownClick(event)

      expect(component.filteredMfes).toHaveSize(2)
    })

    it('onClearUrl', () => {
      const controlMfeItems: MenuURL[] = []
      controlMfeItems.push({ mfePath: '', product: 'MENU_ITEM.URL.EMPTY' })
      controlMfeItems.push({
        mfePath: 'http://testdomain/workspace',
        product: 'MENU_ITEM.URL.HTTP',
        isSpecial: true
      })

      component.mfeItems = controlMfeItems
      component.onClearUrl()

      expect(component.menuItemForm.controls['url'].value).toEqual(controlMfeItems[0])
    })
  })

  describe('Closing dialog', () => {
    it('should emit false when onCloseDialog is called', () => {
      spyOn(component.dataChanged, 'emit')
      setInput('menuItemOrg', mockMenuItems[0])

      component.onCloseDialog()

      expect(component.dataChanged.emit).toHaveBeenCalledWith(false)
    })
  })

  describe('Filtering', () => {
    it('should call onFilterPaths with correct query when keyup event is triggered', () => {
      // component is OnPush: a plain field assignment on an already-checked fixture view
      // does not re-render (fixture.detectChanges() only force-checks the root view),
      // so re-init the fixture with the dialog open to get a freshly rendered view
      initTestComponent(true)
      component.menuItemForm = form
      // Spy on the onFilterPaths method (after re-init, on the new component instance)
      spyOn(component, 'onFilterPaths')
      const mockEvent = new KeyboardEvent('keyup', {
        bubbles: true,
        cancelable: true
      })
      // Create a mock event with a target value
      const inputElement = fixture.debugElement.query(By.css('#ws_menu_detail_field_url_input')).nativeElement
      inputElement.value = 'test query'
      Object.defineProperty(mockEvent, 'target', { writable: false, value: inputElement })

      // Dispatch the event
      component.onKeyUpUrl(mockEvent)

      // Assert that onFilterPaths was called with the correct argument
      expect(component.onFilterPaths).toHaveBeenCalled()
    })

    /**
     * FILTER URL (query)
     *   try to filter with best match with some exceptions:
     *     a) empty query => list all
     *     b) unknown entry => list all
     */
    it('should filter when query is empty', () => {
      const mockEvent = { originalEvent: new Event('filter'), query: undefined! }
      component.menuItemForm = new FormGroup({
        url: new FormControl(''),
        external: new FormControl(false),
        target: new FormControl<string>('_self')
      })
      component.mfeItems = [microfrontend]

      component.onFilterPaths(mockEvent)

      expect(component.filteredMfes).toHaveSize(1)
      expect(component.filteredMfes[0].id).toBe('id')
    })

    it('should assign filtered MenuURL items if query equals microfrontend mfePath', () => {
      const mf: MenuURL = {
        id: 'id',
        appId: 'appId',
        basePath: '/path',
        mfePath: '/path'
      }
      const mockEvent = { originalEvent: new Event('filter'), query: '/path' }

      component.mfeItems = [mf]
      component.onFilterPaths(mockEvent)

      expect(component.filteredMfes).toEqual(component.mfeItems)
    })

    it('should use url object mfePath if query is not provided', () => {
      component.menuItemForm.controls['url'].setValue({ mfePath: '/path' })
      const mockEvent = { originalEvent: new Event('filter'), query: '' }

      component.mfeItems = [{ id: 'id1', appId: 'appId1', basePath: '/base1', mfePath: '/path' }]

      component.onFilterPaths(mockEvent)

      expect(component.filteredMfes).toHaveSize(1)
      expect(component.filteredMfes[0].mfePath).toBe('/path')
    })

    it('should filter MenuURL items based on the query', () => {
      const mockEvent = { originalEvent: new Event('filter'), query: '/pa' }
      component.menuItemForm = new FormGroup({
        url: new FormControl(''),
        external: new FormControl(false),
        target: new FormControl<string>('_self')
      })
      const microfrontendNoId: Microfrontend = {
        appId: 'appId',
        basePath: 'path'
      }
      component.mfeItems = [
        { ...microfrontendNoId, mfePath: '/path' },
        { ...microfrontend, mfePath: '/path' }
      ]

      component.onFilterPaths(mockEvent)

      expect(component.filteredMfes).toHaveSize(2)
      expect(component.filteredMfes[0].id).toBeUndefined()
    })

    it('should adjust extern checkbox', () => {
      const ev: any = { value: { mfePath: 'path' } }
      spyOn(component, 'adjustExternalLinkCheckbox').withArgs(ev.value.mfePath)

      component.onSelect(ev)

      expect(component['adjustExternalLinkCheckbox']).toHaveBeenCalledWith(ev.value.mfePath)
    })
  })

  describe('language', () => {
    it('should set German date format', () => {
      mockUserService.lang$.next('de')
      initTestComponent()

      expect(component.dateFormat).toBe('dd.MM.yyyy HH:mm:ss')
    })

    it('should set English date format', () => {
      mockUserService.lang$.next('en')
      initTestComponent()

      expect(component.dateFormat).toBe('M/d/yy, hh:mm:ss a')
    })
  })
})

/*****************************************************************************
 * Test modification of built-in Angular class registerOnChange at top of the file
 */
@Component({
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<input type="text" [(ngModel)]="value" />`
})
class TestComponent {
  value: any = ''
}

describe('DefaultValueAccessor prototype modification', () => {
  let component: TestComponent
  let fixture: ComponentFixture<TestComponent>
  let inputElement: HTMLInputElement

  function initTestComponent(): void {
    fixture = TestBed.createComponent(TestComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestComponent]
    }).compileComponents()

    initTestComponent()
    inputElement = fixture.nativeElement.querySelector('input')
  })

  it('should trim the value on model change: value is of type string', () => {
    inputElement.value = '  test  '
    inputElement.dispatchEvent(new Event('input'))

    expect(component.value).toBe('test')
  })
})
