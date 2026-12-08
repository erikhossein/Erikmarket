-- Rename the existing storefront display name without changing its domain.
UPDATE "SiteAppearance"
SET
  "siteName" = 'Eriksport',
  "headerConfig" = CASE
    WHEN jsonb_typeof("headerConfig") = 'object'
      AND "headerConfig" ? 'announcementText'
    THEN jsonb_set(
      "headerConfig",
      '{announcementText}',
      to_jsonb(replace("headerConfig"->>'announcementText', 'Erikmarket', 'Eriksport')),
      true
    )
    ELSE "headerConfig"
  END,
  "updatedAt" = NOW()
WHERE "id" = 'main';

-- Keep the database default aligned with the Prisma model after rebranding.
ALTER TABLE "SiteAppearance"
ALTER COLUMN "siteName" SET DEFAULT 'Eriksport';
