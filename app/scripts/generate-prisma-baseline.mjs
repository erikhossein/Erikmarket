import { mkdir, access, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";

const migrationDir = path.join("prisma", "migrations", "0_init");
const migrationFile = path.join(migrationDir, "migration.sql");

try {
  await access(migrationFile);
  console.log("Prisma baseline migration already exists; leaving it unchanged.");
  process.exit(0);
} catch {}

const result = spawnSync(
  process.execPath,
  [
    path.join("node_modules", "prisma", "build", "index.js"),
    "--config",
    "prisma7.config.ts",
    "migrate",
    "diff",
    "--from-empty",
    "--to-schema",
    "prisma/baseline.prisma",
    "--script",
  ],
  { encoding: "utf8", env: process.env },
);

if (result.error) throw result.error;
if (result.status !== 0) {
  process.stderr.write(result.stderr || "");
  throw new Error(`Prisma baseline generation failed with exit code ${result.status}`);
}
if (!result.stdout.includes('CREATE TABLE "User"')) {
  throw new Error("Generated baseline SQL did not contain the expected User table.");
}

await mkdir(migrationDir, { recursive: true });
await writeFile(migrationFile, result.stdout);
console.log(`Generated ${migrationFile} (${result.stdout.length} characters).`);
