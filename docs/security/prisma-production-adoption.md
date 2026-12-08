# Prisma 7 production database adoption runbook

## Current release state

- The application branch uses Prisma ORM 7.10.1 and the PostgreSQL driver adapter.
- The migration history contains the baseline `0_init` followed by the incremental migrations in `prisma/migrations`.
- GitHub Actions has successfully generated the client, validated the schema, applied the complete migration history to a clean PostgreSQL 16 database, and checked migration status.
- This proves fresh-database installation. It does **not** prove that the existing production database is ready for `migrate deploy`.

## Mandatory safety rule

**Do not run `prisma migrate deploy`, `migrate reset`, `db push`, or `migrate resolve` on the existing server database until its schema and migration history have been inspected and a restorable backup has been verified.**

The baseline migration creates the original tables. If the existing database already contains those tables but has no matching Prisma migration history, running `migrate deploy` directly can fail with "already exists" errors. Never delete application tables or migration records to work around this.

## Read-only inspection

Run from the app directory on a maintenance copy or a read-only connection first:

```bash
npx prisma --config prisma7.config.ts migrate status
```

If the database has a `_prisma_migrations` table, inspect its records:

```sql
SELECT migration_name, started_at, finished_at, rolled_back_at
FROM "_prisma_migrations"
ORDER BY started_at;
```

Also record the PostgreSQL version and take a verified backup before any write operation.

## Compare the live schema

Use Prisma's schema diff and inspect the generated SQL. This command does not apply changes:

```bash
npx prisma --config prisma7.config.ts migrate diff \
  --from-config-datasource \
  --to-schema prisma/schema.prisma \
  --script
```

Prisma 7 removed the old `--from-url` option; the command above reads the URL from `prisma7.config.ts`. A non-empty diff means the live database and current application schema are not identical. Review every statement and determine whether the live database is at the baseline, at the final schema, or at an intermediate state. Do not infer readiness from application startup alone.

To compare a database that is believed to contain only the original schema, use `prisma/baseline.prisma` as the target schema in a separate diff command.

## Adoption decision

Choose a path only after the inspection and backup:

1. **Empty database:** use `prisma migrate deploy`; CI has verified this path on PostgreSQL 16.
2. **Existing database already matches the final `schema.prisma`:** a zero schema diff is not enough to mark every migration applied. Review every migration for data changes as well as DDL. In this history, `20261208030000_add_return_refund_drafts` inserts two finance permissions, and `20261208040000_rebrand_eriksport` updates the `SiteAppearance` row. Verify those data effects explicitly and apply any missing data changes through a reviewed, tested reconciliation step. Only after both schema and data effects are confirmed should migration history be reconciled with `migrate resolve --applied "<migration-directory-name>"` in chronological order. Do not run the baseline SQL against existing tables.
3. **Existing database matches the baseline only:** after a verified backup and a reviewed zero-diff result against `baseline.prisma`, mark only `0_init` as applied, then apply the remaining migrations with `migrate deploy`.
4. **Existing database is intermediate or has drift:** stop. Prepare a database-specific reconciliation migration and test it against a restored copy first.

Never mark a migration as applied merely to silence an error. A migration may be marked applied only when its resulting schema **and any data effects** are already present and verified.

## Release checklist

- [ ] Confirm the exact Git commit and matching successful CI run.
- [ ] Verify a recent database backup can be restored.
- [ ] Inspect existing `_prisma_migrations` records, if present.
- [ ] Review the schema diff against the live database.
- [ ] Select and document the correct adoption path above.
- [ ] Test the exact adoption procedure against a restored production backup.
- [ ] Schedule a maintenance window and take a fresh backup.
- [ ] Run only the reviewed commands, then run `migrate status`.
- [ ] Smoke-test sign-in, product listing, checkout, payment callback, seller finance, and admin access.

The Eriksport domain `erikmarket.ir`, server paths, DNS, SSL, and payment credentials are outside this Prisma migration and must remain unchanged.
