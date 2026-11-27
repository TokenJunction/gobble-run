// Pre-flight check for the make.fun entry: the three rules that are easy to break by accident and
// expensive to discover on the submission page. Run with `node verify-bounty.mjs`.

import { readFile, readdir, stat, mkdtemp, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';

const root = process.cwd();
const problems = [];
const results = [];

function ok(label, detail) {
  results.push({ state: 'pass', label, detail });
}

function bad(label, detail) {
  problems.push({ label, detail });
  results.push({ state: 'FAIL', label, detail });
}

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else out.push(full);
  }
  return out;
}

/** Width and height from a JPEG's start-of-frame marker. */
function jpegSize(buffer) {
  let offset = 2;
  while (offset < buffer.length - 9) {
    if (buffer[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buffer[offset + 1];
    const length = buffer.readUInt16BE(offset + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: buffer.readUInt16BE(offset + 5), width: buffer.readUInt16BE(offset + 7) };
    }
    offset += 2 + length;
  }
  return null;
}

/* 1. Offline: no outbound URLs or network calls anywhere in game/. */
{
  // Vendored engines are not authored code: Three and Rapier carry their own docs links and the
  // string "fetch" inside their loaders. What matters is that no file in the game fetches anything.
  const all = await walk(join(root, 'game'));
  const vendor = all.filter((file) => file.includes('/game/vendor/'));
  const files = all.filter(
    (file) =>
      !file.includes('/game/vendor/') && ['.js', '.mjs', '.html', '.css', '.json'].includes(extname(file)),
  );
  const found = [];
  for (const file of files) {
    const text = await readFile(file, 'utf8');
    for (const match of text.matchAll(/https?:\/\/[^\s"'`)]+/g)) {
      if (/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(match[0])) continue;
      found.push(`${file.replace(root + '/', '')}: ${match[0]}`);
    }
    for (const call of text.matchAll(/\b(fetch|XMLHttpRequest|importScripts|sendBeacon)\s*\(/g)) {
      found.push(`${file.replace(root + '/', '')}: ${call[1]}()`);
    }
  }
  if (found.length) bad('offline', found.slice(0, 6).join('; '));
  else ok('offline', `${files.length} authored files, no URLs or network calls (${vendor.length} vendor files skipped)`);
}

/* 2. Screenshots: four, 1280x720, at most 256 KiB each. */
{
  const dir = join(root, 'screenshots');
  const shots = (await readdir(dir)).filter((name) => /\.jpe?g$/i.test(name)).sort();
  if (shots.length < 3 || shots.length > 4) {
    bad('screenshots', `${shots.length} found, the entry takes 3 or 4`);
  } else {
    let allOk = true;
    for (const name of shots) {
      const file = join(dir, name);
      const bytes = (await stat(file)).size;
      const size = jpegSize(await readFile(file));
      const kib = Math.round(bytes / 1024);
      if (!size) {
        bad('screenshots', `${name}: not a readable JPEG`);
        allOk = false;
      } else if (size.width !== 1280 || size.height !== 720) {
        bad('screenshots', `${name}: ${size.width}x${size.height}, expected 1280x720`);
        allOk = false;
      } else if (bytes > 256 * 1024) {
        bad('screenshots', `${name}: ${kib} KiB, over the 256 KiB cap`);
        allOk = false;
      }
    }
    if (allOk) ok('screenshots', `${shots.length} x 1280x720, all under 256 KiB`);
  }
}

/* 3. Deterministic build: two runs must produce the same dossier bytes. */
{
  const first = await mkdtemp(join(tmpdir(), 'fowl-a-'));
  const second = await mkdtemp(join(tmpdir(), 'fowl-b-'));
  try {
    const hash = (dir) =>
      createHash('sha256').update(readFileSync(join(dir, 'dossier.json'))).digest('hex');
    for (const dir of [first, second]) {
      execFileSync(process.execPath, ['main.ts'], {
        cwd: root,
        env: { ...process.env, MAKEFUN_OUTPUT_DIR: dir },
        stdio: 'ignore',
      });
    }
    const a = hash(first);
    const b = hash(second);
    const kib = Math.round((await stat(join(first, 'dossier.json'))).size / 1024);
    if (a === b) ok('determinism', `both runs hash ${a.slice(0, 12)}… (${kib} KiB)`);
    else bad('determinism', `${a.slice(0, 12)}… vs ${b.slice(0, 12)}…`);
  } catch (error) {
    bad('determinism', `build failed: ${error.message}`);
  } finally {
    await rm(first, { recursive: true, force: true });
    await rm(second, { recursive: true, force: true });
  }
}

const width = results.reduce((max, row) => Math.max(max, row.label.length), 0);
for (const row of results) {
  console.log(`${row.state === 'pass' ? 'pass' : 'FAIL'}  ${row.label.padEnd(width)}  ${row.detail}`);
}
console.log(problems.length ? `\n${problems.length} problem(s): fix before submitting.` : '\nready.');
process.exit(problems.length ? 1 : 0);
