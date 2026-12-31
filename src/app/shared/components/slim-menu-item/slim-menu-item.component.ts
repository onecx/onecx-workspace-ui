import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { NgTemplateOutlet } from '@angular/common'
import { RouterModule } from '@angular/router'

import { RippleModule } from 'primeng/ripple'
import { TooltipModule } from 'primeng/tooltip'

import { SlimMenuMode } from 'src/app/shared/model/slim-menu-mode'
import { ItemType, SlimMenuItem } from 'src/app/shared/model/slim-menu-item'

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'li[app-slim-menu-item]',
  templateUrl: './slim-menu-item.component.html',
  styleUrls: ['./slim-menu-item.component.scss'],
  standalone: true,
  imports: [NgTemplateOutlet, RouterModule, TooltipModule, RippleModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'ocx-menu-item-slim flex flex-column align-items-center justify-content-center',
    '[class.ocx-menu-item-slim-active]': 'item()?.active',
    '[class.ocx-menu-item-slim-plus]': 'activeMode() === SlimMenuMode.SLIM_PLUS',
    '[id]': 'id()'
  }
})
export class SlimMenuItemComponent {
  public ItemType = ItemType
  public SlimMenuMode = SlimMenuMode
  public wsRegExp = /\s/g

  readonly id = input<string>('ws_slim_menu_item_')
  readonly item = input<SlimMenuItem>()
  readonly index = input<number>(0)
  readonly activeMode = input<SlimMenuMode>(SlimMenuMode.INACTIVE)
}
