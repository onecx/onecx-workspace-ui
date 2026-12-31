import { DatePipe } from '@angular/common'
import { ChangeDetectionStrategy, Component, OnChanges, input } from '@angular/core'
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms'
import { TranslateModule } from '@ngx-translate/core'

import { CheckboxModule } from 'primeng/checkbox'
import { FloatLabelModule } from 'primeng/floatlabel'
import { InputTextModule } from 'primeng/inputtext'
import { TooltipModule } from 'primeng/tooltip'

import { Workspace } from 'src/app/shared/generated'

export type WorkspaceInternFormControls = {
  operator: FormControl<boolean | null>
  mandatory: FormControl<boolean | null>
  disabled: FormControl<boolean | null>
}
@Component({
  selector: 'app-workspace-intern',
  standalone: true,
  imports: [
    DatePipe,
    CheckboxModule,
    FloatLabelModule,
    InputTextModule,
    ReactiveFormsModule,
    TooltipModule,
    TranslateModule
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './workspace-intern.component.html'
})
export class WorkspaceInternComponent implements OnChanges {
  readonly workspace = input<Workspace>()
  readonly editMode = input(false)
  readonly dateFormat = input('M/d/yy, hh:mm:ss a')

  public formGroup = new FormGroup<WorkspaceInternFormControls>({
    operator: new FormControl<boolean | null>(false),
    mandatory: new FormControl<boolean | null>(false),
    disabled: new FormControl<boolean | null>(false)
  })

  public ngOnChanges(): void {
    this.setFormData()
    this.formGroup.disable()
    if (this.editMode()) {
      this.formGroup.controls['mandatory'].enable()
      this.formGroup.controls['disabled'].enable()
    }
  }

  private setFormData(): void {
    const workspace = this.workspace()
    if (workspace) {
      this.formGroup.get('operator')?.setValue(workspace.operator ?? false)
      this.formGroup.get('mandatory')?.setValue(workspace.mandatory ?? false)
      this.formGroup.get('disabled')?.setValue(workspace.disabled ?? false)
    }
  }

  // returns the form values to be merged into the workspace, the input stays untouched
  public onSave(): Partial<Workspace> | undefined {
    if (!this.workspace() || !this.formGroup.valid) return undefined
    return {
      mandatory: this.formGroup.get('mandatory')?.value ?? false,
      disabled: this.formGroup.get('disabled')?.value ?? false
    }
  }
}
