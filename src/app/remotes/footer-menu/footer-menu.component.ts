import { ChangeDetectionStrategy, Component, DestroyRef, inject, Input } from '@angular/core'
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop'
import { Location } from '@angular/common'
import { Router } from '@angular/router'
import { TranslateModule, TranslateService } from '@ngx-translate/core'
import { Observable, ReplaySubject, catchError, map, mergeMap, of, retry, shareReplay, withLatestFrom } from 'rxjs'

import { MenuItem } from 'primeng/api'
import { PanelMenuModule } from 'primeng/panelmenu'

import {
  AngularRemoteComponentsModule,
  REMOTE_COMPONENT_CONFIG,
  RemoteComponentConfig,
  ocxRemoteComponent,
  ocxRemoteWebcomponent
} from '@onecx/angular-remote-components'
import { AppConfigService, AppStateService, UserService } from '@onecx/angular-integration-interface'
import { AngularAcceleratorModule } from '@onecx/angular-accelerator'

import { Configuration, MenuItemAPIService } from 'src/app/shared/generated'
import { MenuItemService } from 'src/app/shared/services/menu-item.service'
import { Utils } from 'src/app/shared/utils'
import { VerticalMenuItemComponent } from 'src/app/shared/components/vertical-menu-item/vertical-menu-item.component'
import { environment } from 'src/environments/environment'

export type MenuData = {
  menu: MenuItem[]
  workspaceName?: string
  workspaceBaseUrl?: string
}
@Component({
  selector: 'app-ocx-footer-menu',
  standalone: true,
  imports: [
    AngularAcceleratorModule,
    AngularRemoteComponentsModule,
    PanelMenuModule,
    TranslateModule,
    VerticalMenuItemComponent
  ],
  providers: [{ provide: REMOTE_COMPONENT_CONFIG, useValue: new ReplaySubject<string>(1) }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './footer-menu.component.html',
  styleUrls: ['./footer-menu.component.scss']
})
export class OneCXFooterMenuComponent implements ocxRemoteComponent, ocxRemoteWebcomponent {
  private readonly destroyRef = inject(DestroyRef)
  private readonly remoteComponentConfig = inject<ReplaySubject<RemoteComponentConfig>>(REMOTE_COMPONENT_CONFIG)
  private readonly appConfigService = inject(AppConfigService)
  private readonly userService = inject(UserService)
  private readonly translateService = inject(TranslateService)
  private readonly appStateService = inject(AppStateService)
  private readonly menuItemApiService = inject(MenuItemAPIService)
  private readonly menuItemService = inject(MenuItemService)
  public readonly router = inject(Router)

  menuItems$ = this.getMenuItems()
  menuItems = toSignal(this.menuItems$, { initialValue: [] })
  public Utils = Utils

  constructor() {
    this.userService.lang$.subscribe((lang) => this.translateService.use(lang))
  }

  // TODO: Skipped for migration because:
  //  Accessor inputs cannot be migrated as they are too complex.
  @Input() set ocxRemoteComponentConfig(rcConfig: RemoteComponentConfig) {
    this.ocxInitRemoteComponent(rcConfig)
  }

  ocxInitRemoteComponent(rcConfig: RemoteComponentConfig): void {
    this.appConfigService.init(rcConfig.baseUrl)
    this.remoteComponentConfig.next(rcConfig)
    this.menuItemApiService.configuration = new Configuration({
      basePath: Location.joinWithSlash(rcConfig.baseUrl, environment.apiPrefix)
    })
  }

  getMenuItems(): Observable<MenuItem[]> {
    const data: MenuData = { menu: [] as MenuItem[], workspaceName: undefined, workspaceBaseUrl: undefined }
    return this.appStateService.currentWorkspace$.pipe(
      mergeMap((currentWorkspace) =>
        this.menuItemApiService
          .getMenuItems({
            getMenuItemsRequest: {
              workspaceName: currentWorkspace.workspaceName,
              menuKeys: ['footer-menu']
            }
          })
          .pipe(
            map((response) => ({
              ...data,
              menu: response.menu,
              workspaceName: currentWorkspace.workspaceName,
              workspaceBaseUrl: currentWorkspace.baseUrl
            })),
            retry({ delay: 500, count: 3 }),
            catchError(() => {
              console.error('Unable to load menu items for footer menu.')
              return of({
                ...data,
                workspaceName: currentWorkspace.workspaceName,
                workspaceBaseUrl: currentWorkspace.baseUrl
              })
            })
          )
      ),
      withLatestFrom(this.userService.lang$),
      map(([menuData, userLang]) =>
        this.menuItemService.constructMenuItems(menuData?.menu?.[0]?.children, userLang, menuData?.workspaceBaseUrl)
      ),
      shareReplay(),
      takeUntilDestroyed(this.destroyRef)
    )
  }
}
