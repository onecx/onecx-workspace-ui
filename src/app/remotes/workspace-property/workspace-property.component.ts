import { ChangeDetectionStrategy, Component, inject, Input, input } from '@angular/core'
import { AsyncPipe } from '@angular/common'
import { TranslateModule, TranslateService } from '@ngx-translate/core'
import { combineLatest, from, map, Observable, ReplaySubject } from 'rxjs'

import { TooltipModule } from 'primeng/tooltip'

import {
  AngularRemoteComponentsModule,
  ocxRemoteComponent,
  ocxRemoteWebcomponent
} from '@onecx/angular-remote-components'
import { AngularAcceleratorModule } from '@onecx/angular-accelerator'
import { REMOTE_COMPONENT_CONFIG, RemoteComponentConfig } from '@onecx/angular-utils'
import { AppStateService, ConfigurationService, UserService } from '@onecx/angular-integration-interface'

@Component({
  selector: 'app-ocx-display-workspace-property',
  standalone: true,
  imports: [AngularAcceleratorModule, AngularRemoteComponentsModule, AsyncPipe, TooltipModule, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './workspace-property.component.html'
})
export class OneCXDisplayWorkspacePropertyComponent implements ocxRemoteComponent, ocxRemoteWebcomponent {
  private readonly rcConfig = inject<ReplaySubject<RemoteComponentConfig>>(REMOTE_COMPONENT_CONFIG)
  private readonly appState = inject(AppStateService)
  public readonly config = inject(ConfigurationService)
  private readonly translate = inject(TranslateService)
  public readonly userService = inject(UserService)
  // input
  public readonly propertyName = input('displayName')
  public readonly title = input<string>()
  public readonly styleClass = input<string>()

  constructor() {
    this.userService.lang$.subscribe((lang) => this.translate.use(lang))
  }

  // TODO: Skipped for migration because:
  //  Accessor inputs cannot be migrated as they are too complex.
  @Input() set ocxRemoteComponentConfig(rcConfig: RemoteComponentConfig) {
    this.ocxInitRemoteComponent(rcConfig)
  }

  // initialize this component as remote
  public ocxInitRemoteComponent(config: RemoteComponentConfig): void {
    this.rcConfig.next(config)
  }

  public property$: Observable<string | undefined> = combineLatest([
    this.appState.currentWorkspace$.asObservable(),
    this.userService.lang$.asObservable(),
    from(this.config.isInitialized)
  ]).pipe(
    map(([workspace, lang]) => {
      // example i18n
      // i18n: {displayName: {de: "Ein Text in Deutsch"}}
      if (workspace?.i18n) {
        const i18n = Reflect.get(workspace.i18n, this.propertyName()) ?? {}
        return i18n[lang] ?? Reflect.get(workspace, this.propertyName())
      }
      return undefined
    })
  )
}
