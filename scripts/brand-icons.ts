/**
 * Régénère les icônes et l'image de partage à partir de la mascotte Oren
 * (src/app/icon.svg) : public/icons/*.png et public/og.png.
 *
 *   npx tsx scripts/brand-icons.ts
 *
 * Rendu par Chromium (Playwright, ou Edge / Chrome installés), aucun appel réseau.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { fr, productName } from "../src/i18n/fr";

const root = path.resolve(__dirname, "..");
const svg = readFileSync(path.join(root, "src/app/icon.svg"), "utf8");
const PAPER = "#f4f1ea";
const INK = "#1f1b16";

function iconPage(size: number, padding: number) {
  return `<!doctype html><html><body style="margin:0;background:${PAPER}">
  <div style="width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center">
    <div style="width:${size - padding * 2}px;height:${size - padding * 2}px">${svg.replace("<svg ", '<svg width="100%" height="100%" ')}</div>
  </div></body></html>`;
}

function ogPage() {
  return `<!doctype html><html><body style="margin:0;background:${PAPER};font-family:Inter,'Segoe UI',Arial,sans-serif;color:${INK}">
  <div style="width:1200px;height:630px;display:flex;align-items:center;gap:72px;padding:0 112px;box-sizing:border-box">
    <div style="width:280px;height:280px;flex-shrink:0">${svg.replace("<svg ", '<svg width="100%" height="100%" ')}</div>
    <div>
      <p style="margin:0;font-size:96px;font-weight:500;letter-spacing:-0.035em">${productName}</p>
      <p style="margin:24px 0 0;font-size:36px;line-height:1.3;color:#5e554a;max-width:620px">${fr.app.tagline}</p>
    </div>
  </div></body></html>`;
}

async function main() {
  // Navigateur de Playwright s'il est installé, sinon Edge ou Chrome du poste.
  const browser = await chromium
    .launch()
    .catch(() => chromium.launch({ channel: "msedge" }))
    .catch(() => chromium.launch({ channel: "chrome" }));
  const page = await browser.newPage();
  const shots: [string, number, number, string][] = [
    ["public/icons/icon-192.png", 192, 192, iconPage(192, 28)],
    ["public/icons/icon-512.png", 512, 512, iconPage(512, 76)],
    ["public/icons/apple-touch-icon.png", 180, 180, iconPage(180, 24)],
    ["public/og.png", 1200, 630, ogPage()],
  ];
  for (const [file, width, height, html] of shots) {
    await page.setViewportSize({ width, height });
    await page.setContent(html);
    await page.screenshot({ path: path.join(root, file), clip: { x: 0, y: 0, width, height } });
    console.log("écrit", file);
  }
  await browser.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
