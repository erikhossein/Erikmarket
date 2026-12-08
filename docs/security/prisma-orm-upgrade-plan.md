# Prisma ORM 7 migration status

## Completed on `chore/prisma-7-migration`

- Upgraded `prisma` and `@prisma/client` to matching 7.10.1 versions.
- Added `@prisma/adapter-pg`, `pg`, and `dotenv`; configured a finite PostgreSQL pool and PrismaPg adapter.
- Switched to the `prisma-client` generator with an explicit generated output directory and updated application imports.
- Added `prisma7.config.ts` for schema, migrations, and environment configuration.
- Added a baseline schema and reproducible baseline migration generation from the original schema.
- Added the PostgreSQL migration lock file and preserved incremental migration history.
- Replaced removed Prisma DMMF runtime metadata usages with explicit typed fields and enums.
- Updated TypeScript target and ESLint exclusions for generated client code.
- Added CI checks for Prisma generate/validate, clean PostgreSQL 16 migration deploy/status, schema drift detection, blocking npm audits, ESLint, tests, TypeScript, and production build.
- CI uses read-only repository permissions and cancels superseded runs for the same branch to avoid unnecessary parallel PostgreSQL jobs.
- Pinned a compatible `effect` override after audit findings and verified zero reported npm audit vulnerabilities in the successful run.

## Branch synchronization

The migration branch has been synchronized with the five return-request commits on `main`. The merge preserves the Prisma 7 branch's stricter request validation and the additional guard that prevents opening another return request after a refund. The current branch is no longer behind `main`.

## Verified CI

The GitHub Actions run [48121115785](https://github.com/erikhossein/Erikmarket/actions/runs/48121115785) completed successfully. It ran against commit `db0ebd38967bf211f104db950dc213e63168c361`; the baseline migration was then committed by CI, and the current branch head is `a8360390aaf05822cb927d2610672d94c534749a`.

The CI PostgreSQL service is disposable and empty. Successful migration deployment there proves fresh-install behavior only; it does not certify the existing server database.

## Remaining before production adoption

1. Review the open draft [Pull Request #1](https://github.com/erikhossein/Erikmarket/pull/1), which currently contains the full migration branch and is intentionally not merged.
2. Wait for the latest CI run to verify the stricter npm audit gates and database-schema drift check.
3. Inspect the existing production database migration history and schema using the read-only procedure in [the production adoption runbook](./prisma-production-adoption.md).
4. Test the chosen adoption procedure against a restored backup. Only then schedule production migration with an explicit maintenance window.

## Production safety

No production database command, migration, server deployment, DNS, SSL, domain, or payment credential change has been performed as part of this branch work.
