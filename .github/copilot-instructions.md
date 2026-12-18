# Coding Standards

All code changes and architectural decisions must strictly adhere to the rules in [coding_standards.md](../coding_standards.md).

## Project overview

Angular 20 micro-frontend with **standalone components**, **OnPush change detection**, and **signal-first** state management.

Testing framework: **Karma + Jasmine** — do NOT replace it with Jest and do NOT add Jest dependencies.

Linting uses the ESLint **flat config** (`eslint.config.mjs`) and Prettier.

## Before changing code

- Read `package.json` and `angular.json` before any change.
- Follow the existing coding style precisely.
- Remove unused imports. Before removing a module import, verify it is not used in the template.
- After changing a component, check the template, the spec file, and every usage of the component's public API.
- Explain all breaking changes before modifying code.
- Use English for all comments and documentation.

### Import section order

```typescript
Angular (@angular/core, @angular/common, @angular/forms, …)
RxJS interop (@angular/core/rxjs-interop)
RxJS (rxjs, rxjs/operators)
Third-party (primeng/*, ngx-translate/*, file-saver, …)
OneCX (@onecx/*)
Local (src/app/*)
```

- Add a blank line between import sections.
- Combine imports from the same module and order them alphabetically.

## Angular 20 patterns

### Components

- Use standalone components and `ChangeDetectionStrategy.OnPush`.
- Use `inject()` for dependency injection instead of constructor parameters.
- Do not use `CommonModule` or `BrowserModule` in component templates.
- Import only the standalone directives or pipes needed by a template.

### Component API

| Decorator (old) | Modern equivalent |
|---|---|
| `@Input()` | `input<T>()` / `input.required<T>()` |
| `@Output() EventEmitter` | `output<T>()` |
| Two-way `@Input()` + `@Output()` | `model<T>()` / `model.required<T>()` |
| `@ViewChild()` | `viewChild<T>()` |
| `@ViewChildren()` | `viewChildren<T>()` |
| `@ContentChildren()` | `contentChildren<T>()` |

**Exception:** Remote components implementing `ocxRemoteComponent` / `ocxRemoteWebcomponent` keep decorator-based `@Input()` fields required by the web-component interface contract.

### Signals and state

- Writable state → `signal<T>(initialValue)` and mark it `readonly`.
- Derived state → `computed(() => ...)` and mark it `readonly`.
- `computed()` must be pure: no side effects, signal writes, or DOM access.
- React to signal changes with `effect()`; prefer effects without signal writes.
- Convert observables to signals with `toSignal()` from `@angular/core/rxjs-interop`.
- The app remains zone-based (`zone.js` + `provideZoneChangeDetection`). Do not migrate to zoneless change detection without an explicit decision.

### Observables and subscriptions

- Prefer `toSignal()` over the `async` pipe for observable-to-template binding.
- Use `takeUntilDestroyed(this.destroyRef)` for subscriptions that must be cleaned up.
- Do not use `@UntilDestroy()` from `@ngneat/until-destroy`.
- Use `Subject` + `switchMap` for cancellable HTTP loading pipelines.
- Single-emission HTTP calls may use `.subscribe()` without explicit cleanup.
- Use `Subject` for internal event streams.
- `EventEmitter` is valid only for `@Output()` or external APIs that require it, such as `ocx-slot [outputs]`.

### Templates

- Use `@if`, `@for`, and `@switch`; never use `*ngIf`, `*ngFor`, or `*ngSwitch`.
- Extract conditions with more than one operand into named `computed()` signals.
- Bind signal values directly, for example `[prop]="mySignal()"`.
- Use the `async` pipe only for observables that are not converted to signals.

### Angular 20 and OneCX

- Do not re-add `BrowserAnimationsModule` or `provideAnimations()`.
- PrimeNG components do not require local animation module setup.
- Use functional ngx-translate providers: `provideTranslateService()`, `provideTranslateLoader(OnecxTranslateLoader)`, and `provideMissingTranslationHandler(MultiLanguageMissingTranslationHandler)`.
- Do not use `TranslateModule.forRoot(...)`.
- Use `PortalMessageService` from `@onecx/angular-integration-interface` for user-visible messages.
- Do not import `ToastModule` or place `<p-toast>` in component templates; the portal shell owns the global toast outlet.
- Keep the existing OneCX theme and shared styles instead of overriding PrimeNG internals with `::ng-deep`.

## Testing (Karma / Jasmine)

- 100% coverage is required for statements, branches, functions, and lines in changed code.
- Use `TestBed.createComponent()`; do not use shallow rendering or `NO_ERRORS_SCHEMA`.
- Do not stub templates with `overrideComponent({ set: { template: '' } })`.
- Set signal inputs with `fixture.componentRef.setInput('name', value)` and call `fixture.detectChanges()`.
- Use `spyOn(...).and.callThrough()` only when the real implementation must execute.
- Test one behavior per `it()` block.
- Name tests `should <behavior> when <condition>`.
- Verify that public methods and signal properties exist before writing tests for them.
- Mock services with `jasmine.createSpyObj()` or typed provider values.

