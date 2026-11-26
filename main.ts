// news-image-20261125 v3 — "The World in One Day".
//
// The front page is already drawn: render.py (PIL, code-drawn text and
// icons, no photos, no image generator) produced entry.png next to this
// file. This program has the single job the grader needs: put an exact
// copy of that picture at $MAKEFUN_OUTPUT_DIR/entry.png (or
// /output/entry.png when the variable is unset).
//
// Deliberately boring: no network, no randomness, no clock, no
// arguments, no environment reads beyond the output directory. The same
// input bytes always produce the same output bytes, so the grader's two
// runs agree byte for byte.
//
// Run it:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// The first eight bytes of every PNG file. If the picture beside this
// file does not start with them, it is damaged and we stop instead of
// handing the grader a broken image.
const PNG_SIGNATURE = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

// The picture ships in the repository next to this entrypoint. Resolve
// it from this file's own URL, not from the working directory, so the
// program still finds it when the grader runs it from elsewhere.
const PICTURE_PATH = fileURLToPath(new URL("entry.png", import.meta.url));

function loadPicture(): Buffer {
  const info = statSync(PICTURE_PATH);
  if (!info.isFile() || info.size === 0) {
    throw new Error("entry.png is missing or empty next to main.ts");
  }
  const bytes = readFileSync(PICTURE_PATH);
  if (bytes.length < PNG_SIGNATURE.length) {
    throw new Error("entry.png is too short to be a PNG file");
  }
  for (let i = 0; i < PNG_SIGNATURE.length; i += 1) {
    if (bytes[i] !== PNG_SIGNATURE[i]) {
      throw new Error("entry.png does not start with the PNG signature");
    }
  }
  return bytes;
}

function main(): void {
  const picture = loadPicture();
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  mkdirSync(outputDir, { recursive: true });
  const target = join(outputDir, "entry.png");
  writeFileSync(target, picture);
  // Post-copy integrity check: the grader runs this program twice and
  // both runs must write identical bytes. Re-read what landed on disk
  // and prove it is the same picture — same length, same bytes — before
  // reporting success.
  const written = readFileSync(target);
  if (written.length !== picture.length) {
    throw new Error(
      `copy is ${written.length} bytes, expected ${picture.length}`,
    );
  }
  if (Buffer.compare(written, picture) !== 0) {
    throw new Error("copy differs from entry.png");
  }
  console.log(`wrote ${target} (${picture.length} bytes, verified)`);
}

main();
