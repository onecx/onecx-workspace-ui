import {
  ChangeDetectionStrategy,
  Component,
  ChangeDetectorRef,
  DestroyRef,
  EventEmitter,
  OnInit,
  OnChanges,
  SimpleChanges,
  Signal,
  computed,
  inject,
  input,
  output,
  signal
} from '@angular/core'
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop'
import { AsyncPipe, Location } from '@angular/common'
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms'
import { TranslateModule } from '@ngx-translate/core'
import { RouterModule } from '@angular/router'
import { BehaviorSubject, map, Observable } from 'rxjs'

import { AngularAcceleratorModule } from '@onecx/angular-accelerator'
import { AngularRemoteComponentsModule, SlotService } from '@onecx/angular-remote-components'
import { ButtonModule } from 'primeng/button'
import { FloatLabelModule } from 'primeng/floatlabel'
import { InputGroupAddonModule } from 'primeng/inputgroupaddon'
import { InputGroupModule } from 'primeng/inputgroup'
import { InputTextModule } from 'primeng/inputtext'
import { SelectModule } from 'primeng/select'
import { TextareaModule } from 'primeng/textarea'
import { TooltipModule } from 'primeng/tooltip'

import { PortalMessageService, WorkspaceService } from '@onecx/angular-integration-interface'
import { getLocation } from '@onecx/accelerator'

import {
  ImagesInternalAPIService,
  MimeType,
  RefType,
  UploadImageRequestParams,
  Workspace,
  WorkspaceProductAPIService
} from 'src/app/shared/generated'
import { Utils } from 'src/app/shared/utils'
import { ImageComponent } from 'src/app/shared/components/image/image.component'
import { WorkspaceI18nComponent } from '../workspace-i18n/workspace-i18n.component'

export type ExtendedTheme = {
  name: string
  displayName: string
  logoUrl?: string
  bffImageUrl?: string
}

@Component({
  selector: 'app-workspace-props',
  standalone: true,
  imports: [
    AsyncPipe,
    AngularAcceleratorModule,
    AngularRemoteComponentsModule,
    ButtonModule,
    FloatLabelModule,
    InputGroupAddonModule,
    InputGroupModule,
    InputTextModule,
    ReactiveFormsModule,
    RouterModule,
    SelectModule,
    TextareaModule,
    TooltipModule,
    TranslateModule,
    // components
    ImageComponent,
    WorkspaceI18nComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './workspace-props.component.html',
  styleUrls: ['./workspace-props.component.scss']
})
export class WorkspacePropsComponent implements OnInit, OnChanges {
  private readonly destroyRef = inject(DestroyRef)
  private readonly slotService = inject(SlotService)
  private readonly workspaceService = inject(WorkspaceService)
  private readonly msgService = inject(PortalMessageService)
  private readonly imageApi = inject(ImagesInternalAPIService)
  private readonly wProductApi = inject(WorkspaceProductAPIService)
  private readonly cdr = inject(ChangeDetectorRef)

  readonly workspace = input<Workspace>()
  readonly editMode = input(true)
  readonly isLoading = input(false)
  readonly headerImageUrl = output<string | undefined>() // send logo url to detail header

  public displayI18nDialog = false
  public i18nPropertyName: string | undefined = undefined
  public i18nPropertyKey: string | undefined = undefined

  // make it available in HTML
  public Utils = Utils
  public getLocation = getLocation

  // image
  public RefType = RefType
  public bffUrl: Partial<Record<RefType, string | undefined>> = {}
  private readonly imageVersion: Partial<Record<RefType, number>> = {}
  public imageBasePath = this.imageApi.configuration.basePath
  public imageMaxSize = 1000000

  // data
  public propsForm: FormGroup
  public readonly productPaths = signal<string[]>([]) // to fill drop down with product paths
  public deploymentPath: string | undefined = undefined
  public readonly themeEndpointExist = toSignal(
    Utils.doesEndpointExist(this.workspaceService, 'onecx-theme', 'onecx-theme-ui', 'theme-detail'),
    { initialValue: false }
  )

  // slot configuration: get theme data
  public themeSlotName = 'onecx-theme-data'
  public isThemeComponentDefined$ = this.slotService.isSomeComponentDefinedForSlot(this.themeSlotName)
  public themesEmitter = new EventEmitter<ExtendedTheme[]>()
  public readonly themes = toSignal(this.themesEmitter, { initialValue: [] as ExtendedTheme[] }) // theme data
  // slot configuration: get theme logo
  public themeLogoLoadingEmitter = new EventEmitter<boolean>()
  public themeLogoLoadingResult$ = new BehaviorSubject<boolean | undefined>(undefined)
  public readonly themeName: Signal<string | undefined> // set in constructor: needs the form
  public readonly selectedTheme = computed(() => {
    const name = this.themeName()
    return this.themes().find((t) => t.name === name)
  })

  constructor() {
    this.propsForm = new FormGroup({
      displayName: new FormControl<string | null>(null, [
        Validators.required,
        Validators.minLength(2),
        Validators.maxLength(100)
      ]),
      theme: new FormControl(null),
      baseUrl: new FormControl<string | null>(null, [
        Validators.required,
        Validators.minLength(2),
        Validators.pattern('^/.*')
      ]),
      homePage: new FormControl<string | null>(null, [Validators.minLength(2), Validators.pattern('^/.*')]),
      logoUrl: new FormControl<string | null>(null, [
        Validators.minLength(7),
        Validators.maxLength(255),
        Validators.pattern('^(http|https)://.{6,245}')
      ]),
      smallLogoUrl: new FormControl<string | null>(null, [
        Validators.minLength(7),
        Validators.maxLength(255),
        Validators.pattern('^(http|https)://.{6,245}')
      ]),
      rssFeedUrl: new FormControl<string | null>(null, [
        Validators.minLength(7),
        Validators.maxLength(255),
        Validators.pattern('^(http|https)://.{6,245}')
      ]),
      footerLabel: new FormControl<string | null>(null, [Validators.maxLength(255)]),
      description: new FormControl<string | null>(null, [Validators.maxLength(255)])
    })
    // subscribe right away: ngOnChanges patches the form before ngOnInit runs
    this.themeName = toSignal(this.propsForm.controls['theme'].valueChanges, { initialValue: undefined })
  }

  public ngOnInit(): void {
    this.themeLogoLoadingEmitter.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((data) => {
      this.themeLogoLoadingResult$.next(data)
    })
  }

  public ngOnChanges(changes: SimpleChanges): void {
    this.propsForm.disable()

    const workspace = this.workspace()
    if (workspace) {
      if (changes['workspace']) this.fillForm(workspace)
      if (this.editMode()) this.propsForm.enable()
      // if a home page value exists then fill it into drop down list for displaying
      if (workspace.homePage) this.productPaths.set([workspace.homePage])
    } else {
      this.propsForm.reset()
    }
  }

  private fillForm(workspace: Workspace): void {
    this.propsForm.patchValue(workspace)
    // initialize image variables: used URLs and if logo URLs exist
    const workspaceValue = this.workspace()
    this.setBffImageUrl(workspaceValue, RefType.Logo)
    this.setBffImageUrl(workspaceValue, RefType.LogoSmall)
  }

  /***************************************************************************
   * IMAGE => LOGO, LOGO SMALL, FAVICON => uploaded images and/or URL
   */

  // LOAD AND DISPLAYING
  // Image component informs about loading result for image
  public onImageLoadResult(loaded: any, refType: RefType, extUrl?: string): void {
    if (loaded && refType === RefType.Logo) {
      this.headerImageUrl.emit(!extUrl || extUrl === '' ? this.bffUrl[refType] : extUrl)
    }
    if (!loaded) {
      if (refType === RefType.Logo) this.headerImageUrl.emit(undefined)
      // if no ext. URL then bff URL was used => reset
      if (!(extUrl && extUrl !== '') && this.bffUrl[refType]) this.bffUrl[refType] = undefined
    }
  }

  // the BFF URL is constant, so a version is appended after upload/remove to make app-image reload the image
  public getImageBffUrl(refType: RefType): string {
    const url = Utils.bffImageUrl(this.imageBasePath, this.workspace()?.name, refType)
    const version = this.imageVersion[refType]
    return url && version ? `${url}?v=${version}` : url
  }

  // initially prepare image URL based on workspace
  public setBffImageUrl(ws: Workspace | undefined, refType: RefType): void {
    if (!ws) return undefined
    this.bffUrl[refType] = Utils.bffImageUrl(this.imageBasePath, ws.name, refType)
  }

  // UPLOAD
  public onFileUpload(ev: Event, refType: RefType): void {
    if (ev.target) {
      const files = (ev.target as HTMLInputElement).files
      if (files?.length === 1) this.proccessFile(files[0], refType)
      else this.msgService.error({ summaryKey: 'IMAGE.CONSTRAINT.FAILED', detailKey: 'IMAGE.CONSTRAINT.FILE_MISSING' })
    }
  }
  private proccessFile(file: File, refType: RefType): void {
    const regex = /^.*.(jpg|jpeg|png|svg)$/
    const workspace = this.workspace()
    if (file.size > this.imageMaxSize)
      this.msgService.error({ summaryKey: 'IMAGE.CONSTRAINT.FAILED', detailKey: 'IMAGE.CONSTRAINT.SIZE' })
    else if (!regex.exec(file.name))
      this.msgService.error({ summaryKey: 'IMAGE.CONSTRAINT.FAILED', detailKey: 'IMAGE.CONSTRAINT.FILE_TYPE' })
    else if (workspace) this.saveImage(workspace.name, file, refType) // store image
  }

  // SAVE image
  private saveImage(name: string, file: File, refType: RefType) {
    this.bffUrl[refType] = undefined // reset - important to trigger the change in UI (props)
    if (refType === RefType.Logo) this.headerImageUrl.emit(undefined) // trigger the change in UI (header)
    function mapMimeType(type: string): MimeType {
      switch (type) {
        case 'image/svg+xml':
          return MimeType.Svgxml
        case 'image/jpg':
          return MimeType.Jpg
        case 'image/jpeg':
          return MimeType.Jpeg
        case 'image/png':
          return MimeType.Png
        default:
          return MimeType.Png
      }
    }
    this.cdr.markForCheck()
    // prepare request
    const mType = mapMimeType(file.type)
    const data = mType === MimeType.Svgxml ? file : new Blob([file], { type: file.type })
    const requestParameter: UploadImageRequestParams = {
      refId: name,
      refType: refType,
      mimeType: mType,
      body: data
    }
    this.imageApi.uploadImage(requestParameter).subscribe({
      next: () => this.saveImageResponse(name, refType),
      error: (err) => this.saveImageResponse(name, refType, err)
    })
  }
  private saveImageResponse(name: string, refType: RefType, err?: any): void {
    if (err) {
      console.error('uploadImage', err)
      this.msgService.error({ summaryKey: 'IMAGE.UPLOAD.NOK' })
    } else {
      this.msgService.success({ summaryKey: 'IMAGE.UPLOAD.OK' })
      this.bffUrl[refType] = Utils.bffImageUrl(this.imageBasePath, name, refType)
      this.imageVersion[refType] = Date.now()
      if (refType === RefType.Logo) this.headerImageUrl.emit(this.bffUrl[refType])
    }
    this.cdr.markForCheck()
  }

  // REMOVING
  public onRemoveImageUrl(refType: RefType) {
    if (refType === RefType.Logo && this.propsForm.get('logoUrl')?.value) {
      this.propsForm.get('logoUrl')?.setValue(null)
    }
    if (refType === RefType.LogoSmall && this.propsForm.get('smallLogoUrl')?.value) {
      this.propsForm.get('smallLogoUrl')?.setValue(null)
    }
    this.bffUrl[refType] = Utils.bffImageUrl(this.imageBasePath, this.workspace()?.name, refType)
    this.cdr.markForCheck()
  }
  public onRemoveImage(refType: RefType) {
    const workspace = this.workspace()
    if (workspace?.name && this.bffUrl[refType]) {
      // On VIEW mode: manage image is enabled
      this.imageApi.deleteImage({ refId: workspace?.name, refType: refType }).subscribe({
        next: () => {
          // reset - important to trigger the change in UI
          this.bffUrl[refType] = undefined
          this.imageVersion[refType] = Date.now()
          this.cdr.markForCheck()
          if (refType === RefType.Logo) this.headerImageUrl.emit(undefined)
        },
        error: (err) => console.error('deleteImage', err)
      })
    }
  }

  /***************************************************************************
   * WORKSPACE
   */

  // called by workspace detail: returns the workspace with the changed form values, the input stays untouched
  public onSave(): Workspace | undefined {
    const workspace = this.workspace()
    if (!workspace) return undefined
    if (this.propsForm.valid) return { ...workspace, ...this.getFormData() }
    this.msgService.error({ summaryKey: 'VALIDATION.FORM_INVALID' })
    return undefined
  }

  // return the values that are different
  private getFormData(): any {
    const changes: any = {}
    Object.keys(this.propsForm.controls).forEach((key) => {
      if (this.propsForm.value[key] !== undefined) {
        if (this.propsForm.value[key] !== (this.workspace() as any)[key]) {
          changes[key] = this.propsForm.value[key]
        }
      }
    })
    return changes
  }

  /***************************************************************************
   * VARIOUS
   */

  public prepareProductUrl(val: string): string | undefined {
    const workspace = this.workspace()
    if (workspace?.baseUrl) {
      return val ? Location.joinWithSlash(workspace.baseUrl, val) : undefined
    } else return undefined
  }

  public onOpenProductPaths(): void {
    // if paths already filled then prevent doing twice
    if (this.productPaths().length > (this.workspace()?.homePage ? 1 : 0)) return
    const workspace = this.workspace()
    if (workspace) {
      this.wProductApi
        .getProductsByWorkspaceId({ id: workspace.id! })
        .pipe(
          map((val: any[]) => {
            const paths: string[] = []
            if (val.length > 0) {
              for (const p of val) paths.push(p.baseUrl)
              paths.sort(Utils.sortByLocale)
            }
            return paths
          })
        )
        .subscribe((paths) => this.productPaths.set(paths))
    }
  }

  // sometimes the theme is unknown, then add to the list
  public checkAndExtendThemes(themes: ExtendedTheme[]): ExtendedTheme[] {
    const workspace = this.workspace()
    if (!workspace?.theme) return themes
    // create a mini
    const currentTheme = { name: workspace?.theme, displayName: workspace?.theme } as ExtendedTheme
    // import case: imported theme might not be in the list (of current themes)
    if (themes.length === 0) return [currentTheme] // if themes could not be retrieved
    if (!themes.some((t) => t.name === this.workspace()?.theme)) themes.push(currentTheme)
    return themes
  }

  private readonly themeUrlCache = new Map<string, Observable<string | undefined>>()
  public getThemeEndpointUrl$(name?: string): Observable<string | undefined> {
    return Utils.cachedEndpointUrl$(this.themeUrlCache, this.themeEndpointExist(), name, (n) =>
      this.workspaceService.getUrl('onecx-theme', 'onecx-theme-ui', 'theme-detail', { 'theme-name': n })
    )
  }

  public openI18nDialog(propName: string, propKey: string): void {
    if (propName && propKey) {
      this.displayI18nDialog = true
      this.i18nPropertyName = propName
      this.i18nPropertyKey = propKey
    }
  }
}
