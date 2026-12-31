import { ChangeDetectionStrategy, Component, inject, OnChanges, input } from '@angular/core'
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms'
import { TranslateModule } from '@ngx-translate/core'

import { FloatLabelModule } from 'primeng/floatlabel'
import { InputTextModule } from 'primeng/inputtext'
import { TooltipModule } from 'primeng/tooltip'

import { PortalMessageService } from '@onecx/angular-integration-interface'

import { Workspace } from 'src/app/shared/generated'

@Component({
  selector: 'app-workspace-contact',
  standalone: true,
  imports: [ReactiveFormsModule, TranslateModule, FloatLabelModule, InputTextModule, TooltipModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './workspace-contact.component.html'
})
export class WorkspaceContactComponent implements OnChanges {
  private readonly msgService = inject(PortalMessageService)

  readonly workspace = input<Workspace>()
  readonly editMode = input(false)

  public contactForm: FormGroup

  constructor() {
    this.contactForm = new FormGroup({
      companyName: new FormControl(null, [Validators.maxLength(255)]),
      phoneNumber: new FormControl(null, [Validators.maxLength(255)]),
      country: new FormControl(null, [Validators.maxLength(255)]),
      city: new FormControl(null, [Validators.maxLength(255)]),
      postalCode: new FormControl(null, [Validators.maxLength(255)]),
      street: new FormControl(null, [Validators.maxLength(255)]),
      streetNo: new FormControl(null, [Validators.maxLength(255)])
    })
  }

  public ngOnChanges(): void {
    this.fillForm()
    if (this.editMode()) {
      this.contactForm.enable()
    } else {
      this.contactForm.disable()
    }
  }

  private fillForm(): void {
    const workspace = this.workspace()
    if (workspace) {
      for (const key of Object.keys(this.contactForm.controls)) {
        if (['street', 'streetNo', 'city', 'postalCode', 'country'].includes(key) && workspace?.address) {
          this.contactForm.controls[key].setValue((workspace?.address as any)[key])
        } else if ((workspace as any)[key]) {
          this.contactForm.controls[key].setValue((workspace as any)[key])
        }
      }
    }
  }

  // returns the form values to be merged into the workspace, the input stays untouched
  public onSave(): Partial<Workspace> | undefined {
    if (!this.workspace()) return undefined
    if (this.contactForm.valid) return this.getFormData()
    this.msgService.error({ summaryKey: 'VALIDATION.FORM_INVALID' })
    return undefined
  }

  // read form values
  private getFormData(): Partial<Workspace> {
    const data: any = {
      address: {}
    }
    Object.keys(this.contactForm.controls).forEach((key) => {
      const val = this.contactForm.value[key] ?? '' // to clear the data: server needs a value
      if (['street', 'streetNo', 'city', 'postalCode', 'country'].includes(key)) data.address[key] = val
      else data[key] = val
    })
    return data
  }
}
