import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  EventEmitter,
  inject,
  Input,
  OnChanges,
  input
} from '@angular/core'
import { AsyncPipe, Location } from '@angular/common'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { BehaviorSubject, catchError, first, map, Observable, of, ReplaySubject } from 'rxjs'

import {
  AngularRemoteComponentsModule,
  ocxRemoteComponent,
  ocxRemoteWebcomponent,
  REMOTE_COMPONENT_CONFIG,
  RemoteComponentConfig
} from '@onecx/angular-remote-components'
import { AngularAcceleratorModule } from '@onecx/angular-accelerator'
import { AppConfigService } from '@onecx/angular-integration-interface'

import {
  Configuration,
  RefType,
  SearchWorkspacesRequest,
  Workspace,
  WorkspaceAPIService
} from 'src/app/shared/generated'
import { Utils } from 'src/app/shared/utils'
import { environment } from 'src/environments/environment'

type DataType = 'logo' | 'workspaces' | 'workspace'

@Component({
  selector: 'app-workspace-data',
  standalone: true,
  imports: [AngularAcceleratorModule, AngularRemoteComponentsModule, AsyncPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './workspace-data.component.html'
})
export class OneCXWorkspaceDataComponent implements ocxRemoteComponent, ocxRemoteWebcomponent, OnChanges {
  private readonly rcConfig = inject<ReplaySubject<RemoteComponentConfig>>(REMOTE_COMPONENT_CONFIG)
  private readonly appConfigService = inject(AppConfigService)
  private readonly destroyRef = inject(DestroyRef)
  private readonly workspaceApi = inject(WorkspaceAPIService)
  // input
  readonly refresh = input<boolean | undefined>(false) // on any change here a reload is triggered
  readonly dataType = input<DataType>() // which response data is expected
  // search parameter
  readonly workspaceName = input<string>() // search parameter
  readonly productName = input<string>() // search parameter
  readonly themeName = input<string>() // search parameter
  // logo
  readonly imageId = input<string>()
  readonly imageUrl = input<string>()
  readonly imageStyleClass = input<string>()
  readonly useDefaultLogo = input(false) // used if logo loading failed
  // log
  readonly logPrefix = input<string>()
  readonly logEnabled = input(false)
  // TODO: Skipped for migration because:
  //  Accessor inputs cannot be migrated as they are too complex.
  // TODO: Skipped for migration because:
  //  Accessor inputs cannot be migrated as they are too complex.
  @Input() set ocxRemoteComponentConfig(rcConfig: RemoteComponentConfig) {
    this.ocxInitRemoteComponent(rcConfig)
  }
  // output: EventEmitter-valued "inputs" - the host passes its emitters in;
  // they stay plain fields (not signal inputs) because the component emits into them
  readonly workspaces = new EventEmitter<Workspace[]>()
  readonly workspace = new EventEmitter<Workspace | undefined>()
  readonly imageLoadingFailed = new EventEmitter<boolean>()

  public workspaces$: Observable<Workspace[]> | undefined
  public workspace$: Observable<Workspace | undefined> | undefined
  public imageUrl$ = new BehaviorSubject<string | undefined>(undefined)
  public defaultImageUrl: string | undefined = undefined

  // initialize this component as remote
  public ocxInitRemoteComponent(rcConfig: RemoteComponentConfig): void {
    this.appConfigService.init(rcConfig.baseUrl)
    this.rcConfig.next(rcConfig)
    this.workspaceApi.configuration = new Configuration({
      basePath: Location.joinWithSlash(rcConfig.baseUrl, environment.apiPrefix)
    })
    if (environment.DEFAULT_LOGO_PATH)
      this.defaultImageUrl = Utils.prepareUrlPath(rcConfig.baseUrl, environment.DEFAULT_LOGO_PATH)
  }

  /**
   * Prepare searches on each change
   */
  public ngOnChanges(): void {
    this.log('ngOnChanges')
    const dataType = this.dataType()
    if (dataType === 'workspaces') this.getWorkspaces()
    if (dataType === 'workspace') this.getWorkspace()
    if (dataType === 'logo') {
      // start image existence life cycle here: url => image => default (opt)
      this.imageUrl$.next(this.getImageUrl(this.workspaceName(), 'url'))
    }
  }

  /**
   * WORKSPACES
   */
  private getWorkspaces(): void {
    const criteria: SearchWorkspacesRequest = {
      name: this.workspaceName(),
      themeName: this.themeName(),
      productName: this.productName(),
      pageSize: 1000
    }
    this.log(criteria)
    this.workspaces$ = this.workspaceApi.searchWorkspaces({ searchWorkspacesRequest: criteria }).pipe(
      first(),
      map((response) => {
        return response.stream?.sort(Utils.sortByDisplayName) ?? []
      }),
      catchError((err) => {
        console.error('onecx-workspace-data.searchWorkspaces', err)
        return of([])
      })
    )
    this.workspaces$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(this.workspaces)
  }

  /**
   * WORKSPACE
   */
  private getWorkspace() {
    const workspaceName = this.workspaceName()
    if (!workspaceName) return
    this.workspace$ = this.workspaceApi.getWorkspaceByName({ workspaceName: workspaceName }).pipe(
      map((response) => response.resource),
      catchError((err) => {
        console.error('onecx-workspace-data.getWorkspaceByName', err)
        return of(undefined)
      })
    )
    this.workspace$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(this.workspace)
  }

  /**
   * Image
   */
  public onImageLoad() {
    this.log('onImageLoad => ok')
    this.imageLoadingFailed.emit(false)
  }

  // try next prio level depending on previous used URL
  public onImageLoadError(usedUrl: string): void {
    this.log('onImageLoadError using => ' + usedUrl)
    const workspaceName = this.workspaceName()
    if (usedUrl === this.imageUrl()) {
      this.imageUrl$.next(this.getImageUrl(this.workspaceName(), 'image'))
    } else if (usedUrl === this.getImageUrl(workspaceName, 'image')) {
      this.imageUrl$.next(this.getImageUrl(workspaceName, 'default'))
    }
  }

  public getImageUrl(workspaceName: string | undefined, prioType: string): string | undefined {
    if (!prioType || !['logo', 'favicon'].includes(this.dataType() ?? 'unknown')) return undefined
    this.log('getImageUrl on prioType => ' + prioType)

    // if URL exist
    const imageUrl = this.imageUrl()
    if (['url'].includes(prioType) && imageUrl && imageUrl !== '') {
      this.log('getImageUrl => ' + imageUrl)
      return imageUrl
    } else if (['url', 'image'].includes(prioType)) {
      this.log(
        'getImageUrl => ' + Utils.bffImageUrl(this.workspaceApi.configuration.basePath, workspaceName, RefType.Logo)
      )
      return Utils.bffImageUrl(this.workspaceApi.configuration.basePath, workspaceName, RefType.Logo)
    } else if (['url', 'image', 'default'].includes(prioType) && this.useDefaultLogo() && this.defaultImageUrl !== '') {
      // if user wants to have the default (as asset)
      return this.defaultImageUrl
    }
    this.log('getImageUrl => stop')
    this.imageLoadingFailed.emit(true) // finally inform caller about impossibility
    return undefined
  }

  private log(info: any) {
    if (this.logEnabled() === true) console.info('onecx-workspace-data: ' + (this.logPrefix() ?? '') + ' => ', info)
  }
}
