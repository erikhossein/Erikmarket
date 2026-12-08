# Prisma ORM security and upgrade plan

## Current state

- Application currently pins Prisma ORM 6.19.3 in `app/package.json`.
- The 8 December 2026 GitHub Actions audit reports four high-severity dependency findings in both the full dependency tree and the production dependency tree: `@prisma/config`, `deepmerge-ts`, `effect`, and `prisma`.
- The audit reports the available remediation as Prisma 7.10.1 and marks it as a major-version change.
- Prisma ORM 6 is no longer supported for security fixes as of 19 November 2026. See the [Prisma versioning and support policy](https://www.prisma.io/docs/versioning-and-support).
- Do not use `npm audit fix --force`: it would make a major ORM change without migrating the application.

## Recommended target

Plan a controlled migration to the latest stable Prisma ORM 7.x release (7.10.1 is the remediation identified by the current CI audit). Do not target Prisma 8 release candidates for this MVP migration.

## Known breaking changes to account for

The official [Prisma 6 to 7 upgrade guide](https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7) identifies changes that affect this codebase:

1. Move from `prisma-client-js` to `prisma-client` and configure an explicit generated-client output directory.
2. Update all imports that currently use `@prisma/client` to the generated client path.
3. Add a PostgreSQL driver adapter (normally `@prisma/adapter-pg`) and the `pg` driver; update PrismaClient initialization.
4. Add `prisma.config.ts` for CLI datasource configuration and explicitly load environment variables.
5. Review connection-pool defaults, transaction behavior, and every raw SQL/query use.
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
