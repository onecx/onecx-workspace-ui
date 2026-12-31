import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { TranslateService } from '@ngx-translate/core'
import { of, throwError } from 'rxjs'
import { FileSelectEvent } from 'primeng/fileupload'

import { PortalMessageService } from '@onecx/angular-integration-interface'
import { provideTranslateTestingService } from '@onecx/angular-testing'

import { MenuItemAPIService, MenuSnapshot } from 'src/app/shared/generated'
import { MenuImportComponent } from './menu-import.component'

const menuSnapshot: MenuSnapshot = {
  menu: {
    menuItems: [
      {
        key: 'menu key',
        name: 'menuName'
      }
    ]
  }
}

describe('MenuImportComponent', () => {
  let component: MenuImportComponent
  let fixture: ComponentFixture<MenuImportComponent>

  const msgServiceSpy = jasmine.createSpyObj<PortalMessageService>('PortalMessageService', ['success', 'error'])
  const menuApiServiceSpy = {
    importMenuByWorkspaceName: jasmine.createSpy('importMenuByWorkspaceName').and.returnValue(of({}))
  }

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      imports: [MenuImportComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: '', component: MenuImportComponent }]),
        provideTranslateTestingService({
          de: require('src/assets/i18n/de.json'),
          en: require('src/assets/i18n/en.json')
        })
      ]
    })
    // PortalMessageService and MenuItemAPIService are `providedIn: 'any'`, so TestBed
    // providers do not reliably override them for standalone components - add providers on the component itself.
    TestBed.overrideComponent(MenuImportComponent, {
      add: {
        providers: [
          { provide: PortalMessageService, useValue: msgServiceSpy },
          { provide: MenuItemAPIService, useValue: menuApiServiceSpy }
        ]
      }
    })
    TestBed.compileComponents()

    const translate = TestBed.inject(TranslateService)
    translate.setFallbackLang('en')
  }))

  beforeEach(() => {
    fixture = TestBed.createComponent(MenuImportComponent)
    component = fixture.componentInstance
    // workspaceName is a required input: set it before the first change detection
    fixture.componentRef.setInput('workspaceName', 'wsName')
    fixture.detectChanges()
  })

  it('should create', () => {
    expect(component).toBeTruthy()
  })

  it('should clear menu import onImportMenuClear', () => {
    component.onImportMenuClear()

    expect(component.menuImportError).toBeFalse()
  })

  it('should close import dialog and inform parent component if menu was imported', () => {
    spyOn(component.importEmitter, 'emit')
    spyOn(component.hideDialog, 'emit')

    component.onClose(true)

    expect(component.importEmitter.emit).toHaveBeenCalled()
    expect(component.hideDialog.emit).toHaveBeenCalled()
  })

  it('should close import dialog and not inform parent component if menu was not imported', () => {
    spyOn(component.importEmitter, 'emit')
    spyOn(component.hideDialog, 'emit')

    component.onClose()

    expect(component.importEmitter.emit).not.toHaveBeenCalled()
    expect(component.hideDialog.emit).toHaveBeenCalled()
  })

  it('should prepare menu import from a valid file onImportMenuSelect: success', () => {
    const validJson = JSON.stringify(menuSnapshot)
    const mockFile = new File([validJson], 'test.json', { type: 'application/json' })
    spyOn(mockFile, 'text').and.returnValue(Promise.resolve(validJson))
    const fileList = { 0: mockFile, length: 1, item: () => mockFile }

    component.onImportMenuSelect({ files: fileList } as any as FileSelectEvent)

    expect(component.menuImportError).toBeFalse()
  })

  it('should prepare menu import from a valid file onImportMenuSelect: invalid data', (done) => {
    const validJson = JSON.stringify({ invalid: 'data' })
    const mockFile = new File([validJson], 'test.json', { type: 'application/json' })
    spyOn(mockFile, 'text').and.returnValue(Promise.resolve(validJson))
    const fileList = { 0: mockFile, length: 1, item: () => mockFile }
    spyOn(console, 'error')

    component.onImportMenuSelect({ files: fileList } as any as FileSelectEvent)

    setTimeout(() => {
      expect(component.menuImportError).toBeTrue()
      expect(console.error).toHaveBeenCalledWith('imported menu parse error', Object({ invalid: 'data' }))
      done()
    }, 0)
  })

  it('should prepare menu import from a valid file onImportMenuSelect: not json', (done) => {
    const invalidJson = 'bla'
    const mockFile = new File([invalidJson], 'test.json', { type: 'application/json' })
    spyOn(mockFile, 'text').and.returnValue(Promise.resolve(invalidJson))
    const fileList = { 0: mockFile, length: 1, item: () => mockFile }
    spyOn(console, 'error')

    component.onImportMenuSelect({ files: fileList } as any as FileSelectEvent)

    setTimeout(() => {
      expect(component.menuImportError).toBeTrue()
      expect(console.error).toHaveBeenCalled()
      done()
    }, 0)
  })

  it('should import a menu and close the dialog', () => {
    menuApiServiceSpy.importMenuByWorkspaceName.and.returnValue(of({}))
    spyOn(component.importEmitter, 'emit')
    spyOn(component, 'onClose')
    component['menuItemStructure'] = menuSnapshot

    component.onImportMenuConfirmation()

    expect(component.importEmitter.emit).toHaveBeenCalled()
    expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'DIALOG.MENU.IMPORT.UPLOAD_OK' })
    expect(component.onClose).toHaveBeenCalledWith(true)
  })

  it('should display error if import api call fails', () => {
    const errorResponse = { status: 400, statusText: 'Error on import menu items' }
    menuApiServiceSpy.importMenuByWorkspaceName.and.returnValue(throwError(() => errorResponse))
    spyOn(component.importEmitter, 'emit')
    spyOn(console, 'error')
    component['menuItemStructure'] = menuSnapshot

    component.onImportMenuConfirmation()

    expect(component.importEmitter.emit).toHaveBeenCalled()
    expect(msgServiceSpy.error).toHaveBeenCalledWith({ summaryKey: 'DIALOG.MENU.IMPORT.UPLOAD_NOK' })
    expect(console.error).toHaveBeenCalledWith('importMenuByWorkspaceName', errorResponse)
  })
})
