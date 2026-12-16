import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { provideRouter } from '@angular/router'
import { TranslateService } from '@ngx-translate/core'
import { of, throwError } from 'rxjs'

import { PortalMessageService } from '@onecx/angular-integration-interface'
import { provideTranslateTestingService } from '@onecx/angular-testing'

import { MenuItemAPIService, WorkspaceMenuItem } from 'src/app/shared/generated'
import { MenuDeleteComponent } from './menu-delete.component'

describe('MenuDeleteComponent', () => {
  let component: MenuDeleteComponent
  let fixture: ComponentFixture<MenuDeleteComponent>

  const msgServiceSpy = jasmine.createSpyObj<PortalMessageService>('PortalMessageService', ['success', 'error'])
  const menuApiServiceSpy = {
    deleteMenuItemById: jasmine.createSpy('deleteMenuItemById').and.returnValue(of({}))
  }

  const menuItemOrg: WorkspaceMenuItem = {
    id: 'id1',
    key: 'key',
    name: 'menu name',
    position: 0
  }

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      imports: [MenuDeleteComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAnimations(),
        provideRouter([]),
        provideTranslateTestingService({
          de: require('src/assets/i18n/de.json'),
          en: require('src/assets/i18n/en.json')
        })
      ]
    })
    // PortalMessageService and MenuItemAPIService use `providedIn: 'any'`, which TestBed
    // providers do not reliably override for standalone components - add providers on the component itself.
    TestBed.overrideComponent(MenuDeleteComponent, {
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
    msgServiceSpy.success.calls.reset()
    msgServiceSpy.error.calls.reset()
    menuApiServiceSpy.deleteMenuItemById.calls.reset()
  }))

  beforeEach(() => {
    fixture = TestBed.createComponent(MenuDeleteComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  })

  it('should create', () => {
    expect(component).toBeTruthy()
  })

  describe('Closing dialog', () => {
    it('should emit false when onCloseDialog is called', () => {
      spyOn(component.dataChanged, 'emit')

      component.onCloseDialog()

      expect(component.dataChanged.emit).toHaveBeenCalledWith(false)
    })
  })

  describe('deletion', () => {
    it('should delete menu item', () => {
      menuApiServiceSpy.deleteMenuItemById({ menuItemId: 'id' })
      component.menuItemOrg = menuItemOrg

      component.onMenuDelete()

      expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'ACTIONS.DELETE.MENU.MESSAGE.OK' })
    })

    it('should fall back to empty menu item id when no menuItemOrg is set', () => {
      component.menuItemOrg = undefined

      component.onMenuDelete()

      expect(menuApiServiceSpy.deleteMenuItemById).toHaveBeenCalledWith({ menuItemId: '' })
      expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'ACTIONS.DELETE.MENU.MESSAGE.OK' })
    })

    it('should display error message on delete menu item', () => {
      const errorResponse = { status: 400, statusText: 'Error on deleting a menu item' }
      menuApiServiceSpy.deleteMenuItemById.and.returnValue(throwError(() => errorResponse))
      spyOn(console, 'error')
      component.menuItemOrg = menuItemOrg

      component.onMenuDelete()

      expect(msgServiceSpy.error).toHaveBeenCalledWith({ summaryKey: 'ACTIONS.DELETE.MENU.MESSAGE.NOK' })
      expect(console.error).toHaveBeenCalledWith('deleteMenuItemById', errorResponse)
    })
  })
})
