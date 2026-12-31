# OneCX Workspace UI

Angular microfrontend for managing workspaces in OneCX.

- **Documentation:** [onecx.github.io/docs/onecx-workspace/current/onecx-workspace-ui](https://github.io "OneCX Workspace UI documentation")
- **License:** [Apache-2.0](LICENSE)

## Development

```bash
npm ci
npm start           # Dev server with proxy.conf.js
npm test            # Unit tests (Karma)
npm run test:ci     # Single-run tests with code coverage
npm run lint        # ESLint and Prettier checks
npm run format      # Auto-fix lint issues and format code
npm run build       # Production build
npm run apigen      # Regenerate and format OpenAPI client
```

## Coding Standards & Commits

- See [`coding_standards.md`](coding_standards.md) for project conventions (including Angular Signals and the `ocxRemoteComponentConfig` setter exception for OneCX remote components).
- Commits follow Conventional Commits (enforced via Husky and `.commitlintrc.json`).
