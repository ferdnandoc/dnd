import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';
import type { PackageFiles } from './zip';

/** Test helpers: fake image headers (the validator only reads headers) and the docs templates. */

const TEMPLATES = '../../../../docs/adventure-templates/';
export const templatePath = (name: string) => fileURLToPath(new URL(TEMPLATES + name, import.meta.url));
export const readTemplate = (name: string): any => JSON.parse(readFileSync(templatePath(name), 'utf-8'));

export function fakePng(w: number, h: number): Uint8Array {
  const b = new Uint8Array(33);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, w);
  new DataView(b.buffer).setUint32(20, h);
  return b;
}

export function fakeJpeg(w: number, h: number): Uint8Array {
  const b = new Uint8Array(20);
  b.set([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0]);
  return b;
}

export function fakeWebp(w: number, h: number): Uint8Array {
  const b = new Uint8Array(30);
  b.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58]);
  const x = w - 1;
  const y = h - 1;
  b.set([x & 255, (x >> 8) & 255, (x >> 16) & 255], 24);
  b.set([y & 255, (y >> 8) & 255, (y >> 16) & 255], 27);
  return b;
}

export function fakeImage(mediaType: string, w: number, h: number): Uint8Array {
  return mediaType === 'image/png' ? fakePng(w, h) : mediaType === 'image/jpeg' ? fakeJpeg(w, h) : fakeWebp(w, h);
}

export const enc = (v: unknown) => new TextEncoder().encode(typeof v === 'string' ? v : JSON.stringify(v));

/** Builds the package files for adventure/book objects, with a fake image for every declared asset. */
export function buildFiles(adventure: any, book?: any, extra: Record<string, Uint8Array> = {}): PackageFiles {
  const files: PackageFiles = new Map();
  files.set('adventure.json', enc(adventure));
  if (book) files.set('book.json', enc(book));
  for (const a of adventure.assets ?? []) files.set(a.path, fakeImage(a.media_type, a.width, a.height));
  for (const [k, v] of Object.entries(extra)) files.set(k, v);
  return files;
}

export function zipOf(files: PackageFiles): Uint8Array {
  return zipSync(Object.fromEntries(files));
}

export const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
