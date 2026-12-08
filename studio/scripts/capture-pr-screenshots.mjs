/**
 * Capture redacted PR screenshots (requires Studio running on :5173).
 * Usage: node scripts/capture-pr-screenshots.mjs
 */
import { chromium } from "playwright";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, "../docs/screenshots");
const base = "http://127.0.0.1:5173";

const shots = [
  { url: `${base}/`, file: "overview-dashboard.png", waitMs: 3000 },
  { url: `${base}/clusters`, file: "clusters.png", waitMs: 2500 },
  { url: `${base}/explorer`, file: "explorer.png", waitMs: 2500 },
  { url: `${base}/pipelines`, file: "pipelines.png", waitMs: 2500 },
  { url: `${base}/playground`, file: "playground.png", waitMs: 2500 },
  { url: `${base}/history`, file: "history.png", waitMs: 2000 },
  { url: `${base}/settings`, file: "settings.png", waitMs: 2000 },
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

for (const s of shots) {
  await page.goto(s.url, { waitUntil: "networkidle" });
  await page.waitForTimeout(s.waitMs);
  await page.screenshot({ path: path.join(outDir, s.file), fullPage: true });
  console.log("wrote", s.file);
}

await page.goto(`${base}/`, { waitUntil: "networkidle" });
await page.waitForTimeout(1500);
await page.getByRole("button", { name: "Connect cluster" }).first().click();
await page.waitForTimeout(800);
await page.screenshot({ path: path.join(outDir, "connect-cluster-dialog.png"), fullPage: true });
console.log("wrote connect-cluster-dialog.png");

await page.getByRole("button", { name: "Cancel" }).click();
await page.waitForTimeout(400);
await page.getByRole("button", { name: "Dark mode" }).click();
await page.waitForTimeout(600);
await page.screenshot({ path: path.join(outDir, "dark-mode-overview.png"), fullPage: true });
console.log("wrote dark-mode-overview.png");

await browser.close();