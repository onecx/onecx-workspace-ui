import { Component, EventEmitter, inject, Output, OnInit, ChangeDetectionStrategy, input } from '@angular/core'
import { FormsModule } from '@angular/forms'
import { TranslateModule } from '@ngx-translate/core'

import { CheckboxModule } from 'primeng/checkbox'
import { FloatLabelModule } from 'primeng/floatlabel'
import { InputTextModule } from 'primeng/inputtext'
import { MessageModule } from 'primeng/message'
import { TooltipModule } from 'primeng/tooltip'

import { WorkspaceAPIService, SearchWorkspacesResponse, WorkspaceAbstract } from 'src/app/shared/generated'
import { ImportWorkspace } from '../workspace-import.component'

@Component({
  selector: 'app-import-confirm',
  standalone: true,
  imports: [
    CheckboxModule,
    FloatLabelModule,
    FormsModule,
    InputTextModule,
    MessageModule,
    TooltipModule,
    TranslateModule
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './confirm.component.html'
})
export class ConfirmComponent implements OnInit {
  private readonly workspaceApi = inject(WorkspaceAPIService)

  public readonly importWorkspace = input<ImportWorkspace>()
  public readonly importResponse = input<object>()

  @Output() public isLoading = new EventEmitter<boolean>(true)
  @Output() public isFormValide = new EventEmitter<boolean>()

  private workspaces: WorkspaceAbstract[] | undefined = undefined
  public workspaceNameExists = false
  public baseUrlExists = false
  public baseUrlIsMissing = false

  public workspaceName?: string
  public displayName?: string
  public themeName?: string
  public baseUrl?: string
  public mandatory?: boolean

  public ngOnInit(): void {
    const importWorkspace = this.importWorkspace()
    if (importWorkspace) {
      this.workspaceName = importWorkspace?.name
      this.displayName = importWorkspace?.displayName
      this.themeName = importWorkspace?.theme
      this.mandatory = importWorkspace?.mandatory
      this.baseUrl = importWorkspace?.baseUrl
      this.baseUrlIsMissing = this.baseUrl === undefined || this.baseUrl.length === 0
      this.fetchWorkspace()
    }
  }

  private fetchWorkspace(): void {
    this.workspaceApi.searchWorkspaces({ searchWorkspacesRequest: {} }).subscribe((value: SearchWorkspacesResponse) => {
      this.workspaces = value.stream
      this.checkWorkspaceUniqueness()
      this.isLoading.emit(false)
    })
  }

  public checkWorkspaceUniqueness(): void {
    this.workspaceNameExists = false
    this.baseUrlExists = false
    if (this.workspaces) {
      for (const { displayName, name, baseUrl } of this.workspaces) {
        if (this.workspaceName?.toLocaleLowerCase() === name.toLocaleLowerCase() || this.displayName === displayName) {
          this.workspaceNameExists = true
          this.isFormValide.emit(false)
        }
        if (!this.baseUrlIsMissing && baseUrl?.toLocaleLowerCase() === this.baseUrl?.toLocaleLowerCase()) {
          this.baseUrlExists = true
          this.isFormValide.emit(false)
        }
      }
    }
  }
}
