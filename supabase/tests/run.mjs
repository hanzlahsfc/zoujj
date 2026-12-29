// Offline migration + RLS smoke tests on PGlite (no Docker needed).
// Usage: npm run test:db   — applies every migration in order, then every m*.sql test.
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";

import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const mig = path.join(root, "..", "migrations");
const read = (f) => fs.readFileSync(f, "utf8").replace(/^\uFEFF/, "").replace(/create extension[^;]*;/gi, "");
const files = [
  path.join(root, "00_supabase_stub.sql"),
  ...fs.readdirSync(mig).filter((f) => f.endsWith(".sql")).sort().map((f) => path.join(mig, f)),
];
const tests = fs.readdirSync(root).filter((f) => /^m\d+.*\.sql$/.test(f)).sort();

let failed = 0;
for (const t of tests) {
  const db = new PGlite();
  try {
    for (const f of files) await db.exec(read(f));
    await db.exec(read(path.join(root, t)));
    console.log(`✓ ${t}`);
  } catch (e) {
    failed++;
    console.error(`✗ ${t}: ${e.message}`);
  }
  await db.close();
}
process.exit(failed ? 1 : 0);
