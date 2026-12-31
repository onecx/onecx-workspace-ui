import { ChangeDetectionStrategy, Component, EventEmitter, inject, Output, input } from '@angular/core'
import { TranslateModule } from '@ngx-translate/core'

import { ButtonModule } from 'primeng/button'
import { DialogModule } from 'primeng/dialog'
import { TooltipModule } from 'primeng/tooltip'

import { PortalMessageService } from '@onecx/angular-integration-interface'

import { MenuItemAPIService, WorkspaceMenuItem } from 'src/app/shared/generated'

@Component({
  selector: 'app-menu-delete',
  standalone: true,
  imports: [ButtonModule, DialogModule, TooltipModule, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './menu-delete.component.html',
  styleUrls: ['./menu-delete.component.scss']
})
export class MenuDeleteComponent {
  private readonly menuApi = inject(MenuItemAPIService)
  private readonly msgService = inject(PortalMessageService)

  public readonly menuItemOrg = input<WorkspaceMenuItem>()
  public readonly displayDialog = input(false)
  @Output() public displayDialogChange = new EventEmitter<boolean>()
  @Output() public dataChanged = new EventEmitter<boolean>()

  /**
   * CLOSE
   */
  public onCloseDialog(): void {
    this.dataChanged.emit(false)
  }

  /**
   * DELETE
   */
  public onMenuDelete(): void {
    this.menuApi.deleteMenuItemById({ menuItemId: this.menuItemOrg()?.id ?? '' }).subscribe({
      next: () => {
        this.msgService.success({ summaryKey: 'ACTIONS.DELETE.MENU.MESSAGE.OK' })
        this.dataChanged.emit(true)
      },
      error: (err) => {
        this.msgService.error({ summaryKey: 'ACTIONS.DELETE.MENU.MESSAGE.NOK' })
        console.error('deleteMenuItemById', err)
      }
    })
  }
}
