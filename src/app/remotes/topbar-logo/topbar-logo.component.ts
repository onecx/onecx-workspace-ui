import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  Input,
  OnDestroy,
  signal,
  ViewChild,
  input
} from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { combineLatest, filter, map, merge, Observable, ReplaySubject } from 'rxjs'

import {
  AngularRemoteComponentsModule,
  ocxRemoteComponent,
  ocxRemoteWebcomponent,
  REMOTE_COMPONENT_CONFIG,
  RemoteComponentConfig
} from '@onecx/angular-remote-components'
import { AppConfigService } from '@onecx/angular-integration-interface'

import { RefType } from 'src/app/shared/generated'
import { MenuMode, MenuService } from 'src/app/shared/services/menu.service'
import { ResizedEventType } from 'src/app/shared/resized-events/v1/resized-event-type'
import { ResizedEventsTopic } from 'src/app/shared/resized-events/v1/resized-events.topic'
import { SlotGroupResizedEvent } from 'src/app/shared/resized-events/v1/slot-groups-resized-type'
import { SlotResizedEvent } from 'src/app/shared/resized-events/v1/slots-resized-type'

import { OneCXCurrentWorkspaceLogoComponent } from '../current-workspace-logo/current-workspace-logo.component'

// Name of the slot (deprecated) and name of the slot-group being observed for resize events
// The deprecated slot is required for workspaces which still use the old slot
const RESIZE_OBSERVED_SLOT_NAME_OLD = 'onecx-shell-vertical-menu'
const RESIZE_OBSERVED_SLOT_GROUP_NAME = 'onecx-shell-body-start'

const DEFAULT_WIDTH_REM = 17
const TOGGLE_MENU_BUTTON_WIDTH_REM = 2

// This value is the width of the sidebar
// When the resizedEventPayloadWidth is less than this value then switch to the small logo
const SMALL_LOGO_THRESHOLD_PX = 235

@Component({
  selector: 'app-topbar-logo',
  standalone: true,
  imports: [AngularRemoteComponentsModule, OneCXCurrentWorkspaceLogoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './topbar-logo.component.html',
  styleUrls: ['./topbar-logo.component.scss']
})
export class OneCXTopbarLogoComponent implements ocxRemoteComponent, ocxRemoteWebcomponent, OnDestroy {
  private readonly destroyRef = inject(DestroyRef)
  public readonly remoteComponentConfig = inject<ReplaySubject<RemoteComponentConfig>>(REMOTE_COMPONENT_CONFIG)
  private readonly appConfigService = inject(AppConfigService)
  // Latest remote component config (set once this component is initialized as a remote). Used to forward
  // the config to the embedded <app-current-workspace-logo>, whose own ocxInitRemoteComponent only runs
  // when the ocxRemoteComponentConfig input is set.
  public remoteConfig: RemoteComponentConfig | undefined = undefined
  // input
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
  @Input() set ocxRemoteComponentConfig(config: RemoteComponentConfig) {
    this.ocxInitRemoteComponent(config)
  }
  @ViewChild('container', { static: true }) container!: ElementRef

  private readonly menuService = inject(MenuService)
  public readonly currentImageType = signal<RefType>(RefType.Logo)
  private readonly resizedEventsTopic = new ResizedEventsTopic() // NOSONAR
  public isStaticMenuActive$: Observable<boolean>
  public isStaticMenuVisible$: Observable<boolean>
  private readonly staticMenuMode: MenuMode = 'static'

  constructor() {
    this.isStaticMenuActive$ = this.menuService.isActive(this.staticMenuMode).pipe(takeUntilDestroyed(this.destroyRef))
    this.isStaticMenuVisible$ = this.menuService
      .isVisible(this.staticMenuMode)
      .pipe(takeUntilDestroyed(this.destroyRef))
    ResizedEventsTopic.requestEvent(ResizedEventType.SLOT_RESIZED, RESIZE_OBSERVED_SLOT_NAME_OLD)
    ResizedEventsTopic.requestEvent(ResizedEventType.SLOT_GROUP_RESIZED, RESIZE_OBSERVED_SLOT_GROUP_NAME)
  }

  ngOnDestroy(): void {
    this.resizedEventsTopic.destroy()
  }

  // initialize this component as remote
  public ocxInitRemoteComponent(rcConfig: RemoteComponentConfig): void {
    this.remoteComponentConfig.next(rcConfig)
    this.remoteConfig = rcConfig
    this.appConfigService.init(rcConfig.baseUrl)
    this.initializeContainerStyles()
  }

  private initializeContainerStyles() {
    this.setDefaultWidth()
    this.initializeVerticalMenuSlotResizeListener()
  }

  private initializeVerticalMenuSlotResizeListener() {
    const slotResized$ = this.resizedEventsTopic.pipe(
      filter((e): e is SlotResizedEvent => {
        const matches = e.type === ResizedEventType.SLOT_RESIZED && e.payload.slotName === RESIZE_OBSERVED_SLOT_NAME_OLD
        return matches
      }),
      map((e) => e.payload),
      takeUntilDestroyed(this.destroyRef)
    )

    const slotGroupResized$ = this.resizedEventsTopic.pipe(
      filter((e): e is SlotGroupResizedEvent => {
        const matches =
          e.type === ResizedEventType.SLOT_GROUP_RESIZED && e.payload.slotGroupName === RESIZE_OBSERVED_SLOT_GROUP_NAME
        return matches
      }),
      map((e) => e.payload),
      takeUntilDestroyed(this.destroyRef)
    )

    combineLatest([merge(slotResized$, slotGroupResized$), this.isStaticMenuActive$, this.isStaticMenuVisible$])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([resizedEventPayload, isStaticMenuActive, _isStaticMenuVisible]) => {
        const resizedEventPayloadWidth =
          'slotDetails' in resizedEventPayload
            ? resizedEventPayload.slotDetails.width
            : resizedEventPayload.slotGroupDetails.width
        if (resizedEventPayloadWidth > 0) {
          if (isStaticMenuActive) {
            const correction = this.remToPx() * TOGGLE_MENU_BUTTON_WIDTH_REM
            const adjustedWidth = resizedEventPayloadWidth - correction
            this.container.nativeElement.style.width = adjustedWidth + 'px'
            this.container.nativeElement.style.marginLeft = '1rem'
          } else {
            this.container.nativeElement.style.width = resizedEventPayloadWidth + 'px'
            this.container.nativeElement.style.marginLeft = '3px'
          }

          if (resizedEventPayloadWidth < SMALL_LOGO_THRESHOLD_PX && this.currentImageType() !== RefType.LogoSmall) {
            this.currentImageType.set(RefType.LogoSmall)
          } else if (resizedEventPayloadWidth >= SMALL_LOGO_THRESHOLD_PX && this.currentImageType() !== RefType.Logo) {
            this.currentImageType.set(RefType.Logo)
          }
        }
      })
  }

  private remToPx(): number {
    return Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
  }

  private setDefaultWidth() {
    this.container.nativeElement.style.width = DEFAULT_WIDTH_REM - TOGGLE_MENU_BUTTON_WIDTH_REM + 'rem'
  }
}
