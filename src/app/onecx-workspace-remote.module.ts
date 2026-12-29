import { DoBootstrap, inject, Injector, NgModule, provideAppInitializer } from '@angular/core'
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http'
import { BrowserModule } from '@angular/platform-browser'
import { RouterModule, Routes, Router } from '@angular/router'
import { provideMissingTranslationHandler, provideTranslateLoader, provideTranslateService } from '@ngx-translate/core'

import { AngularAcceleratorModule } from '@onecx/angular-accelerator'
import { AngularAuthModule } from '@onecx/angular-auth'
import { AppStateService, ConfigurationService } from '@onecx/angular-integration-interface'
import {
  MultiLanguageMissingTranslationHandler,
  OnecxTranslateLoader,
  PortalApiConfiguration,
  provideTranslationPathFromMeta
} from '@onecx/angular-utils'
import { provideThemeConfig } from '@onecx/angular-utils/theme/primeng'
import { createAppEntrypoint, initializeRouter, startsWith } from '@onecx/angular-webcomponents'

import { provideLegacyAnimations } from 'src/app/shared/legacy-animations'
import { environment } from 'src/environments/environment'
import { Configuration } from './shared/generated'
import { LabelResolver } from './shared/label.resolver'
import { AppEntrypointComponent } from './app-entrypoint.component'

function apiConfigProvider() {
  return new PortalApiConfiguration(Configuration, environment.apiPrefix)
}

const routes: Routes = [
  {
    matcher: startsWith(''),
    loadChildren: () => import('./workspace/workspace.module').then((m) => m.WorkspaceModule)
  }
]

@NgModule({
  imports: [
    AppEntrypointComponent,
    AngularAcceleratorModule,
    AngularAuthModule,
    BrowserModule,
    RouterModule.forRoot(routes, {
      bindToComponentInputs: true, // Aktiviert das @Input()-Binding
      paramsInheritanceStrategy: 'always' // <--- Zwingt Angular, ':name' nach unten durchzureichen!
    })
  ],
  providers: [
    ConfigurationService,
    LabelResolver,
    { provide: Configuration, useFactory: apiConfigProvider },
    provideTranslateService({
      defaultLanguage: 'en',
      loader: provideTranslateLoader(OnecxTranslateLoader),
      missingTranslationHandler: provideMissingTranslationHandler(MultiLanguageMissingTranslationHandler)
    }),
    provideAppInitializer(() => {
      const initializerFn = initializeRouter(inject(Router), inject(AppStateService))
      return initializerFn()
    }),
    provideTranslationPathFromMeta(import.meta.url, 'assets/i18n/'),
    provideHttpClient(withInterceptorsFromDi()),
    provideThemeConfig(),
    provideLegacyAnimations()
  ]
})
export class OneCXWorkspaceModule implements DoBootstrap {
  private readonly injector = inject(Injector)

  ngDoBootstrap(): void {
    createAppEntrypoint(AppEntrypointComponent, 'ocx-workspace-component', this.injector)
  }
}
