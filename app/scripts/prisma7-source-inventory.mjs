import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve("src");
const extensions = new Set([".ts", ".tsx", ".js", ".jsx"]);
const hits = [];

async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (["node_modules", ".next", "generated"].includes(entry.name)) continue;
      await walk(file);
    } else if (extensions.has(path.extname(entry.name))) {
      const source = await readFile(file, "utf8");
      const lines = source.split(/\r?\n/);
      lines.forEach((line, index) => {
        if (/@prisma\/client|@\/lib\/prisma|Prisma\.(TransactionClient|Json|Decimal)|PrismaClient/.test(line)) {
          hits.push({ file: path.relative(process.cwd(), file), line: index + 1, text: line.trim() });
        }
      });
    }
  }
}

await walk(root);
console.log("PRISMA_SOURCE_INVENTORY_BEGIN");
for (const hit of hits) console.log(JSON.stringify(hit));
console.log("PRISMA_SOURCE_INVENTORY_END");
console.log(`Total Prisma-related source lines: ${hits.length}`);
