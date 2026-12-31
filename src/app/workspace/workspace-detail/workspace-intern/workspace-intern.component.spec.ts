import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing'
import { TranslateService } from '@ngx-translate/core'

import { provideTranslateTestingService } from '@onecx/angular-testing'

import { WorkspaceInternComponent } from './workspace-intern.component'

const workspace = {
  id: 'id',
  operator: true,
  mandatory: false,
  disabled: false,
  name: 'name',
  displayName: 'name',
  theme: 'theme',
  baseUrl: '/some/base/url'
}

describe('WorkspaceInternComponent', () => {
  let component: WorkspaceInternComponent
  let fixture: ComponentFixture<WorkspaceInternComponent>
  /** set an input signal after the fixture was created */
  function setInput(name: string, value: unknown): void {
    fixture.componentRef.setInput(name, value)
  }

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      imports: [WorkspaceInternComponent],
      providers: [
        provideHttpClientTesting(),
        provideHttpClient(),
        provideTranslateTestingService({
          de: require('src/assets/i18n/de.json'),
          en: require('src/assets/i18n/en.json')
        })
      ]
    }).compileComponents()

    const translate = TestBed.inject(TranslateService)
    translate.setFallbackLang('en')
  }))

  beforeEach(() => {
    fixture = TestBed.createComponent(WorkspaceInternComponent)
    component = fixture.componentInstance
    setInput('workspace', workspace)
    fixture.detectChanges()
  })

  it('should create', () => {
    expect(component).toBeTruthy()
  })

  describe('ngOnChanges', () => {
    it('should disable form and filled', () => {
      setInput('editMode', false)

      component.ngOnChanges()

      expect(component.formGroup.enabled).toBeFalse()
      expect(component.formGroup.controls['operator'].value).toBeTrue()
      expect(component.formGroup.controls['mandatory'].value).toBeFalse()
    })
    it('should enable form and filled', () => {
      setInput('editMode', true)

      component.ngOnChanges()

      expect(component.formGroup.enabled).toBeTrue()
      expect(component.formGroup.controls['operator'].value).toBeTrue()
      expect(component.formGroup.controls['mandatory'].value).toBeFalse()
    })
    it('should not overwrite form values when workspace is undefined', () => {
      component.formGroup.get('operator')?.setValue(true)
      setInput('workspace', undefined)

      component.ngOnChanges()

      expect(component.formGroup.controls['operator'].value).toBeTrue()
    })
    it('should default missing workspace fields to false', () => {
      // a workspace without operator/mandatory/disabled exercises the `?? false` fallbacks in setFormData
      component.formGroup.get('operator')?.setValue(true)
      component.formGroup.get('mandatory')?.setValue(true)
      component.formGroup.get('disabled')?.setValue(true)
      setInput('workspace', { id: 'id', name: 'name', displayName: 'name' })

      component.ngOnChanges()

      expect(component.formGroup.controls['operator'].value).toBeFalse()
      expect(component.formGroup.controls['mandatory'].value).toBeFalse()
      expect(component.formGroup.controls['disabled'].value).toBeFalse()
    })
  })

  describe('save', () => {
    it('should return workspace copy filled from form', () => {
      setInput('editMode', true)
      component.ngOnChanges()
      component.formGroup.setValue({
        operator: true,
        mandatory: true,
        disabled: true
      })
      const original = { ...component.workspace() }

      const result = component.onSave()

      expect(component.formGroup.valid).toBeTrue()
      expect(result?.mandatory).toBeTrue()
      expect(result?.disabled).toBeTrue()
      const workspaceValue = component.workspace()
      expect(workspaceValue?.mandatory).toBe(original.mandatory)
      expect(workspaceValue?.disabled).toBe(original.disabled)
      // onSave returns the values for the parent to merge; the editMode input is
      // read-only now and is re-bound by the parent after the save
    })
    it('should default null form values to false on save', () => {
      // null control values exercise the `?? false` fallbacks in onSave;
      // enable the controls first (ngOnChanges disables them when not in edit mode)
      setInput('editMode', true)
      setInput('workspace', { id: 'id', name: 'name', displayName: 'name' })
      component.ngOnChanges()
      component.formGroup.setValue({ operator: null, mandatory: null, disabled: null })

      const result = component.onSave()

      expect(result?.mandatory).toBeFalse()
      expect(result?.disabled).toBeFalse()
    })
    it('should return undefined when workspace is undefined', () => {
      setInput('workspace', undefined)

      expect(component.onSave()).toBeUndefined()
    })
  })
})
