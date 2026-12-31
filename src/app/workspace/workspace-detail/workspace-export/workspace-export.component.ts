import { ChangeDetectionStrategy, Component, EventEmitter, inject, Output, input } from '@angular/core'
import { FormsModule } from '@angular/forms'
import { TranslateModule, TranslateService } from '@ngx-translate/core'
import FileSaver from 'file-saver'

import { ButtonModule } from 'primeng/button'
import { CheckboxModule } from 'primeng/checkbox'
import { DialogModule } from 'primeng/dialog'
import { TooltipModule } from 'primeng/tooltip'

import { Workspace, WorkspaceAPIService } from 'src/app/shared/generated'
import { PortalMessageService } from '@onecx/angular-integration-interface'
import { Utils } from 'src/app/shared/utils'

@Component({
  selector: 'app-workspace-export',
  standalone: true,
  imports: [TranslateModule, FormsModule, DialogModule, CheckboxModule, ButtonModule, TooltipModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './workspace-export.component.html'
})
export class WorkspaceExportComponent {
  private readonly translate = inject(TranslateService)
  private readonly workspaceApi = inject(WorkspaceAPIService)
  private readonly msgService = inject(PortalMessageService)

  readonly workspace = input.required<Workspace>()
  readonly workspaceExportVisible = input(false)
  @Output() workspaceExportVisibleChange = new EventEmitter<boolean>()

  public exportMenu = true

  public onConfirmExportWorkspace() {
    this.workspaceApi
      .exportWorkspaces({
        exportWorkspacesRequest: { includeMenus: this.exportMenu, names: [this.workspace().name] }
      })
      .subscribe({
        next: (snapshot) => {
          const workspaceJson = JSON.stringify(snapshot, null, 2)
          FileSaver.saveAs(
            new Blob([workspaceJson], { type: 'text/json' }),
            `onecx-workspace_${this.workspace()?.name}_${Utils.getCurrentDateTime()}.json`
          )
        },
        error: (err) => {
          this.msgService.error({ summaryKey: 'ACTIONS.EXPORT.MESSAGE.NOK' })
          console.error('exportWorkspaces', err)
        }
      })
    this.workspaceExportVisibleChange.emit(false)
  }

  public onClose() {
    this.workspaceExportVisibleChange.emit(false)
  }
}
