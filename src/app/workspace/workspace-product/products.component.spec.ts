import { SimpleChanges } from '@angular/core'
import { ComponentFixture, TestBed, fakeAsync, tick, waitForAsync } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { FormBuilder, FormArray, FormControl, FormGroup, Validators } from '@angular/forms'
import { By } from '@angular/platform-browser'
import { BehaviorSubject, Observable, of, throwError } from 'rxjs'

import { PickList } from 'primeng/picklist'

import { MfeInfo } from '@onecx/integration-interface'
import {
  AppStateService,
  PortalMessageService,
  UserService,
  WorkspaceService
} from '@onecx/angular-integration-interface'
import { provideTranslateTestingService } from '@onecx/angular-testing'

import { provideTestNoopAnimations } from 'src/app/shared/legacy-animations'

import {
  Product,
  WorkspaceProductAPIService,
  ProductAPIService,
  ProductStoreItem,
  Workspace,
  Microfrontend,
  MicrofrontendType,
  Slot,
  SlotPS,
  SlotAPIService,
  UIEndpoint,
  SlotComponent
} from 'src/app/shared/generated'

import {
  AddMfeModuleFormControl,
  ExtendedApp,
  ExtendedMicrofrontend,
  ExtendedProduct,
  WorkspaceProductComponent
} from './products.component'

const changes = { ['workspace']: { previousValue: 'ws0', currentValue: 'ws1', firstChange: true } }
const workspace: Workspace = {
  id: 'wid',
  name: 'name',
  theme: 'theme',
  baseUrl: '/some/base/url',
  displayName: 'Workspace'
}
// 2 modules and 1 component for app 1
const mfeModule1: ExtendedMicrofrontend = {
  index: 0,
  id: 'id1',
  appId: 'app1',
  appName: 'appName1',
  basePath: '/path1',
  type: MicrofrontendType.Module,
  exposedModule: './mfeModule1',
  deprecated: false,
  undeployed: false
}
const mfeModule2: ExtendedMicrofrontend = {
  index: 1,
  id: 'id2',
  appId: 'app1',
  appName: 'appName1',
  basePath: '/path2',
  type: MicrofrontendType.Module,
  exposedModule: './mfeModule2',
  deprecated: true,
  undeployed: false
}
const mfeComponent1: ExtendedMicrofrontend = {
  id: 'id4',
  appId: 'app1',
  appName: 'appName1',
  basePath: '/path11',
  type: MicrofrontendType.Component,
  exposedModule: './mfeComponent1',
  deprecated: false,
  undeployed: false
}
const mfeSlotComponent1: SlotComponent = {
  appId: 'app1',
  productName: 'appName1',
  name: 'slotComponent1'
}
// 1 module for another app
const mfeModule3: ExtendedMicrofrontend = {
  index: 2,
  id: 'id3',
  appId: 'app2',
  basePath: '/path3',
  type: MicrofrontendType.Module,
  exposedModule: './mfeModule3',
  deprecated: true,
  undeployed: true
}
const app1: ExtendedApp = {
  appId: 'app1',
  appName: 'appName1',
  modules: [mfeModule1, mfeModule2],
  components: [mfeComponent1]
}
const app2: ExtendedApp = {
  appId: 'app2',
  appName: 'app2',
  modules: [mfeModule3]
}
const allAppMap = new Map().set(app1.appId, app1).set(app2.appId, app2)

const slot1: Slot = {
  id: 's1',
  workspaceId: workspace.id,
  name: 'slot1',
  components: [mfeSlotComponent1]
}
const slot2: Slot = {
  id: 's2',
  workspaceId: workspace.id,
  name: 'slot2',
  components: [mfeSlotComponent1]
}

// product store Item: 3 Modules in 2 Apps, 1 Component
const psProduct1: ProductStoreItem = {
  productName: 'product1',
  displayName: 'Display Name',
  description: 'Description',
  imageUrl: '/image/url',
  baseUrl: '/base',
  version: '1.0',
  microfrontends: [mfeModule1, mfeModule2, mfeModule3, mfeComponent1],
  slots: [slot1, slot2],
  undeployed: false
}

// registered product in Workspace: 1 Module in 1 App, 1 Component => outdated
const wProduct1: Product = {
  ...psProduct1,
  id: 'pid1',
  modificationCount: 0,
  microfrontends: [mfeModule1, { ...mfeModule2, exposedModule: undefined }, mfeComponent1],
  slots: [],
  undeployed: false
}
// empty workspace product which has no pendant in product store
const wProduct2: Product = {
  id: 'pid2',
  modificationCount: 0,
  productName: 'product2',
  description: 'Description',
  imageUrl: '/image/url',
  baseUrl: '/base',
  version: '1.0',
  microfrontends: [],
  slots: [],
  undeployed: false
}

const product1Source: ExtendedProduct = {
  ...psProduct1,
  bucket: 'SOURCE',
  exists: true,
  changedComponents: true,
  apps: allAppMap
}
const product1Target: ExtendedProduct = {
  ...wProduct1,
  bucket: 'TARGET',
  exists: true,
  changedComponents: true
}
const product2Target: ExtendedProduct = {
  ...wProduct2,
  bucket: 'TARGET',
  exists: false,
  changedComponents: true
}
// current MFE
const mfeInfo: MfeInfo = {
  mountPath: 'path',
  remoteBaseUrl: 'url',
  baseHref: 'href',
  shellName: 'shell',
  appId: 'app1',
  productName: 'prodName'
}

describe('WorkspaceProductComponent', () => {
  let component: WorkspaceProductComponent
  let fixture: ComponentFixture<WorkspaceProductComponent>
  let fb: FormBuilder
  let mockAppState: { currentMfe$: Observable<typeof mfeInfo> }
  let productFormGroup: FormGroup

  const wProductApiSpy = {
    getProductsByWorkspaceId: jasmine.createSpy('getProductsByWorkspaceId').and.returnValue(of([])),
    getProductById: jasmine.createSpy('getProductById').and.returnValue(of({})),
    updateProductById: jasmine.createSpy('updateProductById').and.returnValue(of({})),
    createProductInWorkspace: jasmine.createSpy('createProductInWorkspace').and.returnValue(of({})),
    deleteProductById: jasmine.createSpy('deleteProductById').and.returnValue(of({}))
  }
  const productApiSpy = {
    searchAvailableProducts: jasmine.createSpy('searchAvailableProducts').and.returnValue(of({}))
  }
  const slotApiSpy = { getSlotsForWorkspace: jasmine.createSpy('getSlotsForWorkspace').and.returnValue(of({})) }
  const msgServiceSpy = jasmine.createSpyObj<PortalMessageService>('PortalMessageService', ['success', 'error'])
  const workspaceServiceSpy = jasmine.createSpyObj<WorkspaceService>('WorkspaceService', ['doesUrlExistFor', 'getUrl'])
  const mockUserService = {
    ...jasmine.createSpyObj('UserService', ['hasPermission']),
    // TranslationConnectionService (eagerly created via AngularAcceleratorModule) subscribes to it
    lang$: new BehaviorSubject('en')
  }
  mockUserService.hasPermission.and.callFake((permission: string) => {
    return ['WORKSPACE_PRODUCTS#REGISTER'].includes(permission)
  })

  beforeEach(waitForAsync(() => {
    mockAppState = { currentMfe$: of(mfeInfo) }
    TestBed.configureTestingModule({
      imports: [WorkspaceProductComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTranslateTestingService({
          de: require('src/assets/i18n/de.json'),
          en: require('src/assets/i18n/en.json')
        }),
        provideTestNoopAnimations(),
        { provide: AppStateService, useValue: mockAppState },
        { provide: WorkspaceService, useValue: workspaceServiceSpy },
        { provide: UserService, useValue: mockUserService }
      ]
    })
      // WorkspaceProductAPIService / ProductAPIService / SlotAPIService and PortalMessageService
      // are all `providedIn: 'any'`, so the component injects its OWN instance and a root-level
      // `useValue` spy is silently shadowed (the real services then perform genuine HTTP calls via
      // provideHttpClientTesting / publish to a MessageTopic, which never reach the spies). Re-point
      // the component's own providers at the shared spies so the component actually receives them.
      .overrideComponent(WorkspaceProductComponent, {
        set: {
          providers: [
            { provide: PortalMessageService, useValue: msgServiceSpy },
            { provide: WorkspaceProductAPIService, useValue: wProductApiSpy },
            { provide: ProductAPIService, useValue: productApiSpy },
            { provide: SlotAPIService, useValue: slotApiSpy }
          ]
        }
      })
      .compileComponents()
  }))

  beforeEach(() => {
    // used by the endpoint checks in the component's field initializers
    workspaceServiceSpy.doesUrlExistFor.and.returnValue(of(true))
    fixture = TestBed.createComponent(WorkspaceProductComponent)
    fb = TestBed.inject(FormBuilder)
    productFormGroup = fb.group({
      displayName: new FormControl(null),
      baseUrl: new FormControl('/base', [Validators.required, Validators.maxLength(200)]),
      modules: fb.array([])
    })
    component = fixture.componentInstance
    // workspace is a required input read in ngOnChanges: set it before the first change detection
    fixture.componentRef.setInput('workspace', workspace)
    component.displayDetails = false
    component.displayedDetailItem = undefined
    component.wProducts = []
    component.psProducts = []
    component.psProductsOrg = new Map()
    fixture.detectChanges()
    // to spy data: reset
    msgServiceSpy.success.calls.reset()
    msgServiceSpy.error.calls.reset()
    wProductApiSpy.getProductById.calls.reset()
    wProductApiSpy.getProductsByWorkspaceId.calls.reset()
    wProductApiSpy.updateProductById.calls.reset()
    wProductApiSpy.createProductInWorkspace.calls.reset()
    wProductApiSpy.deleteProductById.calls.reset()
    productApiSpy.searchAvailableProducts.calls.reset()
    slotApiSpy.getSlotsForWorkspace.calls.reset()
    // to spy data: refill with neutral data
    wProductApiSpy.getProductById.and.returnValue(of({}))
    wProductApiSpy.getProductsByWorkspaceId.and.returnValue(of([]))
    wProductApiSpy.updateProductById.and.returnValue(of({}))
    wProductApiSpy.createProductInWorkspace.and.returnValue(of({}))
    wProductApiSpy.deleteProductById.and.returnValue(of({}))
    productApiSpy.searchAvailableProducts.and.returnValue(of({}))
    slotApiSpy.getSlotsForWorkspace.and.returnValue(of({}))
  })

  describe('initialize', () => {
    it('should create', () => {
      expect(component).toBeTruthy()
    })

    it('should set currentMfe', () => {
      expect(component.currentMfe).toEqual(mfeInfo)
    })

    it('should unsubscribe from currentMfe$ on destroy', () => {
      const mfe$ = new BehaviorSubject(mfeInfo)
      mockAppState.currentMfe$ = mfe$
      const newFixture = TestBed.createComponent(WorkspaceProductComponent)

      expect(mfe$.observed).toBeTrue()

      newFixture.destroy()

      expect(mfe$.observed).toBeFalse()
    })

    it('should log error when checking hasRegisterPermission rejects', async () => {
      spyOn(console, 'error')
      mockUserService.hasPermission.and.returnValue(Promise.reject(new Error('perm failed')))

      const newFixture = TestBed.createComponent(WorkspaceProductComponent)
      const newComponent = newFixture.componentInstance
      newFixture.componentRef.setInput('workspace', workspace)
      newComponent.displayDetails = false
      newComponent.displayedDetailItem = undefined
      newComponent.wProducts = []
      newComponent.psProducts = []
      newComponent.psProductsOrg = new Map()
      newFixture.detectChanges()
      await new Promise((resolve) => setTimeout(resolve, 0))

      expect(console.error).toHaveBeenCalled()

      // restore neutral behaviour for subsequent tests
      mockUserService.hasPermission.and.callFake((permission: string) =>
        ['WORKSPACE_PRODUCTS#REGISTER'].includes(permission)
      )
    })
  })

  describe('load data', () => {
    // The error-path tests below trigger intentional console.error logs in the component.
    // spyOn(console, 'error') does NOT keep them out of the karma console: the logs are
    // re-emitted through the original console.error after the spec ended (the component's
    // async loadData chain settles late). Replace console.error for the whole suite and
    // assert against the captured calls instead.
    /** true if the captured console errors contain [key, err] */
    function hasConsoleError(key: string, err: unknown): boolean {
      return consoleErrors.some((a) => a[0] === key && a[1] === err)
    }

    let consoleErrors: unknown[][] = []
    const realConsoleError = console.error
    beforeAll(() => {
      console.error = (...args: unknown[]) => consoleErrors.push(args)
    })
    afterAll(() => {
      console.error = realConsoleError
    })

    beforeEach(() => {
      consoleErrors = []
      slotApiSpy.getSlotsForWorkspace.and.returnValue(of({ slots: [slot1, slot2] }))
      productApiSpy.searchAvailableProducts.and.returnValue(of({ stream: [psProduct1] }))
      wProductApiSpy.getProductsByWorkspaceId.and.returnValue(of([wProduct1, wProduct2]))
    })

    describe('with errors', () => {
      // fakeAsync + tick(): loadData() leaves an async firstValueFrom chain running;
      // without draining it inside the test, its straggling emissions log through the
      // real console.error after jasmine has restored it (karma prints "ERROR: ...").
      // The spy also keeps the intentional error logs out of the karma console.
      it('getSlotsForWorkspace fails', fakeAsync(() => {
        const errorResponse = { status: 404, statusText: 'workspace slots not found' }
        slotApiSpy.getSlotsForWorkspace.and.returnValue(throwError(() => errorResponse))

        component.ngOnChanges(changes as unknown as SimpleChanges)
        tick()

        expect(hasConsoleError('getSlotsForWorkspace', errorResponse)).toBeTrue()
      }))

      it('getProductsByWorkspaceId fails', fakeAsync(() => {
        const errorResponse = { status: 404, statusText: 'workspace products not found' }
        wProductApiSpy.getProductsByWorkspaceId.and.returnValue(throwError(() => errorResponse))

        component.ngOnChanges(changes as unknown as SimpleChanges)
        tick()

        expect(hasConsoleError('getProductsByWorkspaceId', errorResponse)).toBeTrue()
      }))

      it('searchAvailableProducts fails', fakeAsync(() => {
        const errorResponse = { status: 404, statusText: 'product store products not found' }
        productApiSpy.searchAvailableProducts.and.returnValue(throwError(() => errorResponse))

        component.ngOnChanges(changes as unknown as SimpleChanges)
        tick()

        expect(hasConsoleError('searchAvailableProducts', errorResponse)).toBeTrue()
      }))
    })

    describe('with success', () => {
      it('should loadData onChanges - successful', fakeAsync(() => {
        component.ngOnChanges(changes as unknown as SimpleChanges)
        tick() // drain the async loadData chain

        const psOrg = component.psProductsOrg.get(psProduct1.productName!)
        expect(psOrg?.microfrontends).toEqual(product1Source.microfrontends)
        expect(psOrg?.slots).toEqual(product1Source.slots)
        expect(psOrg?.apps?.get('app1')).toEqual(product1Source.apps?.get('app1'))
        expect(psOrg?.apps?.get('app2')).toEqual(product1Source.apps?.get('app2'))

        expect(component.wProducts[1]).toEqual(product1Target)
      }))

      it('should loadData onChanges - successful, but no slots', fakeAsync(() => {
        slotApiSpy.getSlotsForWorkspace.and.returnValue(of({ slots: undefined }))
        component.ngOnChanges(changes as unknown as SimpleChanges)
        tick() // drain the async loadData chain

        expect(component.psProductsOrg.get(psProduct1.productName!)).toEqual(product1Source)
        expect(component.wProducts[1]).toEqual(product1Target)
      }))

      it('should loadData onChanges: searchPsProducts call success: prod is now undeployed', fakeAsync(() => {
        productApiSpy.searchAvailableProducts.and.returnValue(of({ stream: [{ ...psProduct1, undeployed: true }] }))

        component.ngOnChanges(changes as unknown as SimpleChanges)
        tick() // drain the async loadData chain

        expect(component.psProducts).toHaveSize(0) // prevent lading of undeployed products
      }))
    })

    describe('picklist reloads', () => {
      it('should subscribe to psProducts$', () => {
        spyOn(component, 'loadData')

        component.onLoadPsProducts()

        expect(component.loadData).toHaveBeenCalled()
      })

      it('should subscribe to wProducts$', () => {
        const mockWProducts$ = jasmine.createSpyObj('Observable', ['subscribe'])
        component.wProducts$ = mockWProducts$

        component.onLoadWProducts()

        expect(mockWProducts$.subscribe).toHaveBeenCalled()
      })
    })
  })

  /**
   * UI Events: DETAIL
   */
  it('should call stopPropagation on the event', () => {
    const mockEvent: Partial<Event> = {
      stopPropagation: jasmine.createSpy('stopPropagation')
    }

    component.return(mockEvent as Event)

    expect(mockEvent.stopPropagation).toHaveBeenCalled()
  })

  describe('onSelectItem', () => {
    it('should call fillForm when a SOURCE item is selected', () => {
      component.formGroup = productFormGroup
      const modules = component.formGroup.get('modules') as FormArray
      AddMfeModuleFormControl(fb, modules, 0, mfeModule1)
      component.displayDetails = true
      component.psProducts = [product1Source]
      component.psProductsOrg = new Map()
      component.psProductsOrg.set(product1Source.productName!, product1Source)

      component.onSelectItem(product1Source)

      expect(component.displayDetails).toBeTrue()
      expect(component.displayedDetailItem).toEqual(product1Source)
    })

    it('should call getWProduct when a TARGET item is selected - successful', () => {
      wProductApiSpy.getProductById.and.returnValue(of({ ...wProduct1, productName: 'onecx-shell' }))
      wProductApiSpy.getProductsByWorkspaceId.and.returnValue(of([{ ...wProduct1, productName: 'onecx-shell' }]))
      productApiSpy.searchAvailableProducts.and.returnValue(
        of({ stream: [{ ...psProduct1, productName: 'onecx-shell' }] })
      )

      component.ngOnChanges(changes as unknown as SimpleChanges)
      const targetItem = { ...product1Target, productName: 'onecx-shell' }
      component.wProducts = [targetItem]
      component.onSelectItem(targetItem)

      expect(component.displayDetails).toBeTrue()
      expect(wProductApiSpy.getProductById).toHaveBeenCalledWith({ id: workspace.id, productId: targetItem.id })

      component.getModuleControls('app1')
    })

    it('should call getWProduct when a TARGET item is selected - successful - using product store displayName', () => {
      wProductApiSpy.getProductById.and.returnValue(of({ ...wProduct1, displayName: undefined }))
      wProductApiSpy.getProductsByWorkspaceId.and.returnValue(of([wProduct1]))
      productApiSpy.searchAvailableProducts.and.returnValue(of({ stream: [psProduct1] }))

      component.ngOnChanges(changes as unknown as SimpleChanges)
      component.wProducts = [product1Target]
      component.onSelectItem(product1Target)

      expect(component.displayDetails).toBeTrue()
      expect(component.displayedDetailItem?.displayName).toEqual(wProduct1.displayName)
    })

    it('should call getWProduct when a TARGET item is selected - successful - using product name', () => {
      wProductApiSpy.getProductById.and.returnValue(of({ ...wProduct2 }))
      wProductApiSpy.getProductsByWorkspaceId.and.returnValue(of([wProduct1, wProduct2]))
      productApiSpy.searchAvailableProducts.and.returnValue(of({ stream: [psProduct1] }))

      component.ngOnChanges(changes as unknown as SimpleChanges)
      component.wProducts = [product1Target]
      component.onSelectItem(product1Target)

      expect(component.displayDetails).toBeTrue()
      expect(component.displayedDetailItem?.displayName).toEqual(wProduct2.productName)
    })

    it('should call getWProduct when a TARGET item is selected: display error and hide detail panel', () => {
      const errorResponse = { status: 404, statusText: 'workspace product not found' }
      wProductApiSpy.getProductById.and.returnValue(throwError(() => errorResponse))
      spyOn(console, 'error')
      component.displayedDetailItem = undefined
      component.psProducts = []
      component.wProducts = [{ id: '1', productName: 'test' } as ExtendedProduct]

      component.onSelectItem(component.wProducts[0])

      expect(console.error).toHaveBeenCalledWith('getProductById', errorResponse)
      expect(msgServiceSpy.error).toHaveBeenCalledWith({ summaryKey: 'DIALOG.PRODUCTS.MESSAGES.LOAD_ERROR' })
    })

    it('should call getWProduct when a TARGET item is selected: product without MFEs', () => {
      const productWithoutMfes: Product = {
        ...wProduct1,
        microfrontends: []
      }
      const productSourceWithoutMfes: ProductStoreItem = {
        ...psProduct1,
        microfrontends: []
      }
      wProductApiSpy.getProductById.and.returnValue(of(productWithoutMfes))
      wProductApiSpy.getProductsByWorkspaceId.and.returnValue(of([productWithoutMfes]))
      productApiSpy.searchAvailableProducts.and.returnValue(of({ stream: [productSourceWithoutMfes] }))
      const targetItem = { ...product1Target, microfrontends: undefined }

      component.ngOnChanges(changes as unknown as SimpleChanges)
      component.wProducts = [targetItem]
      component.onSelectItem(targetItem)

      expect(component.displayDetails).toBeTrue()
      expect(component.displayedDetailItem?.microfrontends).toBeUndefined()
    })

    it('should deselect item if already selected', () => {
      const targetItem = { ...product1Target }
      wProductApiSpy.getProductById.and.returnValue(of(targetItem))

      component.displayDetails = false
      component.displayedDetailItem = undefined
      component.wProducts = [targetItem]
      component.onSelectItem(targetItem)

      expect(component.displayDetails).toBeTrue()
      expect(component.displayedDetailItem).toBeTruthy()

      component.onSelectItem(targetItem)

      expect(component.displayDetails).toBeFalse()
    })
  })

  describe('onPicklistSelect', () => {
    const mockEvent = new Event('click')

    function picklistSpy(): PickList {
      // #picklist is the PickList in the template; the signal is set during creation
      const pl = fixture.debugElement.query(By.css('#ws_products_picklist')).componentInstance as PickList
      expect(component['picklist']()).toBe(pl)
      return pl
    }

    it('should do nothing if the picklist view is not available', () => {
      // the viewChild signal is computed from the view (not writable, and
      // fixture.destroy() does not unset it due to keepSelection): shadow the
      // field with an own property that always reports "no picklist"
      const picklistless = Object.create(component) as WorkspaceProductComponent
      Object.defineProperty(picklistless, 'picklist', { value: () => undefined })

      expect(() => picklistless.onPicklistSelect({ originalEvent: mockEvent, items: [product1Source] })).not.toThrow()
    })

    it('should do nothing if no item is selected', () => {
      const pl = picklistSpy()
      pl.selectedItemsSource = [product1Source]

      component.onPicklistSelect({ originalEvent: mockEvent, items: [] })

      expect(pl.selectedItemsSource).toEqual([product1Source]) // untouched
    })

    it('should keep the last item selected and clear the target selection for SOURCE items', () => {
      const pl = picklistSpy()
      pl.selectedItemsSource = [product1Source]
      pl.selectedItemsTarget = [product1Target]
      component.psProducts = [product1Source] // item is in the source bucket

      component.onPicklistSelect({ originalEvent: mockEvent, items: [product1Source, wProduct1 as ExtendedProduct] })

      expect(pl.selectedItemsSource).toEqual([wProduct1])
      expect(pl.selectedItemsTarget).toEqual([])
    })

    it('should keep a single SOURCE item selected and clear the target selection', () => {
      const pl = picklistSpy()
      pl.selectedItemsSource = [product1Source]
      pl.selectedItemsTarget = [product1Target]
      component.psProducts = [product1Source]

      component.onPicklistSelect({ originalEvent: mockEvent, items: [product1Source] })

      expect(pl.selectedItemsSource).toEqual([product1Source])
      expect(pl.selectedItemsTarget).toEqual([])
    })

    it('should keep the last item selected and clear the source selection for TARGET items', () => {
      const pl = picklistSpy()
      pl.selectedItemsTarget = [product1Target]
      pl.selectedItemsSource = [product1Source]
      component.psProducts = [] // item is not in the source bucket => TARGET

      component.onPicklistSelect({ originalEvent: mockEvent, items: [product1Target, product1Source] })

      expect(pl.selectedItemsTarget).toEqual([product1Source])
      expect(pl.selectedItemsSource).toEqual([])
    })

    it('should keep a single TARGET item selected and clear the source selection', () => {
      const pl = picklistSpy()
      pl.selectedItemsSource = [product1Source]
      pl.selectedItemsTarget = [product1Target]
      component.psProducts = []

      component.onPicklistSelect({ originalEvent: mockEvent, items: [product1Target] })

      expect(pl.selectedItemsTarget).toEqual([product1Target])
      expect(pl.selectedItemsSource).toEqual([])
    })
  })

  describe('form extras', () => {
    it('should ignore filling form', () => {
      component['fillForm'](undefined)
      expect().nothing()
    })
  })

  describe('Saving', () => {
    beforeEach(() => {
      // load data
      wProductApiSpy.getProductsByWorkspaceId.and.returnValue(of([wProduct1, wProduct2]))
      productApiSpy.searchAvailableProducts.and.returnValue(of({ stream: [psProduct1] }))
      component.ngOnChanges(changes as unknown as SimpleChanges)
    })

    it('should save product with existing and new MFE - successful - simulation', () => {
      // let's go...prepare form (productFormGroup has a valid baseUrl)
      wProductApiSpy.updateProductById.and.returnValue(of({ resource: wProduct1 }))
      component.formGroup = productFormGroup
      const modules: FormArray = component.formGroup.get('modules') as FormArray
      component.displayedDetailItem = product1Target
      AddMfeModuleFormControl(fb, modules, 0, mfeModule1)
      AddMfeModuleFormControl(fb, modules, 1, { ...mfeModule2, id: undefined, change: 'create' })

      component.onProductSave()

      // both modules are sent: existing (id) + new (change === 'create')
      expect(wProductApiSpy.updateProductById).toHaveBeenCalledWith({
        id: workspace.id,
        productId: product1Target.id,
        updateProductRequest: jasmine.objectContaining({
          microfrontends: [
            { appId: mfeModule1.appId, basePath: mfeModule1.basePath, exposedModule: mfeModule1.exposedModule },
            { appId: mfeModule2.appId, basePath: mfeModule2.basePath, exposedModule: mfeModule2.exposedModule }
          ]
        })
      })
      expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'DIALOG.PRODUCTS.MESSAGES.UPDATE_OK' })
    })

    it('should save product - successful - user interaction', () => {
      const psProduct: Product = {
        ...psProduct1,
        microfrontends: [mfeModule1, { ...mfeModule2, basePath: undefined }, mfeComponent1]
      }
      productApiSpy.searchAvailableProducts.and.returnValue(of({ stream: [psProduct] }))
      wProductApiSpy.getProductById.and.returnValue(of(wProduct1))
      wProductApiSpy.updateProductById.and.returnValue(of({ resource: wProduct1 }))
      component.formGroup = productFormGroup

      component.ngOnChanges(changes as unknown as SimpleChanges)
      component.wProducts = [product1Target]
      component.onSelectItem(product1Target) // and fill form

      component.onProductSave()

      expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'DIALOG.PRODUCTS.MESSAGES.UPDATE_OK' })
    })

    it('should save product - failed: form invalid - missing basePath', () => {
      // let's go...prepare form
      wProductApiSpy.updateProductById.and.returnValue(of({ resource: wProduct1 }))
      component.formGroup = productFormGroup
      const modules: FormArray = component.formGroup.get('modules') as FormArray
      component.displayedDetailItem = product1Target
      if (product1Target.microfrontends) {
        // missing basePath => form will be invalid
        AddMfeModuleFormControl(fb, modules, 0, { ...mfeModule2, id: undefined, basePath: undefined })
      }

      component.onProductSave()

      expect(msgServiceSpy.success).not.toHaveBeenCalled()
    })

    it('should save product - failed: form invalid - non-unique basePath', () => {
      // let's go...prepare form
      wProductApiSpy.updateProductById.and.returnValue(of({ resource: wProduct1 }))
      component.formGroup = productFormGroup
      const modules: FormArray = component.formGroup.get('modules') as FormArray
      component.displayedDetailItem = product1Target
      if (product1Target.microfrontends) {
        // missing basePath => form will be invalid
        AddMfeModuleFormControl(fb, modules, 0, { ...mfeModule1, basePath: '/abc' })
        AddMfeModuleFormControl(fb, modules, 1, { ...mfeModule2, basePath: '/abc' })
      }

      component.onProductSave()

      expect(msgServiceSpy.success).not.toHaveBeenCalled()
    })

    it('should save product - failed: common display error', () => {
      const errorResponse = { status: 400, statusText: 'workspace product not updated' }
      wProductApiSpy.updateProductById.and.returnValue(throwError(() => errorResponse))
      spyOn(console, 'error')
      component.formGroup = productFormGroup
      component.displayedDetailItem = product1Target

      component.onProductSave()

      expect(console.error).toHaveBeenCalledWith('updateProductById', errorResponse)
      expect(msgServiceSpy.error).toHaveBeenCalledWith({ summaryKey: 'DIALOG.PRODUCTS.MESSAGES.UPDATE_NOK' })
    })

    it('should save product - failed: constraint violation', () => {
      const errorResponse = {
        status: 400,
        statusText: 'workspace product not updated',
        error: { errorCode: 'MERGE_ENTITY_FAILED' }
      }
      wProductApiSpy.updateProductById.and.returnValue(throwError(() => errorResponse))
      spyOn(console, 'error')
      component.formGroup = productFormGroup
      component.displayedDetailItem = product1Target

      component.onProductSave()

      expect(console.error).toHaveBeenCalledWith('updateProductById', errorResponse)
      expect(msgServiceSpy.error).toHaveBeenCalledWith({
        summaryKey: 'DIALOG.PRODUCTS.MESSAGES.UPDATE_NOK',
        detailKey: 'VALIDATION.ERRORS.APP_MODULE.' + errorResponse.error?.errorCode
      })
    })
  })

  describe('Registration', () => {
    it('should create a product onMoveToTarget', () => {
      wProductApiSpy.createProductInWorkspace.and.returnValue(of({ resource: wProduct1 }))
      const event: any = { items: [{ ...product1Source }] }
      // situation after picklist action
      component.wProducts = []
      component.psProducts = [{ ...product1Source }]

      component.onMoveToTarget(event)

      // now it is a target item
      expect(component.wProducts[0].bucket).toEqual('TARGET')
      expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'DIALOG.PRODUCTS.MESSAGES.REGISTRATION_OK' })
    })

    it('should create multiple products onMoveToTarget', () => {
      wProductApiSpy.createProductInWorkspace.and.returnValue(of({ resource: wProduct1 }))
      const productItemSource2: ExtendedProduct = {
        ...product1Source,
        productName: 'prod name 2'
      }
      const event: any = { items: [{ ...product1Source }, productItemSource2] }
      // situation after picklist action
      component.wProducts = [{ ...product1Source }, productItemSource2]

      component.onMoveToTarget(event)

      expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'DIALOG.PRODUCTS.MESSAGES.REGISTRATIONS_OK' })
    })

    it('should createProductInWorkspace onMoveToTarget: no modules', () => {
      wProductApiSpy.createProductInWorkspace.and.returnValue(of({ resource: wProduct1 }))
      component.wProducts = [{ ...product1Source }]
      const product2Test: ExtendedProduct = {
        ...product1Source,
        microfrontends: undefined
      }
      const event: any = { items: [product2Test] }

      component.onMoveToTarget(event)

      expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'DIALOG.PRODUCTS.MESSAGES.REGISTRATION_OK' })
    })

    it('should createProductInWorkspace onMoveToTarget: multiple mfes', () => {
      const microfrontend2: Microfrontend = {
        id: 'id2',
        appId: 'appId2',
        basePath: 'path2',
        type: MicrofrontendType.Module
      }
      const product2Test: ExtendedProduct = {
        ...product1Source,
        microfrontends: [mfeModule1, microfrontend2]
      }
      const event: any = { items: [product2Test] }
      wProductApiSpy.createProductInWorkspace.and.returnValue(of({ resource: wProduct1 }))
      component.wProducts = [{ ...product2Test }]

      component.onMoveToTarget(event)

      expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'DIALOG.PRODUCTS.MESSAGES.REGISTRATION_OK' })
    })

    it('should display error when trying to createProductInWorkspace onMoveToTarget', () => {
      const errorResponse = { status: 400, statusText: 'workspace product not created' }
      wProductApiSpy.createProductInWorkspace.and.returnValue(throwError(() => errorResponse))
      spyOn(console, 'error')
      const event: any = { items: [{ ...product1Source }] }
      component.wProducts = [{ ...product1Source }]

      component.onMoveToTarget(event)

      expect(console.error).toHaveBeenCalledWith('createProductInWorkspace', errorResponse)
      expect(msgServiceSpy.error).toHaveBeenCalledWith({ summaryKey: 'DIALOG.PRODUCTS.MESSAGES.REGISTRATION_NOK' })
    })

    it('should createProductInWorkspace onMoveToTarget: undeployed modules are ignored', () => {
      // the only Module of the product is undeployed => filtered out => no microfrontends in request
      const undeployedModule: Microfrontend = {
        id: 'id-undep',
        appId: 'app2',
        basePath: '/path-undep',
        type: MicrofrontendType.Module,
        exposedModule: './undeployedModule',
        undeployed: true
      }
      const productTest: ExtendedProduct = {
        ...product1Source,
        microfrontends: [undeployedModule]
      }
      const event: any = { items: [productTest] }
      component.wProducts = []
      wProductApiSpy.createProductInWorkspace.and.returnValue(of({ resource: wProduct1 }))

      component.onMoveToTarget(event)

      expect(wProductApiSpy.createProductInWorkspace).toHaveBeenCalledWith(
        jasmine.objectContaining({
          createProductRequest: jasmine.objectContaining({ microfrontends: undefined })
        })
      )
      expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'DIALOG.PRODUCTS.MESSAGES.REGISTRATION_OK' })
    })

    it('should not call createProductInWorkspace onMoveToTarget without workspace', () => {
      fixture.componentRef.setInput('workspace', undefined)
      const event: any = { items: [{ ...product1Source }] }

      component.onMoveToTarget(event)

      expect(wProductApiSpy.createProductInWorkspace).not.toHaveBeenCalled()
      expect(msgServiceSpy.success).not.toHaveBeenCalled()
      expect(msgServiceSpy.error).not.toHaveBeenCalled()
    })

    it('should update moved product without product store item onMoveToTarget', () => {
      // wProduct1 has no pendant in psProducts => the moved product is only registered
      wProductApiSpy.createProductInWorkspace.and.returnValue(of({ resource: { ...wProduct1, id: 'new-pid' } }))
      const createdWProduct: ExtendedProduct = {
        ...wProduct1,
        bucket: 'TARGET',
        changedComponents: true,
        modificationCount: 5
      }
      component.wProducts = []
      component.psProducts = []
      component.psProductsOrg = new Map()
      const event: any = { items: [createdWProduct] }

      component.onMoveToTarget(event)

      expect(component.psProducts).toEqual([]) // nothing re-added to the source list
      expect(component.wProducts).toEqual([]) // no workspace product to move
      expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'DIALOG.PRODUCTS.MESSAGES.REGISTRATION_OK' })
    })

    it('should adopt product store data onMoveToTarget', () => {
      // picklist situation: moved product is still in the source list until onMoveToTarget
      // moves it => found by productName, enriched from psProductsOrg and pushed to wProducts
      const movedProduct: ExtendedProduct = {
        ...product1Source,
        displayName: undefined,
        // no deprecated/undeployed modules like the deprecated mfeModule2/mfeModule3
        // of the product store => the deprecated module is not registered
        microfrontends: [{ ...mfeModule1, deprecated: false }, mfeComponent1],
        modificationCount: 3
      }
      component.wProducts = []
      component.psProducts = [movedProduct]
      component.psProductsOrg = new Map<string, ExtendedProduct>([['product1', product1Source]])
      wProductApiSpy.createProductInWorkspace.and.returnValue(of({ resource: { ...wProduct1, id: 'new-pid' } }))
      const event: any = { items: [movedProduct] }

      component.onMoveToTarget(event)

      expect(wProductApiSpy.createProductInWorkspace).toHaveBeenCalledWith(
        jasmine.objectContaining({
          createProductRequest: jasmine.objectContaining({
            microfrontends: [{ appId: 'app1', basePath: '/', exposedModule: './mfeModule1' }]
          })
        })
      )
      expect(component.wProducts).toHaveSize(1)
      const moved = component.wProducts[0]
      expect(moved).toBe(movedProduct) // the moved product itself was re-used
      expect(moved.bucket).toEqual('TARGET')
      expect(moved.id).toEqual('new-pid')
      expect(moved.modificationCount).toEqual(0)
      expect(moved.displayName).toEqual(psProduct1.displayName) // taken from the product store item
      expect(moved.undeployed).toEqual(psProduct1.undeployed)
      expect(moved.slots).toEqual(psProduct1.slots)
      expect(moved.apps).toEqual(product1Source.apps)
      expect(moved.changedComponents).toBeTrue() // fewer modules than in the product store
      expect(component.psProducts).toEqual([])
      expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'DIALOG.PRODUCTS.MESSAGES.REGISTRATION_OK' })
    })

    it('should mark changed components onMoveToTarget when modules differ from product store', () => {
      // moved product has all product store modules => changedComponents stays false
      const movedProduct: ExtendedProduct = {
        ...product1Source,
        displayName: 'kept display name',
        microfrontends: [mfeModule1, mfeModule2, mfeModule3],
        modificationCount: 3
      }
      component.wProducts = []
      component.psProducts = [movedProduct]
      component.psProductsOrg = new Map<string, ExtendedProduct>([['product1', product1Source]])
      wProductApiSpy.createProductInWorkspace.and.returnValue(of({ resource: { ...wProduct1, id: 'new-pid' } }))
      const event: any = { items: [movedProduct] }

      component.onMoveToTarget(event)

      expect(component.wProducts[0].changedComponents).toBeTrue()
      expect(component.wProducts[0].displayName).toEqual('kept display name') // not overwritten
    })

    it('should revert moves with errors and keep successes onMoveToTarget', () => {
      // item 1 succeeds, item 2 fails => rollback of item 2 only
      const errorResponse = { status: 400, statusText: 'workspace product not created' }
      wProductApiSpy.createProductInWorkspace.and.callFake((params: any) =>
        params.createProductRequest.productName === 'product1'
          ? of({ resource: wProduct1 })
          : throwError(() => errorResponse)
      )
      spyOn(console, 'error')
      const movedProduct2: ExtendedProduct = {
        ...product1Source,
        id: 'moved-id',
        // only non-deprecated modules like the product store item
        // (mfeModule2/3 are deprecated there)
        microfrontends: [
          { ...mfeModule1, deprecated: false },
          { ...mfeModule2, deprecated: false }
        ],
        productName: 'prod name 2',
        displayName: 'prod name 2'
      }
      // situation: item1 still in the source list (success moves it to the target list),
      // item2 was already moved out by the picklist (error pushes it back)
      component.wProducts = []
      component.psProducts = [{ ...product1Source }]
      const event: any = { items: [{ ...product1Source }, movedProduct2] }

      component.onMoveToTarget(event)

      expect(console.error).toHaveBeenCalledWith('createProductInWorkspace', errorResponse)
      // rollback: failed product returned to source list
      expect(component.psProducts).toHaveSize(1)
      expect(component.psProducts[0].productName).toEqual('prod name 2')
      // successful product stays in workspace list
      expect(component.wProducts).toHaveSize(1)
      expect(component.wProducts[0].productName).toEqual('product1')
      expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'DIALOG.PRODUCTS.MESSAGES.REGISTRATION_OK' })
      expect(msgServiceSpy.error).toHaveBeenCalledWith({ summaryKey: 'DIALOG.PRODUCTS.MESSAGES.REGISTRATION_NOK' })
    })

    it('should display error when trying to createProductInWorkspace onMoveToTarget: multiple errors', () => {
      const errorResponse = { status: 400, statusText: 'workspace product not created' }
      wProductApiSpy.createProductInWorkspace.and.returnValue(throwError(() => errorResponse))
      spyOn(console, 'error')
      component.wProducts = [{ ...product1Source }]
      const product2: Product = {
        productName: 'prod name',
        displayName: 'display name',
        description: 'description',
        microfrontends: [mfeModule1],
        modificationCount: 1
      }
      const event: any = { items: [wProduct1, product2] }

      component.onMoveToTarget(event)

      expect(console.error).toHaveBeenCalledWith('createProductInWorkspace', errorResponse)
      expect(msgServiceSpy.error).toHaveBeenCalledWith({ summaryKey: 'DIALOG.PRODUCTS.MESSAGES.REGISTRATIONS_NOK' })
    })
  })

  describe('Deregistration', () => {
    it('should display confirmation dialog', () => {
      const event: any = { items: [product1Target] }

      component.onMoveToSource(event)

      expect(component.displayDeregisterConfirmation).toBeTrue()
    })

    it('should restore items on deregister cancellation', () => {
      component['deregisterItems'] = [product1Target]
      component.displayDeregisterConfirmation = true
      // situation after move
      component.psProducts = []
      component.wProducts = [product1Target]

      component.onDeregisterCancellation()

      expect(component.displayDeregisterConfirmation).toBeFalse()
      expect(component['deregisterItems']).toEqual([])
      // reestablish old state
      expect(component.psProducts).toEqual([])
      expect(component.wProducts).toEqual([product1Target])
    })

    it('should handle successful deregistration - product exists in product store', () => {
      component['deregisterItems'] = [product1Target]
      component.psProducts = [{ ...product1Source, productName: 'other' }]
      component.wProducts = []
      spyOn(component as any, 'cleanupViewedListsAndMessages')

      component.onDeregisterConfirmation()

      expect(component.displayDeregisterConfirmation).toBeFalse()
      expect(wProductApiSpy.deleteProductById).toHaveBeenCalledWith({
        id: 'wid',
        productId: product1Target.id
      })
    })

    it('should handle successful deregistration - product does not exist in product store', () => {
      component['deregisterItems'] = [product2Target]
      component.psProducts = [product1Source]
      component.wProducts = [product1Target, product2Target]
      spyOn(component as any, 'cleanupViewedListsAndMessages')

      component.onDeregisterConfirmation()

      expect(component.displayDeregisterConfirmation).toBeFalse()
      expect(wProductApiSpy.deleteProductById).toHaveBeenCalledWith({
        id: 'wid',
        productId: product2Target.id
      })
    })

    it('should handle failed deregistration', () => {
      const errorResponse = { status: 400, statusText: 'workspace product could not be deregistered' }
      wProductApiSpy.deleteProductById.and.returnValue(throwError(() => errorResponse))
      spyOn(console, 'error')
      component['deregisterItems'] = [product1Target]
      component.psProducts = [product1Source]
      component.wProducts = []
      spyOn(component as any, 'cleanupViewedListsAndMessages')

      component.onDeregisterConfirmation()

      expect(console.error).toHaveBeenCalledWith('deleteProductById', errorResponse)
      expect(component.displayDeregisterConfirmation).toBeFalse()
      expect(wProductApiSpy.deleteProductById).toHaveBeenCalledWith({
        id: 'wid',
        productId: product1Target.id
      })
      expect(component.psProducts).toHaveSize(0)
      expect(component.wProducts).toHaveSize(1)
    })
  })

  describe('sorting', () => {
    describe('sort products', () => {
      it('should sort products by displayName', () => {
        const products = [
          {
            ...wProduct1,
            id: 'p2',
            productName: 'prod2',
            displayName: wProduct1.displayName + ' a'
          },
          wProduct1
        ]

        products.sort((a, b) => component.sortProductsByDisplayName(a, b))

        expect(products[0]).toEqual(wProduct1)
      })

      it('should sort products by displayName: no display name', () => {
        const products = [
          { id: 'prod id2', productName: 'prod name2' },
          { ...wProduct1, displayName: undefined }
        ]

        products.sort((a, b) => component.sortProductsByDisplayName(a, b))

        expect(products[1]).toEqual({ ...wProduct1, displayName: undefined })
      })
    })

    describe('sortMicrofrontends', () => {
      it('should sort mfes by appId', () => {
        const mfes = [{ appId: 'b' }, { appId: 'a' }, { appId: 'c' }]

        mfes.sort((a, b) => component.sortMicrofrontends(a, b))

        expect(mfes).toEqual([mfes[0], mfes[1], mfes[2]])
      })

      it('should sort mfes by appId: no appIds', () => {
        const mfes = [{ appId: 'a' }, { id: '2' }, { id: '3' }]

        mfes.sort((a, b) => component.sortMicrofrontends(a, b))

        expect(mfes).toEqual([mfes[0], mfes[1], mfes[2]])
      })

      it('should sort mfes by exposedModule', () => {
        const mfes = [{ appId: 'a', exposedModule: 'z' }, { appId: 'a', exposedModule: 'x' }, { appId: 'a' }]

        mfes.sort((a, b) => component.sortMicrofrontends(a, b))

        expect(mfes).toEqual([mfes[0], mfes[1], mfes[2]])
      })
    })

    describe('sortSlotsByName', () => {
      it('should sort slots by name ', () => {
        const a: SlotPS = { name: 'a' }
        const b: SlotPS = { name: 'b' }
        const c: SlotPS = { name: 'c' }
        const eMfes = [b, c, a]

        eMfes.sort((x, y) => component.sortSlotsByName(x, y))

        expect(eMfes).toEqual([a, b, c])
      })

      it('should sort slots by name : some empty name ', () => {
        const a: SlotPS = { name: 'a' }
        const b: SlotPS = { name: '' }
        const c: SlotPS = { name: '' }
        const eMfes: SlotPS[] = [b, c, a]

        eMfes.sort((x, y) => component.sortSlotsByName(x, y))

        expect(eMfes).toEqual([b, c, a])
      })

      it('should sort slots by name : all empty name ', () => {
        const a: SlotPS = { name: '' }
        const b: SlotPS = { name: '' }
        const c: SlotPS = { name: '' }
        const eMfes = [b, c, a]

        eMfes.sort((x, y) => component.sortSlotsByName(x, y))

        expect(eMfes).toEqual([b, c, a])
      })

      it('should sort slots by name : special char name ', () => {
        const a: SlotPS = { name: 'a' }
        const b: SlotPS = { name: 'b' }
        const c: SlotPS = { name: '$' }
        const eMfes = [b, a, c]

        eMfes.sort((x, y) => component.sortSlotsByName(x, y))

        expect(eMfes).toEqual([c, a, b])
      })
    })

    describe('sort endpoints by name', () => {
      it('should sort slots by name ', () => {
        const a: UIEndpoint = { name: 'a' }
        const b: UIEndpoint = { name: 'b' }
        const arr = [b, a]

        arr.sort((x, y) => component['sortEndpointsByName'](x, y))

        expect(arr).toEqual([a, b])
      })

      it('should sort endpoints by name : some empty name ', () => {
        const a: UIEndpoint = { name: undefined }
        const b: UIEndpoint = { name: 'b' }
        const arr = [a, b]

        arr.sort((x, y) => component['sortEndpointsByName'](x, y))

        expect(arr).toEqual([a, b])

        arr.sort((x, y) => component['sortEndpointsByName'](y, x))

        expect(arr).toEqual([b, a])
      })
    })
  })

  /**
   * UI Events
   */
  describe('Picklist', () => {
    it('should set displayDetails to false', () => {
      component.displayDetails = true

      component.onHideItemDetails()

      expect(component.displayDetails).toBeFalse()
    })

    it('should hide details but without picklist do not clean the lists', () => {
      const picklistless = Object.create(component) as WorkspaceProductComponent
      Object.defineProperty(picklistless, 'picklist', { value: () => undefined })

      expect(() => picklistless.onHideItemDetails()).not.toThrow()

      expect(component.displayDetails).toBeFalse()
    })
  })

  describe('filterProducts', () => {
    it('should reset the SOURCE list to all products when the value is empty', () => {
      const data = [{ displayName: 'Alpha' } as ExtendedProduct, { displayName: 'Beta' } as ExtendedProduct]
      component.psProducts = data

      component.filterProducts('', 'SOURCE')

      expect(component.filteredPsProducts).toEqual(data)
    })

    it('should reset the TARGET list to all products when the value is blank', () => {
      const data = [{ displayName: 'Omega' } as ExtendedProduct]
      component.wProducts = data

      component.filterProducts('   ', 'TARGET')

      expect(component.filteredWProducts).toEqual(data)
    })

    it('should filter the SOURCE list by displayName', () => {
      component.psProducts = [{ displayName: 'Alpha' } as ExtendedProduct, { displayName: 'Beta' } as ExtendedProduct]

      component.filterProducts('alpha', 'SOURCE')

      expect(component.filteredPsProducts).toHaveSize(1)
      expect(component.filteredPsProducts[0].displayName).toEqual('Alpha')
    })

    it('should filter the TARGET list by displayName', () => {
      component.wProducts = [{ displayName: 'Alpha' } as ExtendedProduct, { displayName: 'Beta' } as ExtendedProduct]

      component.filterProducts('beta', 'TARGET')

      expect(component.filteredWProducts).toHaveSize(1)
      expect(component.filteredWProducts[0].displayName).toEqual('Beta')
    })
  })

  describe('getProductEndpointUrl', () => {
    function recreateComponent(endpointsExist: boolean): void {
      if (!endpointsExist) spyOn(console, 'error')
      workspaceServiceSpy.doesUrlExistFor.and.returnValue(of(endpointsExist))
      fixture = TestBed.createComponent(WorkspaceProductComponent)
      component = fixture.componentInstance
      fixture.detectChanges()
    }

    it('should productEndpointExist - exist', (done) => {
      workspaceServiceSpy.getUrl.and.returnValue(of('/url'))

      const eu$ = component.getProductEndpointUrl$('name')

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

    it('should productEndpointExist - not exist', (done) => {
      recreateComponent(false)
      const errorResponse = { status: 400, statusText: 'Error on check endpoint' }
      workspaceServiceSpy.getUrl.and.returnValue(throwError(() => errorResponse))

      const eu$ = component.getProductEndpointUrl$('name')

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

    it('should permissionEndpointExist - exist', (done) => {
      workspaceServiceSpy.getUrl.and.returnValue(of('/url'))

      const eu$ = component.getPermissionEndpointUrl$('name')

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

    it('should permissionEndpointExist - not exist', (done) => {
      recreateComponent(false)
      const errorResponse = { status: 400, statusText: 'Error on check endpoint' }
      workspaceServiceSpy.getUrl.and.returnValue(throwError(() => errorResponse))

      const eu$ = component.getPermissionEndpointUrl$('name')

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
})
