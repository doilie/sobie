// Regenerates app/favicon.ico and public/icon-*.png from the "Tilted envelope mark" logo -
// SpendHero's own envelope body and tilt, face removed, so the app icon reads as the same
// character as the mascot without freezing it on one mood. Run with `node scripts/generate-icons.mjs`
// from the repo root. Relies on `sharp`, already present as one of `next`'s own optional
// dependencies (Next's image optimizer) - not declared here directly since nothing at runtime
// imports it, only this one-off script.
import sharp from "sharp";
import { writeFileSync } from "fs";

const AMBER = "#F2B544";
const DARK = "#1B1B1F";
const CREAM = "#FFF8EC";

function envelopeGroup() {
  return `<g transform="rotate(-8 32 32)">
    <rect x="8" y="14" width="48" height="36" rx="10" fill="${DARK}"/>
    <path d="M11 18L32 33L53 18" fill="none" stroke="${CREAM}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  </g>`;
}

// Standard icon: amber rounded-square background, envelope mark centered with ~14% padding.
function standardSvg(size, { rounded = true } = {}) {
  const radius = rounded ? size * 0.22 : 0;
  const scale = (size * 0.72) / 64;
  const offset = (size - 64 * scale) / 2;
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
    <rect width="${size}" height="${size}" rx="${radius}" fill="${AMBER}"/>
    <g transform="translate(${offset} ${offset}) scale(${scale})">${envelopeGroup()}</g>
  </svg>`;
}

// Maskable icon: OS applies its own crop shape, so the mark must sit inside the safe zone
// (inner ~80% of the canvas) - no rounding here, more padding, full-bleed background.
function maskableSvg(size) {
  const scale = (size * 0.5) / 64;
  const offset = (size - 64 * scale) / 2;
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
    <rect width="${size}" height="${size}" fill="${AMBER}"/>
    <g transform="translate(${offset} ${offset}) scale(${scale})">${envelopeGroup()}</g>
  </svg>`;
}

async function renderPng(svg, size) {
  return sharp(Buffer.from(svg)).resize(size, size).png().toBuffer();
}

// Modern ICO files can embed PNG-compressed frames directly (supported since Windows Vista),
// so this builds the container by hand instead of pulling in an ICO-encoding dependency.
function buildIco(images) {
  const headerSize = 6;
  const dirEntrySize = 16;
  let offset = headerSize + dirEntrySize * images.length;

  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);

  const dirEntries = [];
  for (const img of images) {
    const entry = Buffer.alloc(dirEntrySize);
    const dim = img.size >= 256 ? 0 : img.size;
    entry.writeUInt8(dim, 0);
    entry.writeUInt8(dim, 1);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(img.data.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += img.data.length;
  }
  return Buffer.concat([header, ...dirEntries, ...images.map((i) => i.data)]);
}

writeFileSync("public/icon-192.png", await renderPng(standardSvg(192), 192));
writeFileSync("public/icon-512.png", await renderPng(standardSvg(512), 512));
writeFileSync(
  "public/icon-maskable-512.png",
  await renderPng(maskableSvg(512), 512),
);
writeFileSync(
  "public/apple-touch-icon.png",
  await sharp(Buffer.from(standardSvg(180, { rounded: false })))
    .resize(180, 180)
    .flatten({ background: AMBER })
    .png()
    .toBuffer(),
);
writeFileSync(
  "app/favicon.ico",
  buildIco([
    {
      data: await renderPng(standardSvg(48, { rounded: false }), 48),
      size: 48,
    },
    {
      data: await renderPng(standardSvg(32, { rounded: false }), 32),
      size: 32,
    },
  ]),
);

console.log("Regenerated favicon.ico and icon-*.png from the envelope mark.");
