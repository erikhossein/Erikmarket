import { mkdtemp, readFile, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceSchema = await readFile(path.join(appRoot, "prisma/schema.prisma"), "utf8");
const tempRoot = await mkdtemp(path.join(tmpdir(), "eriksport-prisma7-probe-"));

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: tempRoot,
    stdio: "inherit",
    env: {
      ...process.env,
      DATABASE_URL: "postgresql://probe:probe@127.0.0.1:5432/eriksport_probe",
      ...options.env,
    },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed with exit code ${result.status}`);
  }
}

try {
  await mkdir(path.join(tempRoot, "prisma"), { recursive: true });
  const schema = sourceSchema
    .replace(
      /generator client\s*\{[\s\S]*?\}/,
      'generator client {\n  provider = "prisma-client"\n  output   = "../generated/prisma"\n}',
    )
    .replace(/^\s*url\s*=\s*env\("DATABASE_URL"\)\s*$/m, "");

  if (schema === sourceSchema || schema.includes('provider = "prisma-client-js"') || /url\s*=\s*env\("DATABASE_URL"\)/.test(schema)) {
    throw new Error("Could not safely adapt the existing schema for the Prisma 7 probe.");
  }

  await writeFile(path.join(tempRoot, "package.json"), JSON.stringify({
    name: "eriksport-prisma7-compatibility-probe",
    private: true,
    type: "module",
  }, null, 2));
  await writeFile(path.join(tempRoot, "prisma/schema.prisma"), schema);
  await writeFile(path.join(tempRoot, "prisma7.config.ts"), `import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: process.env.DATABASE_URL,
  },
});
`);

  run("npm", [
    "install", "--no-audit", "--no-fund", "--save-exact",
    "prisma@7.10.1",
    "@prisma/client@7.10.1",
    "@prisma/adapter-pg@7.10.1",
    "pg",
    "dotenv",
    "tsx",
  ]);
  run(process.execPath, [path.join(tempRoot, "node_modules/.bin/prisma"), "validate"]);
  run(process.execPath, [path.join(tempRoot, "node_modules/prisma/build/index.js"), "generate"]);
  await writeFile(path.join(tempRoot, "client-smoke-test.ts"), `import { PrismaClient } from "./generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 2,
  connectionTimeoutMillis: 5_000,
  idleTimeoutMillis: 10_000,
});
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

await prisma.$disconnect();
await pool.end();
console.log("Prisma 7 PostgreSQL adapter/client initialization passed without connecting to a database.");
`);
  run(process.execPath, [path.join(tempRoot, "node_modules/.bin/tsx"), "client-smoke-test.ts"]);
  console.log("Prisma 7.10.1 compatibility probe passed: schema validation, client generation, and adapter/client initialization succeeded.");
} finally {
  await rm(tempRoot, { recursive: true, force: true });
}
