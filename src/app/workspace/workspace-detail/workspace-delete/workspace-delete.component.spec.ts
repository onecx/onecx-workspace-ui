import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing'
import { TranslateService } from '@ngx-translate/core'

import { provideTranslateTestingService } from '@onecx/angular-testing'

import { Workspace } from 'src/app/shared/generated'
import { WorkspaceDeleteComponent } from './workspace-delete.component'

describe('WorkspaceDeleteComponent', () => {
  let component: WorkspaceDeleteComponent
  let fixture: ComponentFixture<WorkspaceDeleteComponent>
  /** set an input signal after the fixture was created */
  function setInput(name: string, value: unknown): void {
    fixture.componentRef.setInput(name, value)
  }

  const workspace: Workspace = {
    name: 'name',
    displayName: 'displayName',
    theme: 'theme',
    baseUrl: '/some/base/url',
    id: 'id'
  }

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      imports: [WorkspaceDeleteComponent],
      providers: [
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
    fixture = TestBed.createComponent(WorkspaceDeleteComponent)
    component = fixture.componentInstance
    setInput('workspace', workspace)
    fixture.detectChanges()
  })

  it('should create', () => {
    expect(component).toBeTruthy()
  })

  it('should close the dialog', () => {
    spyOn(component.workspaceDeleteVisibleChange, 'emit')

    component.onClose()

    expect(component.workspaceDeleteVisibleChange.emit).toHaveBeenCalledWith(false)
  })

  it('should emit confirmDelete on onConfirmDeleteWorkspace', () => {
    spyOn(component.confirmDelete, 'emit')

    component.onConfirmDeleteWorkspace()

    expect(component.confirmDelete.emit).toHaveBeenCalled()
  })
})
