import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CLEAN_TARGETS, REPO_ROOT, cleanGeneratedArtifacts } from '../../scripts/clean.mjs';

test('Phase 3 clean script removes generated outputs, preserves source/user data, and handles repeated/missing runs', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bizemp-clean-test-'));
  try {
    // Seed generated artifacts
    fs.mkdirSync(path.join(tmpRoot, 'dist', 'assets'), { recursive: true });
    fs.writeFileSync(path.join(tmpRoot, 'dist', 'index.html'), '<html>dist</html>');
    fs.writeFileSync(path.join(tmpRoot, 'dist', 'assets', 'main.js'), 'console.log(1);');

    fs.mkdirSync(path.join(tmpRoot, 'dev-dist'), { recursive: true });
    fs.writeFileSync(path.join(tmpRoot, 'dev-dist', 'sw.js'), '// dev sw');
    fs.writeFileSync(path.join(tmpRoot, 'server.js'), '// compiled server');

    // Seed protected files & user data that MUST NOT be deleted
    fs.mkdirSync(path.join(tmpRoot, 'src'), { recursive: true });
    fs.writeFileSync(path.join(tmpRoot, 'src', 'App.tsx'), 'export function App() {}');
    fs.mkdirSync(path.join(tmpRoot, '.data'), { recursive: true });
    fs.writeFileSync(path.join(tmpRoot, '.data', 'multiplayer-db.json'), '{"users":[]}');
    fs.mkdirSync(path.join(tmpRoot, 'public', 'assets', 'aistudio'), { recursive: true });
    fs.writeFileSync(path.join(tmpRoot, 'public', 'assets', 'aistudio', 'README.md'), 'protected');
    fs.writeFileSync(path.join(tmpRoot, '.env.local'), 'SECRET=1');

    // First clean removes generated outputs cleanly
    const firstRun = cleanGeneratedArtifacts(tmpRoot, CLEAN_TARGETS);
    assert.deepEqual(firstRun.removed.sort(), ['dev-dist', 'dist', 'server.js']);
    assert.equal(fs.existsSync(path.join(tmpRoot, 'dist')), false);
    assert.equal(fs.existsSync(path.join(tmpRoot, 'dev-dist')), false);
    assert.equal(fs.existsSync(path.join(tmpRoot, 'server.js')), false);

    // Protected directories & user saves remain untouched
    assert.equal(fs.existsSync(path.join(tmpRoot, 'src', 'App.tsx')), true);
    assert.equal(fs.existsSync(path.join(tmpRoot, '.data', 'multiplayer-db.json')), true);
    assert.equal(
      fs.existsSync(path.join(tmpRoot, 'public', 'assets', 'aistudio', 'README.md')),
      true
    );
    assert.equal(fs.existsSync(path.join(tmpRoot, '.env.local')), true);

    // Repeated clean when paths are already missing succeeds without error
    const secondRun = cleanGeneratedArtifacts(tmpRoot, CLEAN_TARGETS);
    assert.deepEqual(secondRun.removed, []);
    assert.deepEqual(secondRun.skipped.sort(), ['dev-dist', 'dist', 'server.js']);

    // Unsafe traversal paths are rejected
    assert.throws(() => cleanGeneratedArtifacts(tmpRoot, ['../outside']), /unsafe/i);
    assert.throws(
      () => cleanGeneratedArtifacts(tmpRoot, [path.resolve(tmpRoot, 'src')]),
      /unsafe/i
    );
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Phase 3 clean script resolves repo root regardless of caller cwd and supports repeated npm run clean', () => {
  const outsideCwd = fs.mkdtempSync(path.join(os.tmpdir(), 'bizemp-outside-cwd-'));
  const outsideDist = path.join(outsideCwd, 'dist');
  fs.mkdirSync(outsideDist, { recursive: true });
  fs.writeFileSync(path.join(outsideDist, 'keep.txt'), 'keep me');

  const repoDist = path.join(REPO_ROOT, 'dist');
  const distBackupRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bizemp-dist-backup-'));
  const hadDist = fs.existsSync(repoDist);
  if (hadDist) {
    fs.cpSync(repoDist, path.join(distBackupRoot, 'dist'), { recursive: true });
  }

  try {
    // Running clean.mjs from an unrelated working directory cleans REPO_ROOT, never outsideCwd/dist
    const scriptPath = path.join(REPO_ROOT, 'scripts', 'clean.mjs');
    const out = execFileSync(process.execPath, [scriptPath], {
      cwd: outsideCwd,
      encoding: 'utf8',
    });
    assert.ok(out.includes('Cleaned:') || out.includes('Nothing to clean'));
    assert.equal(fs.existsSync(path.join(outsideDist, 'keep.txt')), true);
    assert.equal(fs.existsSync(repoDist), false);

    // Repeated npm run clean with missing generated paths exits 0 cleanly and preserves source/assets
    const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const npmOut = execFileSync(npmCmd, ['run', 'clean'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    });
    assert.match(npmOut, /Nothing to clean|Cleaned:/);
    assert.equal(fs.existsSync(path.join(REPO_ROOT, 'src', 'App.tsx')), true);
    assert.equal(
      fs.existsSync(
        path.join(
          REPO_ROOT,
          'public',
          'assets',
          'aistudio',
          'Business_Empire_Bug_Audit_Repair_Prompt_dbdf76a3.md'
        )
      ),
      true
    );
  } finally {
    if (hadDist && fs.existsSync(path.join(distBackupRoot, 'dist'))) {
      fs.cpSync(path.join(distBackupRoot, 'dist'), repoDist, { recursive: true });
    }
    fs.rmSync(outsideCwd, { recursive: true, force: true });
    fs.rmSync(distBackupRoot, { recursive: true, force: true });
  }
});
