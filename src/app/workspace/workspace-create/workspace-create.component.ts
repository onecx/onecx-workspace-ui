import { Component, EventEmitter, Output, OnInit, inject, ChangeDetectionStrategy, input } from '@angular/core'
import { AsyncPipe } from '@angular/common'
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms'
import { ActivatedRoute, Router } from '@angular/router'
import { TranslateModule, TranslateService } from '@ngx-translate/core'
import { BehaviorSubject, catchError, map, Observable, of } from 'rxjs'

import { ButtonModule } from 'primeng/button'
import { DialogModule } from 'primeng/dialog'
import { FloatLabelModule } from 'primeng/floatlabel'
import { InputTextModule } from 'primeng/inputtext'
import { SelectModule } from 'primeng/select'
import { TextareaModule } from 'primeng/textarea'
import { TooltipModule } from 'primeng/tooltip'

import { AngularRemoteComponentsModule, SlotService } from '@onecx/angular-remote-components'
import { PortalMessageService, ThemeService } from '@onecx/angular-integration-interface'

import { Utils } from 'src/app/shared/utils'
import { WorkspaceAPIService, ProductAPIService, RefType } from 'src/app/shared/generated'
import { ImageComponent } from 'src/app/shared/components/image/image.component'

export type Theme = {
  name: string
  displayName?: string
  logoUrl?: string
  faviconUrl?: string
}

@Component({
  selector: 'app-workspace-create',
  standalone: true,
  imports: [
    AngularRemoteComponentsModule,
    AsyncPipe,
    ButtonModule,
    DialogModule,
    FloatLabelModule,
    InputTextModule,
    ReactiveFormsModule,
    SelectModule,
    TextareaModule,
    TooltipModule,
    TranslateModule,
    // components
    ImageComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './workspace-create.component.html',
  styleUrls: ['./workspace-create.component.scss']
})
export class WorkspaceCreateComponent implements OnInit {
  private readonly router = inject(Router)
  private readonly route = inject(ActivatedRoute)
  private readonly slotService = inject(SlotService)
  private readonly themeService = inject(ThemeService)
  private readonly workspaceApi = inject(WorkspaceAPIService)
  private readonly message = inject(PortalMessageService)
  private readonly translate = inject(TranslateService)
  private readonly productApi = inject(ProductAPIService)

  readonly displayDialog = input(false)
  @Output() toggleCreationDialogEvent = new EventEmitter()

  public RefType = RefType
  public productPaths$: Observable<string[]> = of([])
  public formGroup: FormGroup
  public selectedLogoFile: File | undefined
  public minimumImageWidth = 150
  public minimumImageHeight = 150
  public currentTheme$: Observable<Theme>

  // slot configuration: get theme infos
  public slotName = 'onecx-theme-data'
  public isThemeComponentDefined$: Observable<boolean> // check a component was assigned
  public themes$ = new BehaviorSubject<Theme[] | undefined>(undefined) // theme infos
  public themesEmitter = new EventEmitter<Theme[]>()
  public themeLogoLoadingFailed = false

  constructor() {
    this.currentTheme$ = this.themeService.currentTheme$
      .asObservable()
      .pipe(map((t) => ({ ...t, displayName: t.name }) as Theme))
    this.isThemeComponentDefined$ = this.slotService.isSomeComponentDefinedForSlot(this.slotName)
    this.formGroup = new FormGroup({
      name: new FormControl(null, [
        Validators.required,
        Validators.minLength(2),
        Validators.maxLength(50),
        Validators.pattern('^[a-zA-Z0-9_-]+$')
      ]),
      displayName: new FormControl(null, [Validators.required, Validators.minLength(2), Validators.maxLength(50)]),
      theme: new FormControl(null, [Validators.required]),
      homePage: new FormControl(null, [Validators.maxLength(255)]),
      logoUrl: new FormControl(null, [
        Validators.minLength(2),
        Validators.maxLength(255),
        Validators.pattern('^(http|https)://.{6,245}')
      ]),
      baseUrl: new FormControl(null, [
        Validators.required,
        Validators.minLength(2),
        Validators.maxLength(255),
        Validators.pattern('^/.*')
      ]),
      footerLabel: new FormControl(null, [Validators.maxLength(255)]),
      description: new FormControl(null, [Validators.maxLength(255)])
    })
  }

  public ngOnInit(): void {
    this.themesEmitter.subscribe(this.themes$)
  }

  public closeDialog(): void {
    this.formGroup.reset()
    this.selectedLogoFile = undefined
    this.toggleCreationDialogEvent.emit()
  }

  public saveWorkspace(): void {
    this.workspaceApi
      .createWorkspace({
        createWorkspaceRequest: { resource: this.formGroup.value }
      })
      .pipe()
      .subscribe({
        next: (fetchedWorkspace) => {
          this.message.success({ summaryKey: 'ACTIONS.CREATE.MESSAGE.CREATE.OK' })
          this.closeDialog()
          this.router.navigate(['./' + fetchedWorkspace.resource?.name], { relativeTo: this.route })
        },
        error: (err) => {
          this.message.error({ summaryKey: 'ACTIONS.CREATE.MESSAGE.CREATE.NOK' })
          console.error('createWorkspace', err)
        }
      })
  }

  public onOpenProductPathes(paths: string[]) {
    // if paths already filled then prevent doing twice
    if (paths.length > 0) return
    this.productPaths$ = this.productApi.searchAvailableProducts({ productStoreSearchCriteria: {} }).pipe(
      map((result) => {
        const paths: string[] = []
        if (result.stream) {
          for (const p of result.stream) {
            if (p.baseUrl) paths.push(p.baseUrl)
          }
          paths.sort(Utils.sortByLocale)
        }
        return paths
      }),
      catchError((err) => {
        console.error('searchAvailableProducts', err)
        return of([])
      })
    )
  }
}
