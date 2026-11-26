// The World in One Day — v3 entry point.
//
// One job, done plainly: hand the grader an exact copy of the finished
// front page (entry.png, drawn in code by render.py) at the path the
// competition expects.
//
// The grader runs this file twice in a clean container with no network,
// and both runs must produce identical bytes. So this file stays narrow:
// it reads the single picture sitting next to it, refuses anything that
// is not a real PNG of the right size, writes the copy to
// $MAKEFUN_OUTPUT_DIR (or /output), then re-reads the copy and proves it
// matches before saying anything.
//
// Usage:  MAKEFUN_OUTPUT_DIR=./out node main.ts

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PICTURE_NAME = "entry.png";
const EXPECTED_WIDTH = 1024;
const EXPECTED_HEIGHT = 1024;
const MAX_SOURCE_BYTES = 1024 * 1024;

const PNG_MAGIC = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

// Stop with a clear message on stderr instead of an unhandled throw,
// so a failure reads as a one-line verdict rather than a stack trace.
function fail(message: string): never {
  console.error(`entry failed: ${message}`);
  process.exit(1);
}

// The folder this file lives in. Everything is resolved from here, never
// from the working directory, because the grader may invoke us from
// anywhere.
function ownDir(): string {
  return dirname(fileURLToPath(import.meta.url));
}

function picturePath(): string {
  return join(ownDir(), PICTURE_NAME);
}

function targetDir(): string {
  const fromEnv = process.env.MAKEFUN_OUTPUT_DIR;
  return resolve(fromEnv === undefined || fromEnv === "" ? "/output" : fromEnv);
}

// The header checks, shared by the source read and the copy check below:
// magic bytes, an IHDR chunk in the right place, and 1024x1024 dimensions.
function assertPng(bytes: Buffer, label: string): void {
  if (bytes.length < 24 || !bytes.subarray(0, 8).equals(PNG_MAGIC)) {
    fail(`${label} does not start with the PNG magic bytes`);
  }
  if (bytes.toString("ascii", 12, 16) !== "IHDR") {
    fail(`${label} has no IHDR chunk where one belongs`);
  }
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  if (width !== EXPECTED_WIDTH || height !== EXPECTED_HEIGHT) {
    fail(
      `${label} is ${width}x${height}, expected ` +
        `${EXPECTED_WIDTH}x${EXPECTED_HEIGHT}`,
    );
  }
}

// Offset of the first byte where two buffers differ, or -1 when one is a
// prefix of the other. Used only to make a mismatch error point at the
// exact spot instead of saying "they differ" and stopping there.
function firstDifference(a: Buffer, b: Buffer): number {
  const shared = Math.min(a.length, b.length);
  for (let i = 0; i < shared; i += 1) {
    if (a[i] !== b[i]) return i;
  }
  return a.length === b.length ? -1 : shared;
}

// Read the picture and prove it is what we claim to ship: a real PNG
// within the size limit. Anything else is a broken build, and shipping
// it would be worse than failing loudly.
function readPicture(): Buffer {
  const path = picturePath();
  if (!existsSync(path)) {
    fail(`${PICTURE_NAME} is not next to main.ts (${path})`);
  }
  const bytes = readFileSync(path);
  if (bytes.length === 0) {
    fail(`${PICTURE_NAME} is empty`);
  }
  if (bytes.length > MAX_SOURCE_BYTES) {
    fail(
      `${PICTURE_NAME} is ${bytes.length} bytes, over the 1 MiB limit`,
    );
  }
  assertPng(bytes, PICTURE_NAME);
  return bytes;
}

// Write the copy, then prove the disk holds exactly what we wrote: same
// length and same bytes. A silent short write would otherwise pass.
function deliver(bytes: Buffer): string {
  const dir = targetDir();
  mkdirSync(dir, { recursive: true });
  const target = join(dir, PICTURE_NAME);
  writeFileSync(target, bytes);
  const landed = readFileSync(target);
  if (landed.length !== bytes.length) {
    fail(
      `copy at ${target} is ${landed.length} bytes, ` +
        `expected ${bytes.length}`,
    );
  }
  if (!landed.equals(bytes)) {
    const at = firstDifference(landed, bytes);
    fail(
      `copy at ${target} differs from ${PICTURE_NAME} at byte ${at}`,
    );
  }
  // Belt and braces: the byte comparison already passed, but prove the
  // file on disk is itself a valid PNG of the right size before we
  // declare success.
  assertPng(landed, `copy at ${target}`);
  return target;
}

function main(): void {
  const picture = readPicture();
  const target = deliver(picture);
  const digest = createHash("sha256").update(picture).digest("hex");
  console.log(
    `wrote ${target} (${picture.length} bytes, sha256 ${digest.slice(0, 12)}…, verified)`,
  );
}

main();
