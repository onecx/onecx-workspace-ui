import { Component, EventEmitter, inject, Output, OnChanges, ChangeDetectionStrategy, input } from '@angular/core'
import { DatePipe } from '@angular/common'
import { FormGroup, FormControl, ReactiveFormsModule, Validators } from '@angular/forms'
import { TranslateModule, TranslateService } from '@ngx-translate/core'

import { ButtonModule } from 'primeng/button'
import { DialogModule } from 'primeng/dialog'
import { FloatLabelModule } from 'primeng/floatlabel'
import { InputTextModule } from 'primeng/inputtext'
import { MessageModule } from 'primeng/message'
import { TabsModule } from 'primeng/tabs'
import { TooltipModule } from 'primeng/tooltip'

import { PortalMessageService, UserService } from '@onecx/angular-integration-interface'

import {
  CreateWorkspaceRoleRequest,
  UpdateWorkspaceRoleRequest,
  WorkspaceRolesAPIService,
  Workspace
} from 'src/app/shared/generated'
import { ChangeMode, Role } from '../workspace-roles/workspace-roles.component'

@Component({
  selector: 'app-workspace-role-detail',
  standalone: true,
  imports: [
    DatePipe,
    ButtonModule,
    DialogModule,
    FloatLabelModule,
    InputTextModule,
    MessageModule,
    ReactiveFormsModule,
    TabsModule,
    TooltipModule,
    TranslateModule
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './workspace-role-detail.component.html'
})
export class WorkspaceRoleDetailComponent implements OnChanges {
  private readonly wRoleApi = inject(WorkspaceRolesAPIService)
  private readonly user = inject(UserService)
  private readonly translate = inject(TranslateService)
  private readonly msgService = inject(PortalMessageService)

  readonly workspace = input.required<Workspace | undefined>()
  readonly role = input<Role>()
  readonly roles = input<Role[]>([])
  readonly changeMode = input<ChangeMode>('VIEW')
  readonly displayDialog = input(false)
  @Output() dataChanged: EventEmitter<boolean> = new EventEmitter()

  public dateFormat = 'M/d/yy, hh:mm:ss a'
  public formGroupRole: FormGroup

  constructor() {
    this.dateFormat = this.user.lang$.getValue() === 'de' ? 'dd.MM.yyyy HH:mm:ss' : 'M/d/yy, hh:mm:ss a'
    this.formGroupRole = new FormGroup({
      id: new FormControl(null),
      name: new FormControl(null, [Validators.required, Validators.minLength(2), Validators.maxLength(100)]),
      description: new FormControl(null)
    })
  }

  public ngOnChanges(): void {
    this.formGroupRole.reset()
    const role = this.role()
    if (role) {
      this.formGroupRole.controls['name'].patchValue(role.name)
      this.formGroupRole.controls['description'].patchValue(role.description)
      if (this.changeMode() === 'VIEW') {
        this.formGroupRole.disable()
      } else {
        this.formGroupRole.enable()
      }
    }
  }

  public onClose(): void {
    this.dataChanged.emit(false)
  }

  /**
   * Save a ROLE
   */
  public onSaveRole(): void {
    if (!this.formGroupRole.valid) {
      console.info('form invalid')
      return
    }
    let roleExists = false
    const changeMode = this.changeMode()
    if (this.roles().length > 0) {
      // 1. check name existence
      let roles = this.roles().filter((r) => r.name === this.formGroupRole.controls['name'].value)
      // 2. filter the current role
      if (changeMode === 'EDIT') roles = roles.filter((r) => r.id !== this.role()?.id)
      roleExists = roles.length > 0
    }
    if (roleExists) {
      this.msgService.error({
        summaryKey: 'ACTIONS.' + changeMode + '.ROLE',
        detailKey: 'ACTIONS.' + changeMode + '.MESSAGE.ROLE_ALREADY_EXISTS'
      })
      return
    }
    if (changeMode === 'CREATE') {
      const role = {
        name: this.formGroupRole.controls['name'].value,
        description: this.formGroupRole.controls['description'].value
      } as CreateWorkspaceRoleRequest
      this.wRoleApi
        .createWorkspaceRole({
          createWorkspaceRoleRequest: {
            workspaceId: this.workspace()?.id ?? '',
            name: role.name,
            description: role.description
          }
        })
        .subscribe({
          next: (data) => {
            this.msgService.success({ summaryKey: 'ACTIONS.CREATE.ROLE_OK' })
            this.dataChanged.emit(true)
          },
          error: (err) => {
            this.msgService.error({ summaryKey: 'ACTIONS.CREATE.ROLE_NOK' })
            console.error('createWorkspaceRole', err)
          }
        })
    } else {
      const roleValue = this.role()
      const roleNameChanged = this.formGroupRole.controls['name'].value !== roleValue?.name
      const role = {
        modificationCount: roleValue?.modificationCount,
        name: this.formGroupRole.controls['name'].value,
        description: this.formGroupRole.controls['description'].value
      } as UpdateWorkspaceRoleRequest
      this.wRoleApi.updateWorkspaceRole({ id: roleValue?.id ?? '', updateWorkspaceRoleRequest: role }).subscribe({
        next: () => {
          this.msgService.success({ summaryKey: 'ACTIONS.EDIT.ROLE_OK' })
          this.dataChanged.emit(roleNameChanged)
        },
        error: (err) => {
          this.msgService.error({ summaryKey: 'ACTIONS.EDIT.ROLE_NOK' })
          console.error('updateWorkspaceRole', err)
        }
      })
    }
  }
}
