import {
  ChangeDetectorRef,
  Component,
  inject,
  EventEmitter,
  Output,
  OnDestroy,
  OnChanges,
  SimpleChanges,
  ChangeDetectionStrategy,
  OnInit,
  viewChild,
  signal,
  computed,
  input
} from '@angular/core'
import { AsyncPipe, KeyValuePipe } from '@angular/common'
import {
  AbstractControl,
  FormArray,
  FormBuilder,
  FormControl,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators
} from '@angular/forms'
import { RouterModule } from '@angular/router'
import { toSignal } from '@angular/core/rxjs-interop'
import {
  catchError,
  combineLatest,
  finalize,
  firstValueFrom,
  map,
  Observable,
  of,
  Subject,
  switchMap,
  takeUntil
} from 'rxjs'
import { TranslateModule, TranslateService } from '@ngx-translate/core'

import { ButtonModule } from 'primeng/button'
import { CardModule } from 'primeng/card'
import { FloatLabelModule } from 'primeng/floatlabel'
import { InputGroupAddonModule } from 'primeng/inputgroupaddon'
import { InputGroupModule } from 'primeng/inputgroup'
import { InputTextModule } from 'primeng/inputtext'
import { MessageModule } from 'primeng/message'
import { PickList, PickListMoveToSourceEvent, PickListMoveToTargetEvent } from 'primeng/picklist'
import { SelectButtonModule } from 'primeng/selectbutton'
import { TooltipModule } from 'primeng/tooltip'

import { AngularAcceleratorModule } from '@onecx/angular-accelerator'
import { MfeInfo } from '@onecx/integration-interface'
import {
  AppStateService,
  PortalMessageService,
  UserService,
  WorkspaceService
} from '@onecx/angular-integration-interface'

import {
  ImagesInternalAPIService,
  Microfrontend,
  MicrofrontendType,
  GetProductByIdRequestParams,
  CreateProductRequest,
  UpdateProductRequest,
  Product,
  ProductAPIService,
  RefType,
  Slot,
  SlotComponent,
  SlotPS,
  SlotAPIService,
  Workspace,
  WorkspaceProductAPIService,
  UIEndpoint
} from 'src/app/shared/generated'
import { Utils } from 'src/app/shared/utils'
import { ImageComponent } from 'src/app/shared/components/image/image.component'
import { ProductDeregistrationComponent } from './workspace-product-deregistration/product-deregistration.component'

type ChangeStatus = {
  index?: number
  new?: boolean
  change?: boolean
  exists?: boolean
  deprecated?: boolean
  undeployed?: boolean
}
export type ExtendedMicrofrontend = Microfrontend &
  Omit<ChangeStatus, 'change'> & {
    change?: 'create' | 'delete'
  }
export type ExtendedSlot = SlotPS & ChangeStatus & { components?: SlotComponent[] }
export type ExtendedApp = {
  appId: string
  appName: string
  modules?: ExtendedMicrofrontend[]
  components?: ExtendedMicrofrontend[] // type is only needed to use the same sort method
}
export type WorkspaceData = { slots: Slot[]; products: ExtendedProduct[] }

// combine Workspace Product with properties from product store (ProductStoreItem)
// => bucket is used to recognize the origin within HTML
export type ExtendedProduct = Product &
  ChangeStatus & {
    bucket: 'SOURCE' | 'TARGET' // target: workspace product = registered
    changedComponents: boolean // true if there is a MFE with deprecated or undeployed
    apps?: Map<string, ExtendedApp> // key: appId
    slots?: Array<ExtendedSlot> // from ProductStoreItem
  }

export function ValidateModuleBasePath(fa: FormArray): ValidatorFn {
  return (): ValidationErrors | null => {
    const paths: string[] = []
    for (const m of fa.controls) {
      const bp = m.get('basePath')?.value
      if (!bp) return { basePathRequired: true }
      if (paths.includes(bp)) return { basePathsNotUnique: true }
      else paths.push(bp)
    }
    return null
  }
}
export function BuildModuleFormGroup(fb: FormBuilder, modules: FormArray) {
  return fb.group({
    index: new FormControl<number | null>(null),
    id: new FormControl<string | null>(null),
    appId: new FormControl<string | null>(null),
    basePath: new FormControl<string | null>(null, [
      Validators.required,
      Validators.maxLength(255),
      Validators.minLength(1),
      Validators.pattern('^/.*'),
      ValidateModuleBasePath(modules)
    ]),
    exposedModule: new FormControl<string | null>(null),
    deprecated: new FormControl<boolean | null>(null),
    undeployed: new FormControl<boolean | null>(null),
    new: new FormControl<boolean | null>(null),
    change: new FormControl<ExtendedMicrofrontend['change'] | null>(null),
    endpoints: new FormControl<UIEndpoint[] | null>(null)
  })
}
export function AddMfeModuleFormControl(
  fb: FormBuilder,
  modules: FormArray,
  idx: number,
  mfeControl: ExtendedMicrofrontend
) {
  if (mfeControl) {
    modules.push(BuildModuleFormGroup(fb, modules))
    // typed as a raw value (not ExtendedMicrofrontend) so patchValue checks every field
    // against the form group's control types; clone endpoints to avoid sharing the
    // reference with the mfe object (Angular 20 immutable form values)
    const rawValue = {
      index: idx,
      id: mfeControl?.id,
      appId: mfeControl?.appId,
      basePath: mfeControl?.basePath,
      exposedModule: mfeControl?.exposedModule,
      deprecated: mfeControl.deprecated,
      undeployed: mfeControl.undeployed,
      new: mfeControl?.id === undefined,
      change: mfeControl.change,
      endpoints: mfeControl?.endpoints ? [...mfeControl.endpoints] : undefined
    }
    modules.at(-1).patchValue(rawValue)
  }
}
export type ProductItemViewMode = 'title' | 'path'

@Component({
  selector: 'app-workspace-products',
  standalone: true,
  imports: [
    AsyncPipe,
    KeyValuePipe,
    AngularAcceleratorModule,
    ButtonModule,
    CardModule,
    FloatLabelModule,
    FormsModule,
    InputGroupAddonModule,
    InputGroupModule,
    InputTextModule,
    MessageModule,
    PickList,
    ReactiveFormsModule,
    RouterModule,
    SelectButtonModule,
    TooltipModule,
    TranslateModule,
    // components
    ImageComponent,
    ProductDeregistrationComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './products.component.html',
  styleUrls: ['./products.component.scss']
})
export class WorkspaceProductComponent implements OnInit, OnChanges, OnDestroy {
  private readonly workspaceService = inject(WorkspaceService)
  private readonly wProductApi = inject(WorkspaceProductAPIService)
  private readonly psProductApi = inject(ProductAPIService)
  private readonly imageApi = inject(ImagesInternalAPIService)
  private readonly slotApi = inject(SlotAPIService)
  private readonly user = inject(UserService)
  private readonly appState = inject(AppStateService)
  private readonly translate = inject(TranslateService)
  private readonly msgService = inject(PortalMessageService)
  private readonly fb = inject(FormBuilder)
  private readonly cdr = inject(ChangeDetectorRef)

  readonly workspace = input.required<Workspace | undefined>()
  @Output() changed = new EventEmitter()

  private readonly destroy$ = new Subject()
  // dialog
  public exceptionKey: string | undefined = undefined
  public psLoading = false
  public wpLoading = false
  public hasRegisterPermission = false
  public readonly permissionEndpointExist = toSignal(
    Utils.doesEndpointExist(this.workspaceService, 'onecx-permission', 'onecx-permission-ui', 'product'),
    { initialValue: false }
  )
  public readonly productEndpointExist = toSignal(
    Utils.doesEndpointExist(this.workspaceService, 'onecx-product-store', 'onecx-product-store-ui', 'product-detail'),
    { initialValue: false }
  )
  public displayDetails = false
  public displayedDetailItem: ExtendedProduct | undefined = undefined
  public formGroup: FormGroup
  public formChanged = false
  public sourceFilterValue = ''
  public targetFilterValue = ''
  public displayDeregisterConfirmation = false
  private deregisterItems: ExtendedProduct[] = []
  public RefType = RefType
  public imageBasePath = this.imageApi.configuration.basePath
  public readonly picklist = viewChild<PickList>('picklist')

  // data
  public wSlots$!: Observable<Slot[]>
  public wProducts$!: Observable<ExtendedProduct[]>
  public wProducts: ExtendedProduct[] = [] // registered products
  public psProducts: ExtendedProduct[] = [] // not registered product store products
  public filteredPsProducts = [...this.psProducts]
  public filteredWProducts = [...this.wProducts]
  public psProducts$!: Observable<ExtendedProduct[]>
  public psProductsOrg!: Map<string, ExtendedProduct> // all products in product store (not undeployed)
  public currentMfe!: MfeInfo

  public readonly psProductItemViewMode = signal<ProductItemViewMode>('title')
  public readonly psProductItemShowPath = computed(() => this.psProductItemViewMode() === 'path')
  public readonly wProductItemViewMode = signal<ProductItemViewMode>('title')
  public readonly wProductItemShowPath = computed(() => this.wProductItemViewMode() === 'path')

  public readonly productItemViewModes: { value: ProductItemViewMode; icon: string; tooltip: string }[] = [
    { value: 'title', icon: 'pi pi-bars', tooltip: 'Nur Titel' },
    { value: 'path', icon: 'pi pi-align-left', tooltip: 'Titel und Pfad' }
  ]
  constructor() {
    this.appState.currentMfe$.pipe(takeUntil(this.destroy$)).subscribe((mfe) => (this.currentMfe = mfe))
    this.formGroup = this.fb.group({
      displayName: new FormControl({ value: null, disabled: true }),
      baseUrl: new FormControl(null, [Validators.required, Validators.maxLength(200)]),
      modules: this.fb.array([])
    })
  }

  public async ngOnInit(): Promise<void> {
    try {
      this.hasRegisterPermission = await this.user.hasPermission('WORKSPACE_PRODUCTS#REGISTER')
      this.cdr.markForCheck()
    } catch (err) {
      console.error(err)
    }
  }

  public ngOnChanges(changes: SimpleChanges): void {
    if (this.workspace() && changes['workspace']) {
      this.loadData()
    }
  }
  public ngOnDestroy(): void {
    this.destroy$.next(undefined)
    this.destroy$.complete()
  }

  public loadData(): void {
    this.exceptionKey = undefined
    this.onHideItemDetails()
    this.searchWProducts()
    this.searchWSlots()
    firstValueFrom(
      combineLatest([this.wSlots$, this.wProducts$]).pipe(
        switchMap((data) => this.searchPsProducts({ slots: data[0], products: data[1] }))
      )
    )
  }

  /**************************************************
   * Searching
   *   * Product Store products inlc. ms, mfe (modules, components, endpoints), slots
   *   * Workspace products (registered)
   *   * Workspace slots
   */
  public onLoadPsProducts(): void {
    this.loadData()
  }
  public onLoadWProducts(): void {
    this.onHideItemDetails()
    this.wpLoading = true
    firstValueFrom(this.wProducts$)
  }
  private searchWProducts(): void {
    this.wpLoading = true
    const workspace = this.workspace()
    if (workspace?.id)
      this.wProducts$ = this.wProductApi
        .getProductsByWorkspaceId({ id: workspace?.id })
        .pipe(
          map((products) => {
            this.wProducts = []
            for (const p of products)
              this.wProducts.push({ ...p, bucket: 'TARGET', exists: true, changedComponents: false } as ExtendedProduct)
            this.wProducts.sort(this.sortProductsByDisplayName)
            this.targetFilterValue = ''
            this.filteredWProducts = [...this.wProducts]
            this.wpLoading = false
            return this.wProducts
          }),
          catchError((err) => {
            this.exceptionKey = 'EXCEPTIONS.HTTP_STATUS_' + Utils.mapping_error_status(err.status) + '.PRODUCTS'
            console.error('getProductsByWorkspaceId', err)
            return of([] as ExtendedProduct[])
          }),
          // OnPush: the view must be marked dirty explicitly, this runs outside any template event
          finalize(() => {
            this.wpLoading = false
            this.cdr.markForCheck()
          })
        )
        .pipe(takeUntil(this.destroy$))
  }
  private searchWSlots(): void {
    const workspace = this.workspace()
    if (workspace?.id)
      this.wSlots$ = this.slotApi.getSlotsForWorkspace({ id: workspace?.id }).pipe(
        map((response) => response.slots ?? []),
        catchError((err) => {
          this.exceptionKey = 'EXCEPTIONS.HTTP_STATUS_' + Utils.mapping_error_status(err.status) + '.PRODUCTS'
          console.error('getSlotsForWorkspace', err)
          return of([] as Slot[])
        })
      )
  }
  private searchPsProducts(workspaceData: WorkspaceData): any {
    this.psLoading = true
    return this.psProductApi
      .searchAvailableProducts({ productStoreSearchCriteria: { pageSize: 1000 } })
      .pipe(
        map((result) => {
          // filter: return psProducts which are not yet registered
          this.psProducts = []
          this.psProductsOrg = new Map()
          if (result.stream)
            for (const p of result.stream) {
              const psP = { ...p, bucket: 'SOURCE', exists: true, changedComponents: false } as ExtendedProduct
              this.prepareProductApps(psP, workspaceData.slots)
              this.psProductsOrg.set(psP.productName!, psP)
              const wP = workspaceData.products.find((wp) => wp.productName === psP.productName)
              if (wP) this.syncProductState(wP, psP)
              // add product to SOURCE picklist only if not yet registered
              else if (!psP.undeployed) this.psProducts.push(psP)
            }
          // mark workspace products which are not longer exist in product store
          for (const wP of workspaceData.products) wP.exists = this.psProductsOrg.get(wP.productName!) !== undefined
          this.psProducts.sort(this.sortProductsByDisplayName)
          this.sourceFilterValue = ''
          this.filteredPsProducts = [...this.psProducts]
          return this.psProducts
        }),
        catchError((err) => {
          this.exceptionKey = 'EXCEPTIONS.HTTP_STATUS_' + Utils.mapping_error_status(err.status) + '.PRODUCTS'
          console.error('searchAvailableProducts', err)
          return of([] as ExtendedProduct[])
        }),
        // OnPush: the view must be marked dirty explicitly, this runs outside any template event
        finalize(() => {
          this.psLoading = false
          this.cdr.markForCheck()
        })
      )
      .pipe(takeUntil(this.destroy$))
  }

  /**************************************************
   * Prepare apps (modules, components) to be displayed
   */
  private prepareProductApps(eP: ExtendedProduct, slots: Slot[]): void {
    if (eP.microfrontends) {
      eP.apps = new Map()
      for (const mfe of eP.microfrontends) {
        if (mfe.appId && !eP.apps?.has(mfe.appId))
          eP.apps?.set(mfe.appId, { appId: mfe.appId, appName: mfe.appName ?? mfe.appId })
        this.prepareProductAppPart(mfe, eP)
        // mark product if there are important changes on microfrontends
        eP.changedComponents = mfe.undeployed || mfe.deprecated || eP.changedComponents
      }
    }
    if (eP.slots)
      for (const slot of eP.slots) {
        eP.changedComponents = slot.undeployed || slot.deprecated || eP.changedComponents
        const wSlot = slots.find((sl) => sl.name === slot.name)
        if (wSlot) {
          slot.exists = true
          slot.components = wSlot.components
        }
      }
  }
  private prepareProductAppPart(mfe: Microfrontend, eP: ExtendedProduct): void {
    const app = eP.apps?.get(mfe.appId!)
    if (app) {
      if (mfe.type === MicrofrontendType.Module) {
        app.modules = app.modules ?? []
        app.modules.push(mfe)
      }
      app.modules?.sort(this.sortMicrofrontends)
      if (mfe.type === MicrofrontendType.Component) {
        app.components = app.components ?? []
        app.components.push(mfe)
      }
      app.components?.sort(this.sortMicrofrontends)
    }
  }

  /**************************************************
   * Sorting
   */
  public sortProductsByDisplayName(a: Product, b: Product): number {
    return (a.displayName ?? '').toUpperCase().localeCompare((b.displayName ?? '').toUpperCase())
  }
  public sortMicrofrontends(a: ExtendedMicrofrontend, b: ExtendedMicrofrontend): number {
    return (
      (a.appId?.toUpperCase() ?? '').localeCompare(b.appId?.toUpperCase() ?? '') ||
      (a.exposedModule?.toUpperCase() ?? '').localeCompare(b.exposedModule?.toUpperCase() ?? '')
    )
  }
  public sortSlotsByName(a: SlotPS, b: SlotPS): number {
    return (a.name ? a.name.toUpperCase() : '').localeCompare(b.name ? b.name.toUpperCase() : '')
  }

  /**************************************************
   * UI Events: Picklist
   */
  public filterProducts(val: string, bucket: 'SOURCE' | 'TARGET') {
    if (!val || val.trim() === '') {
      if (bucket === 'SOURCE') {
        this.sourceFilterValue = ''
        this.filteredPsProducts = [...this.psProducts]
      }
      if (bucket === 'TARGET') {
        this.targetFilterValue = ''
        this.filteredWProducts = [...this.wProducts]
      }
      return
    }
    const lowerSearch = val.toLowerCase()
    if (bucket === 'SOURCE') {
      this.sourceFilterValue = val
      this.filteredPsProducts = [
        ...this.psProducts.filter((item) => item.displayName?.toLowerCase().includes(lowerSearch))
      ]
    }
    if (bucket === 'TARGET') {
      this.targetFilterValue = val
      this.filteredWProducts = [
        ...this.wProducts.filter((item) => item.displayName?.toLowerCase().includes(lowerSearch))
      ]
    }
  }

  public onHideItemDetails() {
    this.displayDetails = false
    this.displayedDetailItem = undefined
    this.formChanged = false
    this.formGroup.reset()
    // clear the picklist internal selection lists
    const pl = this.picklist()
    if (!pl) return
    pl.selectedItemsTarget = []
    pl.selectedItemsSource = []
    this.cdr.markForCheck()
  }

  /**************************************************
   * UI Events: Detail
   */
  return(ev: Event) {
    ev.stopPropagation()
  }

  /**************************************************
   * DETAIL
   */
  private getWProduct(wProduct: ExtendedProduct): void {
    this.wProductApi
      .getProductById({ id: this.workspace()?.id, productId: wProduct.id } as GetProductByIdRequestParams)
      .subscribe({
        next: (data) => {
          const item = data as ExtendedProduct
          this.prepareWProduct(item)
          this.fillForm(item)
          // OnPush: this HTTP response arrives outside the click handler's change detection cycle
          this.cdr.markForCheck()
        },
        error: (err) => {
          this.onHideItemDetails()
          console.error('getProductById', err)
          this.msgService.error({ summaryKey: 'DIALOG.PRODUCTS.MESSAGES.LOAD_ERROR' })
          this.cdr.markForCheck()
        },
        complete() {}
      })
  }

  // Enrich workspace product with data from product store
  // (a) no structure change => update up-to-date info
  // (b) new/removed Apps/Modules in PS
  private prepareWProduct(item: ExtendedProduct) {
    item.bucket = 'TARGET'
    if (this.psProductsOrg.has(item.productName!)) {
      const pspOrg = this.psProductsOrg.get(item.productName!)
      if (pspOrg) {
        if (!item.displayName) item.displayName = pspOrg.displayName
        item.undeployed = pspOrg.undeployed
        item.changedComponents = pspOrg.changedComponents
        item.slots = pspOrg.slots // copy, slot management in separate TAB
        item.apps = pspOrg.apps // copy, to be analyzed and prepared for displaying
        this.syncProductState(item, pspOrg)
      }
    }
    if (!item.displayName) item.displayName = item.productName // product does no exist in product store
  }
  // take over the deprecated/undeployed states on MFE Modules and Slots
  private syncProductState(wP: ExtendedProduct, psP: ExtendedProduct): void {
    wP.changedComponents = psP.changedComponents
    wP.undeployed = psP.undeployed
    if (wP.microfrontends) {
      let pspModules = 0
      const wModules = wP.microfrontends.filter((mfe) => mfe.type === MicrofrontendType.Module).length
      for (const wMfe of wP.microfrontends.filter((mfe) => mfe.type === MicrofrontendType.Module)) {
        pspModules = pspModules + this.syncModuleState(wMfe, psP.microfrontends)
      }
      wP.changedComponents = wP.changedComponents || wModules !== pspModules
    }
  }
  private syncModuleState(wMfe: Microfrontend, psMfes: Microfrontend[] | undefined): number {
    let n = 0
    if (psMfes)
      for (const psMfe of psMfes.filter((mfe) => mfe.type === MicrofrontendType.Module)) {
        // reg. MFEs without exposed module
        if (!wMfe.exposedModule) wMfe.exposedModule = psMfe.exposedModule
        if (psMfe.appId === wMfe.appId && psMfe.exposedModule === wMfe.exposedModule) {
          n++
          wMfe.deprecated = psMfe.deprecated
          wMfe.undeployed = psMfe.undeployed
        }
      }
    return n
  }

  /**************************************************
   * DETAIL FORM
   *
   * Build a dynamic form array for all microfrontend modules for a TARGET product
   */
  private fillForm(item: ExtendedProduct | undefined): void {
    if (!item) return
    this.displayDetails = true
    this.formChanged = false
    this.formGroup = this.fb.group({
      displayName: new FormControl({ value: null, disabled: true }),
      baseUrl: new FormControl(null, [Validators.required, Validators.maxLength(200), Validators.pattern('^/.*')]),
      modules: this.fb.array([])
    })
    this.formGroup.disable()
    if (item.bucket === 'TARGET') {
      this.formGroup.enable()
      // for shell only: base url can be only a slash: '/'
      const allowedMinLength = item.productName === 'onecx-shell' ? 1 : 2
      this.formGroup.controls['baseUrl'].addValidators([Validators.minLength(allowedMinLength)])

      const modules = this.formGroup.get('modules') as FormArray
      if (item.microfrontends) if (item.microfrontends.length === 0) item.microfrontends = undefined
      if (item.apps) this.fillFormForModules(item.microfrontends, item.apps, modules)
    }
    this.formGroup.controls['displayName'].setValue(item.displayName)
    this.formGroup.controls['baseUrl'].setValue(item.baseUrl)
    item.slots?.sort(this.sortSlotsByName)
    this.displayedDetailItem = item
  }

  private fillFormForModules(
    mfes: Microfrontend[] | undefined,
    appModules: Map<string, ExtendedApp>,
    modules: FormArray
  ): void {
    let moduleIndex = 0
    // 1. Prepare so much forms as app modules exist in PS
    for (const [appId, app] of appModules)
      if (app.modules)
        for (const m of app.modules) {
          // mfe is undefined for "new" modules
          const mfe = mfes?.find((mf) => mf.appId === appId && mf.exposedModule === m.exposedModule)
          AddMfeModuleFormControl(this.fb, modules, moduleIndex, {
            id: mfe?.id,
            appId: m?.appId,
            basePath: mfe?.basePath ?? '/' + (app.modules.length === 1 ? '' : moduleIndex + 1),
            exposedModule: m?.exposedModule,
            deprecated: m.deprecated,
            undeployed: m.undeployed,
            new: mfe?.id === undefined,
            change: undefined, // user can set: 'create' for creation, 'delete' for deletion
            endpoints: [...(m?.endpoints ?? [])].sort(this.sortEndpointsByName)
          })
          moduleIndex++
        }
    // 2. Add form for non-existing (in PS) modules?
  }
  private sortEndpointsByName(a: UIEndpoint, b: UIEndpoint): number {
    return (a.name ? a.name.toUpperCase() : '').localeCompare(b.name ? b.name.toUpperCase() : '')
  }

  public getModuleControls(appId: string): AbstractControl<any, any, any>[] {
    const fa = this.formGroup.get('modules') as FormArray
    return fa.controls.filter((m) => m.value.appId === appId)
  }

  /****************************************************************************
   * UI Event: SAVE
   */
  public onProductSave(): void {
    const workspace = this.workspace()
    if (workspace?.id && this.formGroup.valid && this.displayedDetailItem?.id) {
      const changedProduct = { ...this.displayedDetailItem }
      changedProduct.displayName = this.formGroup.controls['displayName'].value
      changedProduct.baseUrl = this.formGroup.controls['baseUrl'].value
      // MFE modules to be saved:
      changedProduct.microfrontends = [] // clear
      const modules = this.formGroup.get('modules') as FormArray
      modules.controls.forEach((item) => {
        // ignore item if id is undefined and "new" = false and formChanged
        if ((item.value.id && !item.value.change) || (!item.value.id && item.value.change === 'create'))
          changedProduct?.microfrontends?.push(item.value)
      })
      this.wProductApi
        .updateProductById({
          id: workspace?.id,
          productId: this.displayedDetailItem.id,
          updateProductRequest: {
            modificationCount: changedProduct.modificationCount,
            baseUrl: changedProduct.baseUrl,
            displayName: changedProduct.displayName,
            microfrontends: changedProduct.microfrontends?.map((m) => ({
              appId: m.appId,
              basePath: m.basePath,
              exposedModule: m.exposedModule
            }))
          } as UpdateProductRequest
        })
        .subscribe({
          next: (data) => {
            const item = data.resource as ExtendedProduct
            this.prepareWProduct(item)
            this.fillForm(item)
            this.msgService.success({ summaryKey: 'DIALOG.PRODUCTS.MESSAGES.UPDATE_OK' })
            this.cdr.markForCheck()
          },
          error: (err) => {
            console.error('updateProductById', err)
            if (err.error?.errorCode) {
              if (err.error?.errorCode === 'MERGE_ENTITY_FAILED') modules.markAsDirty()
              this.msgService.error({
                summaryKey: 'DIALOG.PRODUCTS.MESSAGES.UPDATE_NOK',
                detailKey: 'VALIDATION.ERRORS.APP_MODULE.' + err.error?.errorCode
              })
            } else this.msgService.error({ summaryKey: 'DIALOG.PRODUCTS.MESSAGES.UPDATE_NOK' })
            this.cdr.markForCheck()
          },
          complete() {}
        })
    }
  }

  /**************************************************
   * Picklist Events and Fixes
   */
  // Manually managed item selection/deselection
  public onSelectItem(item: ExtendedProduct): void {
    const isSource = this.psProducts.includes(item)
    if (item.productName === this.displayedDetailItem?.productName) {
      this.onHideItemDetails()
    } else if (isSource) {
      this.deregisterItems = []
      this.fillForm(this.psProductsOrg.get(item.productName!))
    } else {
      this.deregisterItems = [item]
      this.getWProduct(item)
    }
  }

  /* Fix the original selection/deselection outcome in Picklist:
      a) on multi selection: keep only the last selected item in list
      b) clear pendant list
   */
  public onPicklistSelect(ev: { originalEvent: Event; items: ExtendedProduct[] }): void {
    const pl = this.picklist()
    if (!pl) return
    if (ev.items.length > 0) {
      const item = ev.items[0]
      const isSource = this.psProducts.includes(item)
      if (isSource) {
        if (ev.items.length > 1) pl.selectedItemsSource = [ev.items.at(-1)]
        pl.selectedItemsTarget = []
      } else {
        if (ev.items.length > 1) pl.selectedItemsTarget = [ev.items.at(-1)]
        pl.selectedItemsSource = []
      }
    }
  }

  /****************************************************************************
   * REGISTER
   *
   * This event fires after the items were moved from source to target => PrimeNG
   * Afterwards, Step through the list and on each error roll back the move.
   *
   * Migration Angular 18 => 19 : Events onSourceSelect, onTargetSelect missing
   */
  private prepareMfePaths(mfes: Microfrontend[]): Microfrontend[] | undefined {
    return mfes.length === 0
      ? undefined
      : mfes.map((m: Microfrontend, i: number) => ({
          appId: m.appId,
          basePath: '/' + (mfes.length > 1 ? i + 1 : ''), // create initial unique base paths
          exposedModule: m.exposedModule
        }))
  }

  public onMoveToTarget(ev: PickListMoveToTargetEvent): void {
    this.onHideItemDetails()
    const itemCount = ev.items.length
    let successCounter = 0
    let errorCounter = 0
    for (const p of ev.items as ExtendedProduct[]) {
      // register modules only (ignore undeployed modules)
      const mfes =
        p.microfrontends?.filter((m: Microfrontend) => m.type === MicrofrontendType.Module && !m.undeployed) ?? []
      const workspace = this.workspace()
      if (workspace) {
        this.wProductApi
          .createProductInWorkspace({
            id: workspace.id!,
            createProductRequest: {
              productName: p.productName,
              baseUrl: p.baseUrl,
              displayName: p.displayName,
              microfrontends: this.prepareMfePaths(mfes)
            } as CreateProductRequest
          })
          .subscribe({
            next: (data) => {
              successCounter++
              // identify and move product
              const wP = this.psProducts.find((psp) => psp.productName === p.productName)
              this.psProducts = this.psProducts.filter((psp) => psp.productName !== p.productName)
              if (wP) {
                wP.id = data.resource.id
                wP.modificationCount = 0
                this.prepareWProduct(wP)
                this.wProducts.push(wP)
              }
              this.changed.emit()
              if (itemCount === successCounter + errorCounter)
                // on last item
                this.cleanupViewedListsAndMessages('REGISTRATION', successCounter, errorCounter)
            },
            error: (err) => {
              console.error('createProductInWorkspace', err)
              errorCounter++
              // Revert change: remove item in target + add item in source list
              this.wProducts = [...this.wProducts.filter((wp) => wp.productName !== p.productName)]
              this.psProducts.push(p)
              if (itemCount === successCounter + errorCounter)
                // on last item
                this.cleanupViewedListsAndMessages('REGISTRATION', successCounter, errorCounter)
            }
          })
      }
    }
  }

  /****************************************************************************
   * DEREGISTER
   *
   * This event fires after the items were moved (visible) from target to source by PrimeNG
   * Afterwards, ask for confirmation:
   *   accepted:  delete product from workspace, on each error roll back the moved item
   *   cancelled: revert the move by restoring moved items
   */
  public onMoveToSource(ev: PickListMoveToSourceEvent): void {
    this.displayDeregisterConfirmation = true
  }
  public onDeregisterCancellation() {
    this.displayDeregisterConfirmation = false
    // restore: remove moved items from source list
    // but: PrimeNG had adjusted the filtered lists => restore the base lists:
    this.cleanupViewedListsAndMessages('', 0, 0)
  }

  public onDeregisterConfirmation(): void {
    this.displayDeregisterConfirmation = false
    this.onHideItemDetails()
    const itemCount = this.deregisterItems.length
    let successCounter = 0
    let errorCounter = 0
    const workspace = this.workspace()
    for (const p of this.deregisterItems)
      if (workspace?.id && p.id) {
        this.wProductApi.deleteProductById({ id: workspace.id, productId: p.id }).subscribe({
          next: () => {
            successCounter++
            // remove a non-existing product of adjust bucket
            if (p.exists) {
              p.bucket = 'SOURCE'
              p.changedComponents = false
              // sometimes the component has already the product - then do not add
              if (!this.psProducts.some((psp) => psp.productName === p.productName)) {
                this.psProducts.push(p)
              }
            } else {
              this.psProducts = this.psProducts.filter((psp) => psp.productName !== p.productName)
            }
            this.wProducts = this.wProducts.filter((psp) => psp.productName !== p.productName)
            if (itemCount === successCounter + errorCounter)
              // on last item
              this.cleanupViewedListsAndMessages('DEREGISTRATION', successCounter, errorCounter)
          },
          error: (err) => {
            errorCounter++
            // Revert change: remove item in source + add item in target list
            this.psProducts = this.psProducts.filter((psp) => psp.productName !== p.productName)
            this.wProducts.push(p)
            console.error('deleteProductById', err)
            if (itemCount === successCounter + errorCounter)
              // on last item
              this.cleanupViewedListsAndMessages('DEREGISTRATION', successCounter, errorCounter)
          }
        })
      }
  }

  private cleanupViewedListsAndMessages(type: string, success: number, error: number) {
    this.deregisterItems = []
    this.psProducts.sort(this.sortProductsByDisplayName)
    this.wProducts.sort(this.sortProductsByDisplayName)
    // update visible lists
    this.filterProducts(this.sourceFilterValue, 'SOURCE')
    this.filterProducts(this.targetFilterValue, 'TARGET')
    this.changed.emit() // inform slot TAB via detail component
    if (success > 0) {
      if (success === 1) this.msgService.success({ summaryKey: 'DIALOG.PRODUCTS.MESSAGES.' + type + '_OK' })
      else this.msgService.success({ summaryKey: 'DIALOG.PRODUCTS.MESSAGES.' + type + 'S_OK' })
    }
    if (error > 0)
      if (error === 1) this.msgService.error({ summaryKey: 'DIALOG.PRODUCTS.MESSAGES.' + type + '_NOK' })
      else this.msgService.error({ summaryKey: 'DIALOG.PRODUCTS.MESSAGES.' + type + 'S_NOK' })
    this.cdr.markForCheck()
  }

  /****************************************************************************
   * ENDPOINTS
   */
  private readonly productUrlCache = new Map<string, Observable<string | undefined>>()
  private readonly permissionUrlCache = new Map<string, Observable<string | undefined>>()
  public getProductEndpointUrl$(name?: string): Observable<string | undefined> {
    return Utils.cachedEndpointUrl$(this.productUrlCache, this.productEndpointExist(), name, (n) =>
      this.workspaceService.getUrl('onecx-product-store', 'onecx-product-store-ui', 'product-detail', {
        'product-name': n
      })
    )
  }
  public getPermissionEndpointUrl$(name?: string): Observable<string | undefined> {
    return Utils.cachedEndpointUrl$(this.permissionUrlCache, this.permissionEndpointExist(), name, (n) =>
      this.workspaceService.getUrl('onecx-permission', 'onecx-permission-ui', 'product', {
        'product-name': n
      })
    )
  }
}
