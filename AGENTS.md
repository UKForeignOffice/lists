# Repository guidance

Lists is an Express/TypeScript application for finding professionals abroad, managing provider lists, and processing annual reviews. The UI uses server-rendered Nunjucks templates and GOV.UK Frontend. PostgreSQL/PostGIS stores application data, Redis stores sessions, and scheduled jobs process reviews and notifications.

## Code layout

| Path                     | Purpose                                                          |
| ------------------------ | ---------------------------------------------------------------- |
| `src/server/components/` | Feature routes, controllers, validation, and helpers             |
| `src/server/models/`     | Data access, models, and Prisma schema/migrations in `db/`       |
| `src/server/services/`   | Integrations, logging, and Redis                                 |
| `src/server/views/`      | Nunjucks templates                                               |
| `src/client/`            | Browser code, styles, and assets                                 |
| `src/scheduler/`         | Scheduled batch and worker jobs                                  |
| `src/shared/`            | Code shared by the server and scheduler                          |
| `.jest/`                 | Test setup, environment variables, mocks, and extensions         |
| `cypress/`               | Cucumber feature specs and Cypress step definitions              |
| `docker/apply/`          | Form Runner configuration, forms, views, and separate Dockerfile |
| `docs/`                  | Architecture, scheduler, and development guides                  |

## Development

- Use the Node version in `.nvmrc` (currently Node 26) and npm for Lists dependencies.
- Use `npm ci` to install locked dependencies. When changing dependencies, use npm to update both `package.json` and `package-lock.json`; do not hand-edit dependency resolutions.
- Run `npm run dev` for local development. It generates the Prisma client and starts Webpack/Nodemon.
- Local development requires environment configuration and PostgreSQL, Redis, and Form Runner services. See `README.md` for setup; do not read, copy, or commit secrets from `.env`.
- The root Dockerfile builds the Lists app (`main` target) and scheduler (`scheduled` target) from a shared Node Alpine base. Form Runner uses its own upstream base image in `docker/apply/Dockerfile`; keep its image upgrades separate from Lists runtime upgrades.
- Do not edit or commit generated output in `dist/`, `coverage/`, `node_modules/`, or the locally installed `lib/form-runner/`.

## Validation

Run focused tests while developing, then the relevant checks before completing a code change:

```sh
npm test -- --runInBand --runTestsByPath src/path/to/example.test.ts
npm run type-check
npm run lint
npm run build:ci
```

For runtime, dependency, or shared infrastructure changes, run the full Jest suite:

```sh
npm test -- --runInBand
```

- Tests are colocated in `__tests__/` directories with `.test.ts` or `.spec.ts` filenames. Follow nearby fixtures and mocking patterns.
- Jest sets `TZ=UTC`, loads `.jest/setEnvVars.ts`, and mocks external services in `.jest/setup.ts`. The global `beforeEach` calls `expect.hasAssertions()`, so every executed test must make an assertion.
- Add focused regression tests for changed behavior. Keep tests independent of live AWS, Notify, and production databases.
- Cypress smoke tests require the application on port 3000, its backing services, and a seeded test database. Run `npm run smoke-tests` when validating affected end-to-end journeys. Step definitions use `@badeball/cypress-cucumber-preprocessor`; `@wip` scenarios remain pending.
- Report failed checks, skipped tests, and environment blockers accurately. Do not disable checks or fix unrelated warnings just to make validation green.

## Conventions

- Keep changes scoped to the affected feature and follow existing controllers, models, services, and templates rather than introducing new layers.
- Use TypeScript and existing module aliases (`server/*`, `client/*`, `shared/*`, `scheduler/*`, and `@forms/*`). Alias resolution spans `tsconfig.json`, Babel, Webpack, and Jest; keep relevant configurations consistent when changing aliases.
- Follow `eslint.config.cjs` and `.prettierrc.json`: existing code uses two-space indentation, double quotes, semicolons, a 120-character print width, and ES5 trailing commas.
- Use the existing logger from `server/services/logger`, not `console`.
- Preserve server-rendered UI patterns, GOV.UK components, accessibility, authentication, and CSRF behavior when changing journeys.
- Use Conventional Commits when a commit is requested. Husky checks staged formatting/linting and runs type-checking before push.

## Monthly patching

- Update [the patching log](docs/monthly-patching.md) in every patching cycle, even if no packages change. Prepend a dated `## YYYY-MM-DD` entry above previous runs, newest first; do not overwrite history.
- Keep entries concise: list changed packages with exact resolved **From**, **To**, and **Why** values from the lockfile diff, including relevant transitive changes. Record runtime/base-image changes separately from package versions.
- Check `npm outdated`, `npm audit`, and `npm audit --omit=dev` before and after updates. Distinguish production findings from development/release tooling; record remaining findings, reasons for deferral, and audit failures without claiming a clean result.
- Prefer compatible updates through the owning direct dependency. Review breaking changes before major upgrades; do not use `npm audit fix --force` or cross-major overrides as a shortcut.
- Keep runtime upgrades consistent across `.nvmrc`, app/scheduler engines, Node typings, the shared Docker base, and setup docs. Form Runner base-image upgrades remain separate.
- Run the full Jest suite, type-check, lint, and CI build; validate Docker targets when their runtime or build changes. Summarize actual results, warnings, skips, and blockers in the log. Follow the Cypress prerequisites above for affected journeys.

## Database changes

- The schema is `src/server/models/db/schema.prisma`; migrations live alongside it in `migrations/`. Prisma CLI configuration is in `prisma.config.ts`.
- Use `npm run prisma:migrate` against an explicitly configured local development database to create migrations. Run `npm run prisma:generate` afterward; migration creation does not generate the client automatically.
- Commit schema changes and their migrations together. Do not edit already-applied migrations or generated Prisma client files.
- `npm run prisma:deploy` applies migrations and `npm run prisma:reset` destroys database contents. Do not run either against an unknown or shared database.
