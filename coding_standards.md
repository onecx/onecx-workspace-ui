# Coding Standards — onecx-workspace-ui

This project is a workspace micro-frontend built as a Module Federation remote. These conventions reflect the repository structure and Angular 20 migration state.

## Architecture

```text
src/
  app/
    app.component.ts
    app.component.spec.ts
    app-entrypoint.component.ts
    app-entrypoint.component.html
    app.module.ts
    onecx-workspace-remote.module.ts
    workspace/
      workspace.module.ts
      workspace-detail/
      workspace-menu/
    remotes/
      current-workspace-logo/
      footer-menu/
      horizontal-main-menu/
      slim-user-menu/
      slim-vertical-main-menu/
      toggle-menu-button/
      topbar-logo/
      user-avatar-menu/
      user-sidebar-menu/
      version-info/
      vertical-main-menu/
      workspace-data/
      workspace-property/
    shared/
      generated/       # Generated OpenAPI API layer; do not edit manually
      guards/
      pipe/
      selectors/
      services/
      utils/
  assets/
  environments/
```

### Generated API layer

- `src/app/shared/generated/` is generated from `src/assets/api/openapi-bff.yaml`.
- Do not edit generated files manually.
- Run `npm run apigen` after changing the configured OpenAPI specification.
- The `apigen` script removes and regenerates generated output, so inspect the diff before committing.

## Angular 20 code style

- The application is standalone-component based and uses OnPush change detection.
- Component selectors use the `app-` prefix and kebab-case names.
- Directive selectors use the `app` prefix and camelCase names.
- Prefer typed code over `any`.
- Use `inject()` for dependency injection instead of constructor parameters.
- Do not use `CommonModule` or `BrowserModule` in standalone component templates.
- Import only the directives or pipes needed by a template.
- Use short inline section comments for class member groups such as `// signals`, `// data`, `// state`, `// dependencies`, and `// lifecycle`.
- Keep imports ordered by Angular, RxJS interop, RxJS, third-party, OneCX, and local imports.
- Add a blank line between import sections.
- Combine imports from the same module and order them alphabetically.
- Use English for comments and documentation.

## Component patterns

### Inputs and outputs

Use signal APIs for normal component inputs and outputs:

```typescript
public readonly items = input.required<Workspace[]>()
public readonly itemSelected = output<Workspace>()
```

Remote components implementing `ocxRemoteComponent` or `ocxRemoteWebcomponent` keep decorator-based inputs for the web-component interface contract:

```typescript
@Input() set ocxRemoteComponentConfig(config: RemoteComponentConfig) {
  this.ocxInitRemoteComponent(config)
}
```

Do not migrate these remote-interface inputs to signal inputs unless the OneCX remote contract explicitly supports that in the repository's target versions.

### Signals and computed state

Use signals for local and derived component state:

```typescript
public readonly count = signal(0)
public readonly doubled = computed(() => this.count() * 2)
```

- Mark writable signals and computed signals `readonly`.
- Keep `computed()` pure: no signal writes, side effects, or DOM access.
- Use `effect()` for side effects reacting to signal changes.
- Prefer effects without signal writes.
- Convert observables to signals with `toSignal()`.

### Observables and subscriptions

- Prefer `toSignal()` over the `async` pipe for observable-to-template binding.
- Use `takeUntilDestroyed(this.destroyRef)` for subscriptions that require cleanup.
- Do not use `@UntilDestroy()` from `@ngneat/until-destroy`.
- Use a `Subject` plus `switchMap` for cancellable HTTP loading pipelines.
- Single-emission HTTP calls may use `.subscribe()` without additional cleanup.
- Use `Subject` for internal event streams.
- `EventEmitter` is valid for `@Output()` or where an external OneCX API explicitly requires it.

Example:

```typescript
private readonly destroyRef = inject(DestroyRef)
private readonly loadTrigger$ = new Subject<void>()

constructor() {
  this.loadTrigger$
    .pipe(
      switchMap(() => this.api.load()),
      takeUntilDestroyed(this.destroyRef)
    )
    .subscribe((result) => this.dataSubject$.next(result))
}
```

### Templates

- Use `@if`, `@for`, and `@switch` instead of `*ngIf`, `*ngFor`, and `*ngSwitch`.
- Extract conditions with more than one operand into named `computed()` signals.
- Bind signal values directly, for example `[prop]="mySignal()"`.
- Use the `async` pipe only for an observable that is not converted to a signal.
- Every interactive element must have a stable `id`, appropriate ARIA labeling, and `[pTooltip]` when applicable.

## Angular 20 and OneCX patterns

- Do not re-add `BrowserAnimationsModule` or `provideAnimations()`.
- PrimeNG components do not require local animation module setup.
- Use functional ngx-translate providers:
  - `provideTranslateService()`
  - `provideTranslateLoader(OnecxTranslateLoader)`
  - `provideMissingTranslationHandler(MultiLanguageMissingTranslationHandler)`
- Do not use `TranslateModule.forRoot(...)`.
- Use `provideTranslationPathFromMeta(...)` for remote translation assets.
- Use `PortalMessageService` for all user-visible messages.
- Do not import `ToastModule` or place `<p-toast>` in component templates.
- Keep existing OneCX theme and shared styles.
- Do not override PrimeNG internals with `::ng-deep`.
- Preserve existing remote bootstrap entry structure:
  - `*.component.ts` — implementation
  - `*.component.spec.ts` — Karma/Jasmine tests
  - `*.component.main.ts` — dynamic import entry
  - `*.component.bootstrap.ts` — custom-element registration
- Pass remote configuration through the existing OneCX `RemoteComponentConfig` contract.

## Module Federation and bootstrap

- Update both remote and standalone bootstrap providers where a migration introduces a provider or translation change.
- Avoid duplicate providers in component and bootstrap files.
- Provider configuration that belongs to application bootstrap should remain in the bootstrap/module file.
- Do not add legacy NgModules to new standalone components.
- Preserve existing routes, entry points, custom-element names, and exported remote component names.
- Check every usage after changing a remote component's public API.

## Data loading and errors

- Use a `BehaviorSubject` for reloadable data and a `Subject` as the reload trigger.
- Keep `exceptionKey` as a string property and map API errors with the project helper when one is available.
- Always log the raw error with `console.error('<methodName>', err)`.

Example:

```typescript
catchError((err) => {
  this.exceptionKey = 'EXCEPTIONS.HTTP_STATUS_' + Utils.mapping_error_status(err.status) + '.WORKSPACE'
  console.error('loadWorkspaces', err)
  return of([])
})
```

## Testing standards (Karma / Jasmine)

- Use `TestBed.createComponent()` and configure collaborators explicitly.
- Do not use shallow rendering or `NO_ERRORS_SCHEMA`.
- Do not stub templates with `overrideComponent({ set: { template: '' } })`.
- Set signal inputs with `fixture.componentRef.setInput('name', value)` followed by `fixture.detectChanges()`.
- Use `spyOn(...).and.callThrough()` only when the real implementation must execute.
- Test one behavior per `it()` block.
- Name tests `should <behavior> when <condition>`.
- Mock services with `jasmine.createSpyObj()` or typed provider values.
- Verify public methods and signals exist before writing tests for them.
- Provide API and remote dependencies through component `providers` or `overrideComponent()` when the component has a host TestBed context.
- Reset spy call counters and default return values in `beforeEach()` before recreating the fixture.
- Keep a local `initFixture()` or `initTestComponent()` helper for recreating components after changing spy defaults.
- Use ChromeHeadless with the non-interactive Karma command recorded by the migration configuration.
- Require 100% statement, branch, function, and line coverage for changed code.

### Standard TestBed setup

```typescript
describe('WorkspaceComponent', () => {
  let component: WorkspaceComponent
  let fixture: ComponentFixture<WorkspaceComponent>

  const apiSpy = jasmine.createSpyObj<WorkspaceAPIService>('WorkspaceAPIService', ['load'])

  function initTestComponent(): void {
    fixture = TestBed.createComponent(WorkspaceComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WorkspaceComponent]
    })
      .overrideComponent(WorkspaceComponent, {
        add: {
          providers: [{ provide: WorkspaceAPIService, useValue: apiSpy }]
        }
      })
      .compileComponents()
  })

  beforeEach(() => {
    apiSpy.load.calls.reset()
    apiSpy.load.and.returnValue(of([]))
    initTestComponent()
  })
})
```

### Signal Migration & OneCX Remote Components

When migrating to Angular Signals (`input()`, `output()`, `viewChild()`, etc.), the following exception applies:

- **Custom component APIs:** Migrate new and existing inputs, outputs, and queries to Signal APIs as usual.
- **Exception for `ocxRemoteComponentConfig`:** In remote components that implement or extend `ocxRemoteWebcomponent` (`@onecx/angular-remote-components`), keep the `@Input()` setter as is:

```ts
@Input() set ocxRemoteComponentConfig(config: RemoteComponentConfig) {
  this.ocxInitRemoteComponent(config);
}
```

**Reason:** `ocxRemoteWebcomponent` requires `ocxRemoteComponentConfig` to have the property type `RemoteComponentConfig`. An `InputSignal<RemoteComponentConfig | undefined>` is not type-compatible, and the setter synchronously feeds the DI-provided `ReplaySubject` (`REMOTE_COMPONENT_CONFIG`).

**Handling during migrations & reviews:**

- Remove the `// TODO: Skipped for migration ...` comment generated by `ng generate @angular/core:signal-input-migration` at this location without refactoring the setter.
- Do not use type casts (`as unknown as ...`) to force Signal inputs onto the interface.
- Revisit only once `@onecx/angular-remote-components` officially updates `ocxRemoteWebcomponent` to a Signal-compatible interface.
