import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { provideHttpClient } from '@angular/common/http'
import { TranslateService } from '@ngx-translate/core'
import { of, throwError } from 'rxjs'

import { provideTranslateTestingService } from '@onecx/angular-testing'

import { WorkspaceExportComponent } from './workspace-export.component'

describe('WorkspaceExportComponent', () => {
  // The error-path test below triggers an intentional console.error log in the component.
  // spyOn(console, 'error') does NOT keep it out of the karma console: the log is
  // re-emitted through the original console.error after the spec ended. Replace
  // console.error for the whole suite and assert against the captured calls instead.
  let consoleErrors: unknown[][] = []
  const realConsoleError = console.error
  beforeAll(() => {
    console.error = (...args: unknown[]) => consoleErrors.push(args)
  })
  afterAll(() => {
    console.error = realConsoleError
  })

  /** true if the captured console errors contain [key, err] */
  function hasConsoleError(key: string, err: unknown): boolean {
    return consoleErrors.some((a) => a[0] === key && a[1] === err)
  }
  let component: WorkspaceExportComponent
  let fixture: ComponentFixture<WorkspaceExportComponent>
  /** set an input signal after the fixture was created */
  function setInput(name: string, value: unknown): void {
    fixture.componentRef.setInput(name, value)
  }

  // Both WorkspaceAPIService and PortalMessageService are providedIn 'any', so the component
  // injects its own instances and root-level providers would be shadowed - spy on the actual
  // instances the component holds.
  let msgServiceSpy: { success: jasmine.Spy; error: jasmine.Spy }
  let apiServiceSpy: { exportWorkspaces: jasmine.Spy }

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      imports: [WorkspaceExportComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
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
    consoleErrors = []
    fixture = TestBed.createComponent(WorkspaceExportComponent)
    component = fixture.componentInstance
    setInput('workspace', {
      name: 'name',
      displayName: 'name',
      theme: 'theme',
      baseUrl: '/some/base/url',
      id: 'id'
    })
    fixture.detectChanges()

    msgServiceSpy = {
      success: spyOn(component['msgService'], 'success'),
      error: spyOn(component['msgService'], 'error')
    }
    apiServiceSpy = {
      exportWorkspaces: spyOn(component['workspaceApi'], 'exportWorkspaces')
    }
    // default return value - overridden per-test where needed
    apiServiceSpy.exportWorkspaces.and.returnValue(of({}))
  })

  it('should create', () => {
    expect(component).toBeTruthy()
  })

  describe('onConfirmExportWorkspace', () => {
    it('should export a workspace', () => {
      apiServiceSpy.exportWorkspaces.and.returnValue(of({}))
      component.exportMenu = true
      component.onConfirmExportWorkspace()

      expect(apiServiceSpy.exportWorkspaces).toHaveBeenCalled()
    })

    it('should enter error branch if exportWorkspaces call fails', () => {
      const errorResponse = { status: 400, statusText: 'Error on import menu items' }
      apiServiceSpy.exportWorkspaces.and.returnValue(throwError(() => errorResponse))

      component.onConfirmExportWorkspace()

      expect(msgServiceSpy.error).toHaveBeenCalledWith({ summaryKey: 'ACTIONS.EXPORT.MESSAGE.NOK' })
      expect(hasConsoleError('exportWorkspaces', errorResponse)).toBeTrue()
    })
  })

  it('should close the dialog', () => {
    spyOn(component.workspaceExportVisibleChange, 'emit')

    component.onClose()

    expect(component.workspaceExportVisibleChange.emit).toHaveBeenCalledWith(false)
  })
})
