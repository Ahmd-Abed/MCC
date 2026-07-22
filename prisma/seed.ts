import { resetAndSeed } from "../lib/seed-core";
import { db } from "../lib/db";

async function main() {
  const t0 = Date.now();
  console.log("Seeding MCC Smart Design Approval Platform demo data…");
  const summary = await resetAndSeed();
  console.log(
    `Done in ${((Date.now() - t0) / 1000).toFixed(1)}s —`,
    `${summary.users} demo accounts, 0 submissions (clean portal),`,
    `${summary.documentPages} drawing sheets ingested.`
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
