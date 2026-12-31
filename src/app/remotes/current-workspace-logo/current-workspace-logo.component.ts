import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  EventEmitter,
  inject,
  Input,
  Output,
  input
} from '@angular/core'
import { AsyncPipe, Location } from '@angular/common'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { BehaviorSubject, ReplaySubject } from 'rxjs'

import { AngularAcceleratorModule } from '@onecx/angular-accelerator'
import { AppStateService } from '@onecx/angular-integration-interface'
import {
  AngularRemoteComponentsModule,
  ocxRemoteComponent,
  ocxRemoteWebcomponent,
  REMOTE_COMPONENT_CONFIG,
  RemoteComponentConfig
} from '@onecx/angular-remote-components'

import { Configuration, RefType, WorkspaceAPIService } from 'src/app/shared/generated'
import { Utils } from 'src/app/shared/utils'
import { environment } from 'src/environments/environment'

@Component({
  selector: 'app-current-workspace-logo',
  standalone: true,
  imports: [AngularRemoteComponentsModule, AsyncPipe, AngularAcceleratorModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './current-workspace-logo.component.html',
  styleUrls: ['./current-workspace-logo.component.scss']
})
export class OneCXCurrentWorkspaceLogoComponent implements ocxRemoteComponent, ocxRemoteWebcomponent {
  private readonly destroyRef = inject(DestroyRef)
  private readonly remoteComponentConfig = inject<ReplaySubject<RemoteComponentConfig>>(REMOTE_COMPONENT_CONFIG)
  private readonly workspaceApi = inject(WorkspaceAPIService)
  // Inputs
  readonly imageId = input<string>()
  readonly imageUrl = input<string>()
  readonly imageStyleClass = input<string>()
  readonly useDefaultLogo = input(
    false // used if logo loading failed
  ) // used if logo loading failed
  readonly logPrefix = input<string>()
  readonly logEnabled = input(false)
  // TODO: Skipped for migration because:
  //  Accessor inputs cannot be migrated as they are too complex.
  @Input()
  get imageType(): RefType {
    return this.imageType$.value
  }
  set imageType(value: RefType) {
    this.imageType$.next(value)
    this.updateImageUrl()
  }
  // TODO: Skipped for migration because:
  //  Accessor inputs cannot be migrated as they are too complex.
  @Input() set ocxRemoteComponentConfig(config: RemoteComponentConfig) {
    this.ocxInitRemoteComponent(config)
  }
  // output
  @Output() imageLoadingFailed = new EventEmitter<boolean>()

  private readonly appState = inject(AppStateService)
  public workspaceName: string | undefined
  public imageUrl$ = new BehaviorSubject<string | undefined>(undefined)
  public defaultImageUrl: string | undefined = undefined
  public logoUrl: Partial<Record<RefType, string | undefined>> = {}

  private readonly imageType$ = new BehaviorSubject<RefType>(RefType.Logo)

  constructor() {
    this.appState.currentWorkspace$
      .asObservable()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((workspace) => {
        this.workspaceName = workspace?.workspaceName
        if (!this.workspaceName) {
          // no workspace (e.g. logged out): start image loading without external URLs
          this.updateImageUrl()
          return
        }
        // logoUrl / logoSmallImageUrl are deprecated in the workspace topic - resolve the
        // external URLs from the workspace BFF instead (not present in the topic anymore)
        this.workspaceApi
          .getWorkspaceByName({ workspaceName: this.workspaceName })
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (response) => {
              const resource = response?.resource
              this.logoUrl[RefType.Logo] = resource?.logoUrl
              this.logoUrl[RefType.LogoSmall] = resource?.smallLogoUrl
              // start testing image loading
              this.updateImageUrl()
            },
            error: (err) => {
              console.error('onecx-current-workspace-logo.getWorkspaceByName', err)
              // start testing image loading (falls back to the BFF image URL)
              this.updateImageUrl()
            }
          })
      })
    this.log('getImageUrl => ' + this.imageUrl())
  }

  updateImageUrl(): void {
    this.imageUrl$.next(this.getImageUrl(this.workspaceName, 'url', this.imageType))
  }

  ocxInitRemoteComponent(rcConfig: RemoteComponentConfig) {
    this.remoteComponentConfig.next(rcConfig)
    this.workspaceApi.configuration = new Configuration({
      basePath: Location.joinWithSlash(rcConfig.baseUrl, environment.apiPrefix)
    })
    if (environment.DEFAULT_LOGO_PATH) {
      this.defaultImageUrl = Utils.prepareUrlPath(rcConfig.baseUrl, environment.DEFAULT_LOGO_PATH)
    }
  }

  /**
   * Image
   */
  public onImageLoadSuccess() {
    this.log('onImageLoad => ok')
    this.imageLoadingFailed.emit(false)
  }

  // try next prio level depending on previous used URL
  public onImageLoadError(usedUrl: string): void {
    const currentImageType = this.imageType$.value

    this.log('onImageLoadError using => ' + usedUrl)
    if (usedUrl === this.logoUrl[currentImageType]) {
      // external URL
      this.log('onImageLoadError using => ext-url')
      this.imageUrl$.next(this.imageUrl())
    } else if (usedUrl === this.imageUrl()) {
      this.log('onImageLoadError using => image')
      this.imageUrl$.next(this.getImageUrl(this.workspaceName, 'image', currentImageType))
    } else if (usedUrl === this.getImageUrl(this.workspaceName, 'image', currentImageType)) {
      this.log('onImageLoadError using => default')
      this.imageUrl$.next(this.getImageUrl(this.workspaceName, 'default', currentImageType))
    }
  }

  public getImageUrl(workspaceName: string | undefined, prioType: string, refType: RefType): string | undefined {
    this.log('getImageUrl on prioType => ' + prioType)

    // URL as parameter
    const imageUrl = this.imageUrl()
    if (['url'].includes(prioType) && imageUrl && imageUrl !== '') {
      this.log('getImageUrl => url ' + imageUrl)
      return imageUrl
    }
    // URL as external URL
    if (['url', 'ext-url'].includes(prioType) && this.logoUrl[refType] && this.logoUrl[refType] !== '') {
      this.log('getImageUrl => ext-url ' + this.logoUrl[refType])
      return this.logoUrl[refType]
    }
    // URL for uploaded image
    if (['url', 'ext-url', 'image'].includes(prioType)) {
      this.log(
        'getImageUrl => image ' + Utils.bffImageUrl(this.workspaceApi.configuration.basePath, workspaceName, refType)
      )
      return Utils.bffImageUrl(this.workspaceApi.configuration.basePath, workspaceName, refType)
    }
    // URL for default image (as asset)
    if (
      ['url', 'ext-url', 'image', 'default'].includes(prioType) &&
      this.useDefaultLogo() &&
      this.defaultImageUrl &&
      this.defaultImageUrl !== ''
    ) {
      this.log(
        'getImageUrl => default ' + Utils.bffImageUrl(this.workspaceApi.configuration.basePath, workspaceName, refType)
      )
      return this.defaultImageUrl
    }
    this.log('getImageUrl => stop')
    this.imageLoadingFailed.emit(true) // finally inform caller about impossibility
    return undefined
  }

  private log(text: string) {
    if (this.logEnabled()) console.info('onecx-current-workspace-logo: ' + (this.logPrefix() ?? '') + ' => ' + text)
  }
}
