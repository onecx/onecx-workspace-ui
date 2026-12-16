import { TestBed, waitForAsync } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { TranslateService } from '@ngx-translate/core'
import { ReplaySubject, firstValueFrom } from 'rxjs'

import { CONFIG_KEY, MfeInfo } from '@onecx/angular-integration-interface'
import {
  AppStateServiceMock,
  ConfigurationServiceMock,
  provideAppStateServiceMock,
  provideConfigurationServiceMock
} from '@onecx/angular-integration-interface/mocks'
import { provideTranslateTestingService } from '@onecx/angular-testing'
import { REMOTE_COMPONENT_CONFIG, RemoteComponentConfig } from '@onecx/angular-utils'
import { Config, Workspace } from '@onecx/integration-interface'

import { OneCXVersionInfoComponent, Version } from './version-info.component'

const workspace1: Partial<Workspace> = {
  id: 'w1',
  workspaceName: 'workspace1',
  displayName: 'Workspace 1'
}

describe('OneCXVersionInfoComponent', () => {
  const rcConfig = new ReplaySubject<RemoteComponentConfig>(1)
  const defaultRCConfig = {
    productName: 'prodName',
    appId: 'appId',
    baseUrl: 'base',
    permissions: ['permission']
  }
  rcConfig.next(defaultRCConfig) // load default rc config

  const cfg: Config = { [CONFIG_KEY.APP_VERSION]: 'v1' }

  /* Why async / init before createComponent:
     versionInfo$ is declared with combineLatest and reads
     config.getProperty(APP_VERSION) in the component constructor. The mock's
     getProperty resolves against the already-seeded config, so the config must
     be initialised BEFORE the component is created - otherwise hostVersion is
     captured as undefined. The versionInfo value is then captured with firstValueFrom.
  */
  async function setUp(config: Config) {
    await mockConfigurationService.init(config)
    const fixture = TestBed.createComponent(OneCXVersionInfoComponent)
    const component = fixture.componentInstance
    fixture.detectChanges()
    return { fixture, component }
  }

  let mockConfigurationService: ConfigurationServiceMock
  let mockAppStateService: AppStateServiceMock

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      imports: [OneCXVersionInfoComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAnimations(),
        provideAppStateServiceMock(),
        provideConfigurationServiceMock(),
        provideTranslateTestingService({
          de: require('src/assets/i18n/de.json'),
          en: require('src/assets/i18n/en.json')
        }),
        { provide: REMOTE_COMPONENT_CONFIG, useValue: rcConfig }
      ]
    }).compileComponents()

    const translate = TestBed.inject(TranslateService)
    translate.setFallbackLang('en')

    // Initialize Mocks
    mockConfigurationService = TestBed.inject(ConfigurationServiceMock)

    mockAppStateService = TestBed.inject(AppStateServiceMock)
    mockAppStateService.currentMfe$.publish({ displayName: workspace1.displayName, version: '1.0.0' } as MfeInfo)
    mockAppStateService.currentWorkspace$.publish({ workspaceName: workspace1.workspaceName } as Workspace)
  }))

  describe('initialize', () => {
    it('should create', async () => {
      const { component } = await setUp(cfg)

      expect(component).toBeTruthy()
    })

    it('should call ocxInitRemoteComponent with the correct config', async () => {
      const { component } = await setUp(cfg)
      const mockConfig: RemoteComponentConfig = {
        productName: 'prodName',
        appId: 'appId',
        baseUrl: 'base',
        permissions: ['permission']
      }
      component.ocxRemoteComponentConfig = mockConfig

      const rcConfigValue = await firstValueFrom(rcConfig)

      expect(rcConfigValue).toEqual(mockConfig)
    })
  })

  describe('version info', () => {
    it('should getting data - all parts available', async () => {
      mockAppStateService.currentMfe$.publish({ displayName: 'OneCX Workspace UI', version: 'v1.0.0' } as MfeInfo)
      mockAppStateService.currentWorkspace$.publish({ workspaceName: workspace1.workspaceName } as Workspace)
      const { component } = await setUp(cfg)
      const mockVersion: Version = {
        workspaceName: workspace1.workspaceName!,
        shellInfo: 'v1',
        mfeInfo: 'OneCX Workspace UI v1.0.0',
        separator: ' - '
      }
      const versionInfo = await firstValueFrom(component.versionInfo$)

      expect(versionInfo).toEqual(mockVersion)
    })

    it('should getting data - no mfe version', async () => {
      const mfe = { displayName: 'OneCX Workspace UI' } as MfeInfo
      mockAppStateService.currentMfe$.publish(mfe)
      mockAppStateService.currentWorkspace$.publish(workspace1 as Workspace)
      const mockVersion: Version = {
        workspaceName: workspace1.workspaceName!,
        shellInfo: 'v1',
        mfeInfo: mfe.displayName, // no version
        separator: ' - '
      }

      const { component } = await setUp(cfg)
      const versionInfo = await firstValueFrom(component.versionInfo$)

      expect(versionInfo).toEqual(mockVersion)
    })

    it('should getting version info - no mfe', async () => {
      const mfe = {} as MfeInfo
      mockAppStateService.currentMfe$.publish(mfe)
      mockAppStateService.currentWorkspace$.publish(workspace1 as Workspace)
      const mockVersion: Version = {
        workspaceName: workspace1.workspaceName!,
        shellInfo: 'v1',
        mfeInfo: '', // empty
        separator: ''
      }

      const { component } = await setUp(cfg)
      const versionInfo = await firstValueFrom(component.versionInfo$)

      expect(versionInfo).toEqual(mockVersion)
    })

    it('should getting data - no host version', async () => {
      mockAppStateService.currentMfe$.publish({ displayName: 'OneCX Workspace UI', version: 'v1.0.0' } as MfeInfo)
      mockAppStateService.currentWorkspace$.publish(workspace1 as Workspace)
      const mockVersion: Version = {
        workspaceName: workspace1.workspaceName!,
        shellInfo: '',
        mfeInfo: 'OneCX Workspace UI v1.0.0',
        separator: ' - '
      }
      // An empty host version maps to an empty shellInfo (an absent key would map to undefined).
      const { component } = await setUp({ [CONFIG_KEY.APP_VERSION]: '' })
      const versionInfo = await firstValueFrom(component.versionInfo$)

      expect(versionInfo).toEqual(mockVersion)
    })

    it('should getting data - host version undefined', async () => {
      mockAppStateService.currentMfe$.publish({ displayName: 'OneCX Workspace UI', version: 'v1.0.0' } as MfeInfo)
      mockAppStateService.currentWorkspace$.publish(workspace1 as Workspace)
      const mockVersion: Version = {
        workspaceName: workspace1.workspaceName!,
        shellInfo: undefined,
        mfeInfo: 'OneCX Workspace UI v1.0.0',
        separator: ' - '
      }
      // An empty host version maps to an empty shellInfo (an absent key would map to undefined).
      const { component } = await setUp({ [CONFIG_KEY.APP_VERSION]: '@UNDEFINED' })
      const versionInfo = await firstValueFrom(component.versionInfo$)

      expect(versionInfo).toEqual(mockVersion)
    })
  })
})
