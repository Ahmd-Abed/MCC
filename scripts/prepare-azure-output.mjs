import { cp, copyFile, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));
const standaloneDir = join(rootDir, ".next", "standalone");
const outputDir = join(rootDir, ".output");

await rm(outputDir, { recursive: true, force: true });
await cp(standaloneDir, outputDir, { recursive: true });
for (const entry of await readdir(outputDir)) {
  if (entry === ".env" || entry.startsWith(".env.")) {
    await rm(join(outputDir, entry), { force: true });
  }
}

const outputPackagePath = join(outputDir, "package.json");
const outputPackage = JSON.parse(await readFile(outputPackagePath, "utf8"));
outputPackage.scripts = { ...outputPackage.scripts, start: "node server.js" };
await writeFile(outputPackagePath, `${JSON.stringify(outputPackage, null, 2)}\n`);

// Next's standalone output intentionally excludes static and public assets.
await mkdir(join(outputDir, ".next"), { recursive: true });
await cp(join(rootDir, ".next", "static"), join(outputDir, ".next", "static"), {
  recursive: true,
});
await cp(join(rootDir, "public"), join(outputDir, "public"), { recursive: true });

// Windows App Service reads web.config. Linux App Service safely ignores it and
// starts the bundle with `node server.js`.
await copyFile(join(rootDir, "azure", "web.config"), join(outputDir, "web.config"));

console.log(`Azure deployment bundle prepared at ${outputDir}`);
