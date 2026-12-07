-- Add internal refund preparation fields. No payment or gateway action is performed.
ALTER TABLE "ReturnRequest"
ADD COLUMN "refundDraftAmount" DECIMAL(12,2),
ADD COLUMN "refundFinancialNote" TEXT;

-- Finance permissions are intentionally not assigned automatically to staff roles.
INSERT INTO "Permission" ("id", "key", "description")
VALUES ('finance_view_returns', 'finance.view', 'View internal refund preparation details')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "Permission" ("id", "key", "description")
VALUES ('finance_manage_returns', 'finance.manage', 'Create and update internal refund preparation details')
ON CONFLICT ("key") DO NOTHING;
