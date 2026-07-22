import { spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));
const outputDir = join(rootDir, ".output");
const archive = join(tmpdir(), "app-portal-mcc-we-dev-001-deploy.zip");
const appName = process.env.AZURE_WEB_APP || "app-portal-mcc-we-dev-001";
const deployUser = process.env.AZURE_DEPLOY_USER || "websummitnetways";
const scmHost =
  process.env.AZURE_SCM_HOST ||
  "app-portal-mcc-we-dev-001-b3ezadcfhmgygeh9.scm.westeurope-01.azurewebsites.net";
const liveHost =
  process.env.AZURE_LIVE_HOST ||
  "app-portal-mcc-we-dev-001-b3ezadcfhmgygeh9.westeurope-01.azurewebsites.net";
const deployUrl = `https://${scmHost}/api/zipdeploy`;
const liveUrl = `https://${liveHost}/`;

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: rootDir,
    stdio: "inherit",
    ...options,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 20 || (major === 20 && minor < 9)) {
  throw new Error(`Node 20.9 or newer is required. Current version: ${process.version}`);
}

console.log("Building the Azure production bundle...");
run(process.platform === "win32" ? "npm.cmd" : "npm", ["run", "build:azure"]);
run(process.platform === "win32" ? "npm.cmd" : "npm", ["run", "azure:prepare"]);

if (!existsSync(outputDir)) {
  throw new Error("The production build did not create .output.");
}

console.log("Packaging the deployment...");
rmSync(archive, { force: true });
run("zip", ["-q", "-r", archive, "."], { cwd: outputDir });

console.log(`Deploying to ${appName}.`);
if (!process.env.AZURE_DEPLOY_PASSWORD) {
  console.log("Curl will securely prompt for the deployment password.");
}
run("curl", [
  "--fail",
  "--show-error",
  "--location",
  "--user",
  process.env.AZURE_DEPLOY_PASSWORD
    ? `${deployUser}:${process.env.AZURE_DEPLOY_PASSWORD}`
    : deployUser,
  "--request",
  "POST",
  "--header",
  "Content-Type: application/zip",
  "--data-binary",
  `@${archive}`,
  deployUrl,
]);

console.log("\nVerifying the live application...");
let verified = false;
for (let attempt = 1; attempt <= 12; attempt += 1) {
  try {
    const response = await fetch(liveUrl);
    if (response.status === 200) {
      verified = true;
      break;
    }
    console.log(`Verification attempt ${attempt}: HTTP ${response.status}`);
  } catch (error) {
    console.log(`Verification attempt ${attempt}: ${error.message}`);
  }
  await new Promise((resolve) => setTimeout(resolve, 5000));
}

if (!verified) {
  throw new Error(`Deployment completed, but ${liveUrl} did not return HTTP 200.`);
}

console.log(`Deployment complete: ${liveUrl}`);
