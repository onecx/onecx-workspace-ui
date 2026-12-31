import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing'
import { TranslateService } from '@ngx-translate/core'

import { SlotService } from '@onecx/angular-remote-components'
import { SlotServiceMock } from '@onecx/angular-remote-components/mocks'
import { provideTranslateTestingService } from '@onecx/angular-testing'

import { provideTestNoopAnimations } from 'src/app/shared/legacy-animations'

import { PreviewComponent } from './preview.component'
import { Theme, ImportWorkspace } from '../workspace-import.component'

const formValue = {
  name: 'ADMIN',
  displayName: 'Admin',
  theme: 'default',
  baseUrl: '/admin',
  mandatory: false
}
const importWorkspace: ImportWorkspace = {
  ...formValue,
  themeObject: { name: 'default', displayName: 'default' } as Theme,
  homePage: '/welcome',
  menuItems: [{ name: 'name', children: [{ name: 'child1' }] }, { name: 'name2' }],
  products: [{ productName: 'productTestName' }],
  roles: [{ name: 'roleTestName' }]
}
const themesOrg: Theme[] = [
  { name: 'theme1', displayName: 'Theme 1', logoUrl: '/logo', faviconUrl: '/favicon' },
  { name: 'theme2', displayName: 'Theme 2' }
]

describe('PreviewComponent', () => {
  let component: PreviewComponent
  let fixture: ComponentFixture<PreviewComponent>

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      imports: [PreviewComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTestNoopAnimations(),
        { provide: SlotService, useClass: SlotServiceMock },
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
    fixture = TestBed.createComponent(PreviewComponent)
    component = fixture.componentInstance
    // importWorkspace is an input read in ngOnInit: set it before the first change detection
    fixture.componentRef.setInput('importWorkspace', importWorkspace)
    fixture.detectChanges()
  })

  describe('construction - success', () => {
    it('should create', () => {
      expect(component).toBeTruthy()
      // complex data
      expect(component.menuItems).toHaveSize(2)
      expect(component.workspaceRoles).toHaveSize(1)
      expect(component.workspaceProducts).toHaveSize(1)
      // init form
      expect(component.formGroup.value).toEqual(formValue)
      expect(component.formGroup.valid).toBeTrue()
    })
  })

  describe('model changes', () => {
    it('should accept letters, digits, hyphen and underscore as workspace name', () => {
      component.formGroup.controls['name'].setValue('Work-space_01')

      expect(component.formGroup.controls['name'].valid).toBeTrue()
    })

    for (const invalidName of ['my space', 'a/b', 'a?b', 'a#b', 'a.b', 'äb']) {
      it(`should reject the workspace name '${invalidName}'`, () => {
        component.formGroup.controls['name'].setValue(invalidName)

        expect(component.formGroup.controls['name'].hasError('pattern')).toBeTrue()
      })
    }

    it('should change workspace name', () => {
      const newWorkspaceName = 'Test'
      component.formGroup.controls['displayName'].setValue(newWorkspaceName)

      component.onModelChange()

      expect(component.importWorkspace()?.displayName).toEqual(newWorkspaceName)
    })

    it('should toggle the mandatory checkbox and update the workspace', () => {
      const input = fixture.nativeElement.querySelector('#ws_import_preview_mandatory') as HTMLInputElement

      expect(component.formGroup.controls['mandatory'].value).toBeFalse()

      input.click()
      fixture.detectChanges()

      expect(component.formGroup.controls['mandatory'].value).toBeTrue()
      const importWorkspaceValue = component.importWorkspace()
      expect(importWorkspaceValue?.mandatory).toBeTrue()

      input.click()
      fixture.detectChanges()

      expect(component.formGroup.controls['mandatory'].value).toBeFalse()
      expect(importWorkspaceValue?.mandatory).toBeFalse()
    })
  })

  describe('themes', () => {
    it('should get themes form rc emitter', (done) => {
      component.ngOnInit()

      component.themesEmitter.emit(themesOrg)

      component.themes$?.subscribe({
        next: (data) => {
          expect(data).toEqual(themesOrg)
          done()
        },
        error: done.fail
      })
    })

    it('should NOT extend themes if workspace is using a known theme', () => {
      component.importTheme = themesOrg[0]

      expect(themesOrg).toHaveSize(2) // themesOrg

      component.checkAndExtendThemes(themesOrg)

      expect(themesOrg).toHaveSize(2) // themesOrg
    })

    it('should extend themes if workspace is using an unknown theme name', () => {
      component.importTheme = importWorkspace.themeObject!

      expect(themesOrg).toHaveSize(2) // themesOrg

      component.checkAndExtendThemes(themesOrg)

      expect(themesOrg).toHaveSize(3) // themesOrg + workspace theme
    })

    it('should use a dummy theme (more a theroretical case)', () => {
      fixture.componentRef.setInput('importWorkspace', { ...importWorkspace, themeObject: undefined })

      component.ngOnInit()

      expect(component.importTheme).toEqual({})
    })
  })

  describe('different import data', () => {
    it('should create - form invalid, no menu items', () => {
      const formValue_2 = {
        name: 'ADMIN2',
        displayName: 'Admin 2',
        theme: 'default',
        baseUrl: '/', // too short
        mandatory: false
      }
      const importWorkspace2: any = {
        ...formValue_2,
        themeObject: { name: 'default', displayName: 'default' } as Theme,
        homePage: '/welcome',
        menuItems: []
      }
      fixture.componentRef.setInput('importWorkspace', importWorkspace2)
      component.ngOnInit()

      expect(component).toBeTruthy()
      if (importWorkspace.themeObject) expect(component.importTheme).toEqual(importWorkspace.themeObject)
      // complex data
      expect(component.menuItems).toHaveSize(0)
      expect(component.workspaceRoles).toHaveSize(0)
      expect(component.workspaceProducts).toHaveSize(0)
      // init form
      expect(component.formGroup.value).toEqual(formValue_2)
      expect(component.formGroup.valid).toBeFalse()
    })
  })
})
