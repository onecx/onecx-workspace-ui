import { ChangeDetectionStrategy, Component, DestroyRef, EventEmitter, inject, Input } from '@angular/core'
import { AsyncPipe, Location } from '@angular/common'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { TranslateModule, TranslateService } from '@ngx-translate/core'
import {
  BehaviorSubject,
  catchError,
  combineLatest,
  filter,
  map,
  mergeMap,
  Observable,
  of,
  ReplaySubject,
  retry,
  shareReplay,
  withLatestFrom
} from 'rxjs'

import { MenuItem, PrimeIcons } from 'primeng/api'
import { TooltipModule } from 'primeng/tooltip'
import { RippleModule } from 'primeng/ripple'
import { AccordionModule } from 'primeng/accordion'

import {
  AngularRemoteComponentsModule,
  RemoteComponentConfig,
  ocxRemoteWebcomponent
} from '@onecx/angular-remote-components'
import { AppStateService, UserService } from '@onecx/angular-integration-interface'
import { REMOTE_COMPONENT_CONFIG } from '@onecx/angular-utils'
import { EventsTopic, UserProfile, Workspace } from '@onecx/integration-interface'

import { Configuration, MenuItemAPIService } from 'src/app/shared/generated'
import { MenuService } from 'src/app/shared/services/menu.service'
import { SlimMenuMode } from 'src/app/shared/model/slim-menu-mode'
import { MenuItemService } from 'src/app/shared/services/menu-item.service'
import { environment } from 'src/environments/environment'
import { SlimMenuItems } from 'src/app/shared/model/slim-menu-item'
import { SlimMenuItemComponent } from 'src/app/shared/components/slim-menu-item/slim-menu-item.component'

@Component({
  selector: 'app-slim-user-menu',
  standalone: true,
  imports: [
    AsyncPipe,
    AccordionModule,
    RippleModule,
    TooltipModule,
    TranslateModule,
    // components
    AngularRemoteComponentsModule,
    SlimMenuItemComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './slim-user-menu.component.html',
  styleUrls: ['./slim-user-menu.component.scss']
})
export class OneCXSlimUserMenuComponent implements ocxRemoteWebcomponent {
  private readonly destroyRef = inject(DestroyRef)
  public readonly remoteComponentConfig = inject<ReplaySubject<RemoteComponentConfig>>(REMOTE_COMPONENT_CONFIG)
  private readonly userService = inject(UserService)
  private readonly translateService = inject(TranslateService)
  private readonly appStateService = inject(AppStateService)
  private readonly menuItemApiService = inject(MenuItemAPIService)
  private readonly menuItemService = inject(MenuItemService)

  Mode = SlimMenuMode

  private readonly menuService = inject(MenuService)
  private readonly eventsTopic = new EventsTopic()

  private readonly isSlimMenuActive$ = this.menuService.isActive('slim')
  private readonly isSlimPlusMenuActive$ = this.menuService.isActive('slimplus')

  public currentUser$: Observable<UserProfile>
  public displayName$: Observable<string>
  public avatarImageLoaded$: BehaviorSubject<boolean | undefined> = new BehaviorSubject<boolean | undefined>(undefined)
  // slot: avatar image
  public avatarImageLoadedEmitter = new EventEmitter<boolean>()

  // Assumption: only one menu can be active at a time
  public activeMode$ = combineLatest([this.isSlimMenuActive$, this.isSlimPlusMenuActive$]).pipe(
    map(([isSlimActive, isSlimPlusActive]) => {
      if (isSlimActive) return SlimMenuMode.SLIM
      if (isSlimPlusActive) return SlimMenuMode.SLIM_PLUS
      return SlimMenuMode.INACTIVE
    })
  )

  // Hide the menu when inactive or when the active menu is not visible
  public isHidden$ = this.activeMode$.pipe(
    mergeMap((mode) => {
      if (mode === SlimMenuMode.INACTIVE) {
        return of(false)
      }

      return this.menuService.isVisible(mode)
    }),
    map((isVisible) => !isVisible)
  )

  menuItems$: BehaviorSubject<SlimMenuItems | undefined> = new BehaviorSubject<SlimMenuItems | undefined>(undefined)

  constructor() {
    this.userService.lang$.subscribe((lang) => this.translateService.use(lang))
    this.avatarImageLoadedEmitter.subscribe(this.avatarImageLoaded$)

    this.currentUser$ = this.userService.profile$.pipe(
      filter((x) => x !== undefined),
      takeUntilDestroyed(this.destroyRef)
    )

    this.displayName$ = this.currentUser$.pipe(
      filter((x) => x !== undefined),
      mergeMap((currentUser) => this.determineDisplayName(currentUser)),
      takeUntilDestroyed(this.destroyRef)
    )

    this.getMenuItems()
      .pipe(map((items) => this.menuItemService.mapMenuItemsToSlimMenuItems(items)))
      .subscribe(this.menuItems$)
  }

  // TODO: Skipped for migration because:
  //  Accessor inputs cannot be migrated as they are too complex.
  // TODO: Skipped for migration because:
  //  Accessor inputs cannot be migrated as they are too complex.
  @Input() set ocxRemoteComponentConfig(rcConfig: RemoteComponentConfig) {
    this.remoteComponentConfig.next(rcConfig)
    this.menuItemApiService.configuration = new Configuration({
      basePath: Location.joinWithSlash(rcConfig.baseUrl, environment.apiPrefix)
    })
  }

  logout() {
    this.eventsTopic.publish({ type: 'authentication#logoutButtonClicked' })
  }

  private determineDisplayName(userProfile: UserProfile): Observable<string> {
    const person = userProfile.person
    if (person.displayName) {
      return of(person.displayName)
    } else if (person.firstName && person.lastName) {
      return of(person.firstName + ' ' + person.lastName)
    } else {
      return of(userProfile.userId)
    }
  }

  private getMenuItems(): Observable<MenuItem[]> {
    return this.appStateService.currentWorkspace$.pipe(
      mergeMap((currentWorkspace) =>
        this.getUserMenuItems(currentWorkspace).pipe(
          map((menuItemsResponse) => ({
            items: menuItemsResponse?.menu?.[0]?.children,
            workspaceBaseUrl: currentWorkspace.baseUrl
          }))
        )
      ),
      withLatestFrom(this.userService.lang$),
      map(([{ items, workspaceBaseUrl }, userLang]): MenuItem[] =>
        this.menuItemService.constructMenuItems(items, userLang, workspaceBaseUrl)
      ),
      mergeMap((currentMenu) => {
        return this.translateService.get('REMOTES.SLIM_USER_MENU.LOGOUT').pipe(
          map((translatedLabel) => {
            const newMenuItem: MenuItem = {
              id: 'ws_slim_user_menu_logout',
              label: translatedLabel,
              icon: PrimeIcons.POWER_OFF,
              command: () => this.logout()
            }
            return [...currentMenu, newMenuItem]
          })
        )
      }),
      shareReplay(),
      takeUntilDestroyed(this.destroyRef)
    )
  }

  private getUserMenuItems(currentWorkspace: Workspace) {
    return this.menuItemApiService
      .getMenuItems({
        getMenuItemsRequest: {
          workspaceName: currentWorkspace.workspaceName,
          menuKeys: ['user-profile-menu']
        }
      })
      .pipe(
        retry({ delay: 500, count: 3 }),
        catchError(() => {
          console.error('Unable to load menu items for slim user menu.')
          return of(undefined)
        })
      )
  }
}
