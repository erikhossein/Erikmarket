# Prisma ORM security and upgrade plan

## Current state

- Application currently pins Prisma ORM 6.19.3 in `app/package.json`.
- The 8 December 2026 GitHub Actions audit reports four high-severity dependency findings in both the full dependency tree and the production dependency tree: `@prisma/config`, `deepmerge-ts`, `effect`, and `prisma`.
- The audit reports the available remediation as Prisma 7.10.1 and marks it as a major-version change.
- Prisma ORM 6 is no longer supported for security fixes as of 19 November 2026. See the [Prisma versioning and support policy](https://www.prisma.io/docs/versioning-and-support).
- Do not use `npm audit fix --force`: it would make a major ORM change without migrating the application.

## Recommended target

Plan a controlled migration to Prisma ORM 7.10.1, the exact remediation identified by the current CI audit and a published Prisma 7 patch release. Pin both Prisma packages to 7.10.1 (do not allow an unbounded major-version resolution). Do not target Prisma 8 for this MVP migration.

## Known breaking changes to account for

The official [Prisma 6 to 7 upgrade guide](https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7) identifies changes that affect this codebase. For the current PostgreSQL/Node deployment, the new generator, generated import path, driver adapter, config file, and connection-pool behavior are all material:

1. Move from `prisma-client-js` to `prisma-client` and configure an explicit generated-client output directory.
2. Update all imports that currently use `@prisma/client` to the generated client path.
3. Add a PostgreSQL driver adapter (normally `@prisma/adapter-pg`) and the `pg` driver; update PrismaClient initialization.
4. For Prisma 7.10+, use `prisma7.config.ts` (the CLI discovers this name and it avoids colliding with the Prisma 8 `prisma.config.ts` format); explicitly load environment variables with `dotenv/config`.
5. Review connection-pool defaults and transaction behavior. Configure finite PostgreSQL pool limits/timeouts explicitly rather than inheriting driver defaults.
6. Keep `prisma` and `@prisma/client` on matching, exact versions during the migration.

## Safe migration sequence

1. Create a dedicated Git branch from the current feature branch.
2. Inventory every Prisma import, PrismaClient construction, generator/datasource setting, seed script, migration command, and raw query.
3. Upgrade Prisma packages and add the PostgreSQL adapter on that branch only.
4. Migrate generator output, CLI config, environment loading, and client initialization.
5. Run `prisma generate`, `prisma validate`, ESLint, all unit tests, TypeScript checks, and a production build.
6. Add focused integration tests for checkout, payment verification, refunds, inventory transactions, and seller payouts against an isolated PostgreSQL database.
7. Confirm the full and production `npm audit` reports no remaining Prisma-chain high findings.
8. Review the diff and migration behavior before merging. Do not deploy or run production migrations as part of this upgrade branch.

## Operational safeguards

- Keep the current Prisma 6 branch deployable while the upgrade is in progress.
- Never run `db push`, `migrate deploy`, or schema-changing commands against the production database during compatibility work.
- Do not change the existing test domain, server configuration, or payment gateway credentials as part of this dependency upgrade.
- The CI audit currently reports vulnerabilities but intentionally does not fail the build. Revisit whether security findings should become a release gate after the migration is complete.


## Branch created

The isolated working branch is `chore/prisma-7-migration`, created from the current feature branch. The initial inspection confirms:

- The project currently uses `prisma-client-js` without an explicit output path.
- The PostgreSQL datasource URL is currently declared in `schema.prisma`.
- The shared Prisma singleton is in `src/lib/prisma.ts` and currently imports `PrismaClient` from `@prisma/client` with no driver adapter.
- TypeScript is already configured for `module: "esnext"` and `moduleResolution: "bundler"`, but `target` is currently `ES2017`; Prisma 7's documented ESM setup uses `target: "ES2023"`, so update it and validate the Next.js build. Prisma 7 also requires ESM package mode (`"type": "module"`), so audit CommonJS config/scripts before enabling it.
- `package.json` currently uses caret ranges for Prisma 6.19.3. The migration should use exact matching 7.10.1 versions for `prisma`, `@prisma/client`, and `@prisma/adapter-pg`.

No schema migration, database command, dependency install, or production deployment has been run on this branch yet.


## CI coverage for this branch

The existing quality workflow originally ran on pushes only to `feature/technical-seo-foundation`, so commits on this migration branch would not have received push validation. The workflow trigger has been extended to include `chore/prisma-7-migration`; pull-request validation against `main` remains unchanged.

The workflow uses Node.js 22; Prisma 7 requires Node.js 20.19.0+ (Node 22 is recommended), so pin CI to a current Node 22 release and confirm the selected runner version. The existing TypeScript settings already use `module: "esnext"` and `moduleResolution: "bundler"`. The package manifest and lockfile still need to be updated together; changing only `package.json` would make `npm ci` fail.


## Newly confirmed Prisma 7 prerequisites

The current official upgrade guide confirms:
- Node.js 20.19.0 minimum; Node.js 22.x recommended.
- TypeScript 5.4 minimum; 5.9.x recommended.
- ESM package mode is required. The app must be audited for CommonJS scripts/configs before setting `"type": "module"`.
- The PostgreSQL adapter uses the underlying `pg` pool defaults, including a potentially unbounded connection timeout unless explicitly configured. Set finite pool limits/timeouts during initialization.
- Prisma 7.10+ supports `prisma7.config.ts`; use that filename on this branch to keep Prisma 8's `prisma.config.ts` convention separate.

This branch remains on Prisma 6.19.3 while this compatibility work is prepared. The generator and application imports have not been switched yet.


## Baseline validation result

GitHub Actions run `48117387231` on this branch completed successfully against the unchanged Prisma 6 application after the CI trigger was enabled. The following steps all passed: dependency installation, both audit-report steps (these are informational and do not fail on findings), Prisma Client generation, schema validation, ESLint, unit tests, TypeScript, and production build.

This is a baseline only; it does not validate Prisma 7. The dependency migration is deliberately not committed until the lockfile can be regenerated by npm and the full CI pipeline can validate the resulting generated client and application build. A package manifest-only upgrade would break `npm ci`, so it is not an acceptable partial change.


## Package and TypeScript compatibility findings

A fresh inspection of the branch confirms these concrete changes are required before the Prisma 7 client migration:

- `app/tsconfig.json` currently targets `ES2017`; align it to `ES2023` as in the Prisma 7 migration guide, retaining the existing `ESNext` module and `bundler` resolution settings.
- `app/package.json` has no `type` field, so ESM mode has not been enabled.
- The current runtime dependencies do not include `@prisma/adapter-pg`, `pg`, or `dotenv`; all three must be added at compatible, pinned versions for a PostgreSQL driver-adapter setup.
- The current `allowScripts` entries are tied to Prisma 6.19.3 and must be reviewed when package versions change; do not blindly carry old package-version allowlist entries forward.
- The source tree has eight focused Node test files for checkout idempotency/validation, order-payment guards, payment retry, payout validation, returns, seller refund allocation, and Zibal verification. These must all remain green after the generated-client import migration.
- The repository tree shows no `.cjs` or `.cts` source files. This is a useful initial signal, not proof that every third-party/config script is ESM-safe.

No application source or dependency files were changed in this step. This inventory is intended to prevent a partial ESM conversion or a broken npm lockfile.
