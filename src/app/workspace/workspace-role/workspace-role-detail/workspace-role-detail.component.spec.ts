import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing'
import { TranslateService } from '@ngx-translate/core'
import { BehaviorSubject, of, throwError } from 'rxjs'

import { PortalMessageService, UserService } from '@onecx/angular-integration-interface'
import { provideTranslateTestingService } from '@onecx/angular-testing'

import { Workspace, WorkspaceRolesAPIService } from 'src/app/shared/generated'
import { WorkspaceRoleDetailComponent } from './workspace-role-detail.component'
import { Role } from '../workspace-roles/workspace-roles.component'

const workspace: Workspace = {
  id: 'id',
  name: 'name',
  theme: 'theme',
  baseUrl: '/some/base/url',
  displayName: 'name'
}

const wRole: Role = {
  name: 'role name',
  id: 'role id',
  description: 'role descr',
  isWorkspaceRole: false,
  isIamRole: false,
  origin: ['WORKSPACE']
}

describe('WorkspaceRoleDetailComponent', () => {
  let component: WorkspaceRoleDetailComponent
  let fixture: ComponentFixture<WorkspaceRoleDetailComponent>

  function initializeComponent(): void {
    fixture = TestBed.createComponent(WorkspaceRoleDetailComponent)
    component = fixture.componentInstance
    fixture.componentRef.setInput('workspace', workspace)
    fixture.detectChanges()
  }

  const msgServiceSpy = jasmine.createSpyObj<PortalMessageService>('PortalMessageService', ['success', 'error'])
  const wRoleServiceSpy = {
    createWorkspaceRole: jasmine.createSpy('createWorkspaceRole').and.returnValue(of({})),
    updateWorkspaceRole: jasmine.createSpy('updateWorkspaceRole').and.returnValue(of({}))
  }
  const mockUserService = {
    lang$: new BehaviorSubject<string>('de'),
    getPermission: jasmine.createSpy('getPermission').and.returnValue(Promise.resolve(true)),
    hasPermission: jasmine.createSpy('hasPermission').and.callFake((permission) => {
      return ['WORKSPACE_ROLE#EDIT'].includes(permission)
    })
  }

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      imports: [WorkspaceRoleDetailComponent],
      providers: [
        provideTranslateTestingService({}),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTranslateTestingService({
          de: require('src/assets/i18n/de.json'),
          en: require('src/assets/i18n/en.json')
        })
      ]
    })
      .overrideComponent(WorkspaceRoleDetailComponent, {
        add: {
          providers: [
            { provide: UserService, useValue: mockUserService },
            { provide: PortalMessageService, useValue: msgServiceSpy },
            { provide: WorkspaceRolesAPIService, useValue: wRoleServiceSpy }
          ]
        }
      })
      .compileComponents()

    const translate = TestBed.inject(TranslateService)
    translate.setFallbackLang('en')
    msgServiceSpy.success.calls.reset()
    msgServiceSpy.error.calls.reset()
  }))

  beforeEach(() => {
    initializeComponent()
    // reset
    wRoleServiceSpy.createWorkspaceRole.calls.reset()
    wRoleServiceSpy.updateWorkspaceRole.calls.reset()
    msgServiceSpy.success.calls.reset()
    msgServiceSpy.error.calls.reset()
  })

  it('should create', () => {
    expect(component).toBeTruthy()
  })

  it('fill formGroup fields with role values and disable it in VIEW mode', () => {
    fixture.componentRef.setInput('changeMode', 'VIEW')
    fixture.componentRef.setInput('role', wRole)

    component.ngOnChanges()

    expect(component.formGroupRole.controls['name'].value).toBe(wRole.name)
    expect(component.formGroupRole.controls['description'].value).toBe(wRole.description)
    expect(component.formGroupRole.disabled).toBeTrue()
  })

  it('fill formGroup fields with role values and disable it in EDIT mode', () => {
    fixture.componentRef.setInput('changeMode', 'EDIT')
    fixture.componentRef.setInput('role', wRole)

    component.ngOnChanges()

    expect(component.formGroupRole.controls['name'].value).toBe(wRole.name)
    expect(component.formGroupRole.controls['description'].value).toBe(wRole.description)
    expect(component.formGroupRole.enabled).toBeTrue()
  })

  it('should emit dataChanged emit event onClose', () => {
    spyOn(component.dataChanged, 'emit')

    component.onClose()

    expect(component.dataChanged.emit).toHaveBeenCalledWith(false)
  })

  it('should not proceed onSaveRole if form is invalid', () => {
    component.formGroupRole = { valid: false } as any
    spyOn(console, 'info')

    component.onSaveRole()

    expect(console.info).toHaveBeenCalledWith('form invalid')
  })

  it('should not create role onSaveRole if a role with same name already exists', () => {
    component.formGroupRole = {
      valid: true,
      controls: {
        id: { value: 'role id' },
        name: { value: 'role name' }
      }
    } as any
    fixture.componentRef.setInput('roles', [wRole])
    fixture.componentRef.setInput('changeMode', 'CREATE')
    fixture.componentRef.setInput('role', {
      name: 'role name',
      isWorkspaceRole: false,
      isIamRole: false,
      origin: ['WORKSPACE']
    })

    component.onSaveRole()

    expect(msgServiceSpy.error).toHaveBeenCalled()
  })

  it('should not update role onSaveRole if a role with same name already exists', () => {
    component.formGroupRole = {
      valid: true,
      controls: {
        id: { value: 'role id 1' },
        name: { value: 'role name' },
        description: { value: 'role description' }
      }
    } as any
    fixture.componentRef.setInput('roles', [wRole])
    fixture.componentRef.setInput('changeMode', 'EDIT')
    fixture.componentRef.setInput('role', {
      id: 'role id 2',
      name: 'role name',
      description: 'role descr',
      isWorkspaceRole: false,
      isIamRole: false,
      origin: ['WORKSPACE']
    })

    component.onSaveRole()

    expect(msgServiceSpy.error).toHaveBeenCalled()
  })

  it('should create a new role successfully', () => {
    component.formGroupRole = {
      valid: true,
      controls: {
        name: { value: 'new role name' },
        description: { value: 'new description' }
      }
    } as any
    fixture.componentRef.setInput('roles', [])
    fixture.componentRef.setInput('changeMode', 'CREATE')

    component.onSaveRole()

    expect(wRoleServiceSpy.createWorkspaceRole).toHaveBeenCalled()
    expect(msgServiceSpy.success).toHaveBeenCalled()
  })

  it('should create a new role successfully: no ws id', () => {
    component.formGroupRole = {
      valid: true,
      controls: {
        name: { value: 'new role name' },
        description: { value: 'new description' }
      }
    } as any
    fixture.componentRef.setInput('roles', [])
    fixture.componentRef.setInput('changeMode', 'CREATE')
    fixture.componentRef.setInput('workspace', {
      name: 'name',
      displayName: 'name',
      theme: 'theme',
      baseUrl: '/some/base/url'
    })

    component.onSaveRole()

    expect(wRoleServiceSpy.createWorkspaceRole).toHaveBeenCalled()
    expect(msgServiceSpy.success).toHaveBeenCalled()
  })

  it('should display error if create role fails', () => {
    const errorResponse = { status: 400, statusText: 'error on creating a role' }
    wRoleServiceSpy.createWorkspaceRole.and.returnValue(throwError(() => errorResponse))
    spyOn(console, 'error')
    component.formGroupRole = {
      valid: true,
      controls: {
        name: { value: 'new role name' },
        description: { value: 'new description' }
      }
    } as any
    fixture.componentRef.setInput('roles', [])
    fixture.componentRef.setInput('changeMode', 'CREATE')

    component.onSaveRole()

    expect(wRoleServiceSpy.createWorkspaceRole).toHaveBeenCalled()
    expect(console.error).toHaveBeenCalledWith('createWorkspaceRole', errorResponse)
    expect(msgServiceSpy.error).toHaveBeenCalledWith({ summaryKey: 'ACTIONS.CREATE.ROLE_NOK' })
  })

  it('should update the role successfully', () => {
    component.formGroupRole = {
      valid: true,
      controls: {
        name: { value: 'updated role name' },
        description: { value: 'updated description' }
      }
    } as any
    fixture.componentRef.setInput('roles', [wRole])
    fixture.componentRef.setInput('role', { ...wRole, id: 'role id' })
    fixture.componentRef.setInput('changeMode', 'EDIT')

    component.onSaveRole()

    expect(wRoleServiceSpy.updateWorkspaceRole).toHaveBeenCalled()
    expect(msgServiceSpy.success).toHaveBeenCalled()
  })

  it('should update the role successfully: no role id', () => {
    component.formGroupRole = {
      valid: true,
      controls: {
        name: { value: 'updated role name' },
        description: { value: 'updated description' }
      }
    } as any
    fixture.componentRef.setInput('roles', [wRole])
    fixture.componentRef.setInput('role', { ...wRole, id: 'role id' })
    fixture.componentRef.setInput('changeMode', 'EDIT')
    fixture.componentRef.setInput('role', {
      name: 'name',
      description: 'role descr',
      isWorkspaceRole: false,
      isIamRole: false,
      origin: ['WORKSPACE']
    })

    component.onSaveRole()

    expect(wRoleServiceSpy.updateWorkspaceRole).toHaveBeenCalled()
    expect(msgServiceSpy.success).toHaveBeenCalled()
  })

  it('should update the role successfully', () => {
    const errorResponse = { status: 400, statusText: 'error on updating a role' }
    wRoleServiceSpy.updateWorkspaceRole.and.returnValue(throwError(() => errorResponse))
    spyOn(console, 'error')
    component.formGroupRole = {
      valid: true,
      controls: {
        name: { value: 'updated role name' },
        description: { value: 'updated description' }
      }
    } as any
    fixture.componentRef.setInput('roles', [wRole])
    fixture.componentRef.setInput('role', { ...wRole, id: 'role id' })
    fixture.componentRef.setInput('changeMode', 'EDIT')

    component.onSaveRole()

    expect(wRoleServiceSpy.updateWorkspaceRole).toHaveBeenCalled()
    expect(console.error).toHaveBeenCalledWith('updateWorkspaceRole', errorResponse)
    expect(msgServiceSpy.error).toHaveBeenCalledWith({ summaryKey: 'ACTIONS.EDIT.ROLE_NOK' })
  })

  /**
   * EXTRAS
   */
  describe('language', () => {
    it('should set German date format', () => {
      mockUserService.lang$.next('de')
      initializeComponent()

      expect(component.dateFormat).toEqual('dd.MM.yyyy HH:mm:ss')
    })

    it('should set English date format', () => {
      mockUserService.lang$.next('en')
      initializeComponent()

      expect(component.dateFormat).toEqual('M/d/yy, hh:mm:ss a')
    })
  })
})
