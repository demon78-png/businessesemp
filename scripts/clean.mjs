import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');

export const CLEAN_TARGETS = Object.freeze([
  'dist',
  'dev-dist',
  'server.js',
]);

/**
 * Removes approved generated build/dev artifacts relative to rootDir (never caller cwd).
 * Uses Node built-ins (fs.rmSync + path) so it works consistently across Windows and Unix shells.
 */
export function cleanGeneratedArtifacts(
  rootDir = REPO_ROOT,
  targets = CLEAN_TARGETS
) {
  const resolvedRoot = path.resolve(rootDir);
  /** @type {string[]} */
  const removed = [];
  /** @type {string[]} */
  const skipped = [];

  for (const relTarget of targets) {
    const normalizedRel = path.normalize(relTarget);
    if (
      path.isAbsolute(normalizedRel) ||
      normalizedRel === '..' ||
      normalizedRel.startsWith(`..${path.sep}`)
    ) {
      throw new Error(`Refusing to clean unsafe target path: ${relTarget}`);
    }

    const fullPath = path.resolve(resolvedRoot, normalizedRel);
    const relativeCheck = path.relative(resolvedRoot, fullPath);
    if (
      !relativeCheck ||
      relativeCheck.startsWith('..') ||
      path.isAbsolute(relativeCheck)
    ) {
      throw new Error(`Refusing to clean path outside root: ${relTarget}`);
    }

    if (fs.existsSync(fullPath)) {
      fs.rmSync(fullPath, { recursive: true, force: true });
      removed.push(normalizedRel);
    } else {
      skipped.push(normalizedRel);
    }
  }

  return { rootDir: resolvedRoot, removed, skipped };
}

function isDirectRun() {
  if (typeof process.argv[1] !== 'string') return false;
  try {
    return (
      fs.realpathSync(path.resolve(process.argv[1])) ===
      fs.realpathSync(fileURLToPath(import.meta.url))
    );
  } catch {
    return false;
  }
}

if (isDirectRun()) {
  const result = cleanGeneratedArtifacts(REPO_ROOT, CLEAN_TARGETS);
  const summary =
    result.removed.length > 0
      ? `Cleaned: ${result.removed.join(', ')}`
      : 'Nothing to clean (already clean).';
  console.log(summary);
}
