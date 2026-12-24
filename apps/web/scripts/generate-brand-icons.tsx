#!/usr/bin/env tsx
/**
 * Generates the static CiteStream icon files served from /icons/*: a citation's
 * brackets around a highlighter stroke, the same mark as `BrandMark` in
 * src/components/logo.tsx, on the navigation rail's ink.
 *
 * Output directory: apps/web/public/icons/ (or the directory given as an argument)
 *
 *   - elmo-icon.svg, elmo-icon-{96,192,512}.png        Rounded tile
 *   - elmo-icon-maskable.svg, elmo-icon-maskable-{192,512}.png
 *                                                      Full-bleed, mark inside the safe zone (PWA manifest)
 *   - apple-touch-icon.png                             180x180, full-bleed: iOS rounds it itself
 *   - favicon.ico                                      16, 32 and 48, as PNG-in-ICO
 *
 * The files keep their "elmo-" names because deployments and DEFAULT_APP_ICON
 * refer to them.
 *
 * Usage:
 *   npx tsx apps/web/scripts/generate-brand-icons.tsx [output directory]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { renderOgPng } from "@workspace/og/rasterize";
import pngToIco from "png-to-ico";

const OUTPUT_DIR = resolve(process.argv[2] ?? resolve(dirname(fileURLToPath(import.meta.url)), "../public/icons"));

const TILE = "#0f3345";
const MARK = `<path d="M27 50 102 40l-2.500 40L25 90z" fill="#f7df3d"/><path d="M50 28H28v72h22M78 28h22v72H78" fill="none" stroke="#f3f8fa" stroke-width="11"/>`;
const inset = (scale: number) =>
	`<g transform="translate(${64 - 64 * scale} ${64 - 64 * scale}) scale(${String(scale).replace(/^0/, "")})">${MARK}</g>`;
const svg = (body: string) =>
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">${body}</svg>\n`;

const STANDARD = svg(`<rect width="128" height="128" rx="28" fill="${TILE}"/>${MARK}`);
const MASKABLE = svg(`<rect width="128" height="128" fill="${TILE}"/>${inset(0.75)}`);

function renderPng(source: string, size: number): Promise<Buffer> {
	const src = `data:image/svg+xml;base64,${Buffer.from(source).toString("base64")}`;
	return renderOgPng(<img src={src} alt="" width={size} height={size} />, { width: size, height: size, fonts: [] });
}

function write(name: string, content: string | Buffer) {
	writeFileSync(resolve(OUTPUT_DIR, name), content);
	console.log(`  ${name}`);
}

mkdirSync(OUTPUT_DIR, { recursive: true });

write("elmo-icon.svg", STANDARD);
write("elmo-icon-maskable.svg", MASKABLE);
for (const size of [96, 192, 512]) write(`elmo-icon-${size}.png`, await renderPng(STANDARD, size));
for (const size of [192, 512]) write(`elmo-icon-maskable-${size}.png`, await renderPng(MASKABLE, size));
write("apple-touch-icon.png", await renderPng(MASKABLE, 180));
// Kept at /icons/favicon.ico, not the root, so whitelabel deployments don't
// serve it for a browser's default request.
write("favicon.ico", await pngToIco(await Promise.all([16, 32, 48].map((size) => renderPng(STANDARD, size)))));

console.log(`\nIcons written to ${OUTPUT_DIR}`);
