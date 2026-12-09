import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CLEAN_TARGETS, REPO_ROOT, cleanGeneratedArtifacts } from '../../scripts/clean.mjs';

function seedProtectedProjectFiles(rootDir: string) {
  const dirs = [
    path.join(rootDir, 'src', 'game'),
    path.join(rootDir, 'public', 'assets', 'aistudio'),
    path.join(rootDir, '.data'),
    path.join(rootDir, '.git', 'refs'),
  ];
  for (const dir of dirs) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const protectedFiles: Record<string, string> = {
    'src/App.tsx': 'export function App() { return null; }',
    'src/game/engine.ts': 'export const engine = true;',
    'public/favicon.svg': '<svg></svg>',
    'public/assets/aistudio/README.md': 'protected prompt asset',
    '.env': 'SESSION_SECRET=local-dev',
    '.env.local': 'VITE_CUSTOM=1',
    'firebase-applet-config.json': '{"projectId":"demo-project"}',
    'firestore.rules': "rules_version = '2';",
    'firebase-blueprint.json': '{"entities":{}}',
    '.data/multiplayer-db.json': '{"users":[]}',
    'package.json': '{"name":"business-empire"}',
    'bun.lock': '# lockfile',
    'package-lock.json': '{"lockfileVersion":3}',
    '.git/HEAD': 'ref: refs/heads/main\n',
    'server.ts': 'console.log("entry");',
    'vite.config.ts': 'export default {};',
  };

  for (const [relPath, contents] of Object.entries(protectedFiles)) {
    fs.writeFileSync(path.join(rootDir, ...relPath.split('/')), contents);
  }

  return Object.keys(protectedFiles);
}

test('Phase 3 clean script removes only generated outputs and protects source, public assets, env, Firebase config, saves, lockfiles, and git metadata', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bizemp-clean-isolated-'));
  try {
    // Seed generated artifacts
    fs.mkdirSync(path.join(tmpRoot, 'dist', 'assets'), { recursive: true });
    fs.writeFileSync(path.join(tmpRoot, 'dist', 'index.html'), '<html>dist</html>');
    fs.writeFileSync(path.join(tmpRoot, 'dist', 'assets', 'main.js'), 'console.log(1);');

    fs.mkdirSync(path.join(tmpRoot, 'dev-dist'), { recursive: true });
    fs.writeFileSync(path.join(tmpRoot, 'dev-dist', 'sw.js'), '// dev sw');
    fs.writeFileSync(path.join(tmpRoot, 'server.js'), '// compiled server');

    const protectedRelPaths = seedProtectedProjectFiles(tmpRoot);

    // First clean removes generated outputs cleanly
    const firstRun = cleanGeneratedArtifacts(tmpRoot, CLEAN_TARGETS);
    assert.deepEqual([...firstRun.removed].sort(), ['dev-dist', 'dist', 'server.js']);
    assert.equal(fs.existsSync(path.join(tmpRoot, 'dist')), false);
    assert.equal(fs.existsSync(path.join(tmpRoot, 'dev-dist')), false);
    assert.equal(fs.existsSync(path.join(tmpRoot, 'server.js')), false);

    // All protected files, Firebase configs, player saves, lockfiles, and .git remain intact
    for (const relPath of protectedRelPaths) {
      assert.equal(
        fs.existsSync(path.join(tmpRoot, ...relPath.split('/'))),
        true,
        `Protected path must remain intact: ${relPath}`
      );
    }

    // Repeated clean when paths are already missing succeeds without error
    const secondRun = cleanGeneratedArtifacts(tmpRoot, CLEAN_TARGETS);
    assert.deepEqual(secondRun.removed, []);
    assert.deepEqual([...secondRun.skipped].sort(), ['dev-dist', 'dist', 'server.js']);

    // Unsafe traversal, current-dir, and absolute paths are rejected
    assert.throws(() => cleanGeneratedArtifacts(tmpRoot, ['../outside']), /unsafe/i);
    assert.throws(() => cleanGeneratedArtifacts(tmpRoot, ['.']), /outside root/i);
    assert.throws(
      () => cleanGeneratedArtifacts(tmpRoot, [path.resolve(tmpRoot, 'src')]),
      /unsafe/i
    );
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Phase 3 clean script CLI runs safely in an isolated project copy regardless of caller cwd and never deletes real repo dist/', () => {
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'bizemp-clean-cli-'));
  const isolatedRepo = path.join(sandbox, 'repo-copy');
  const outsideCwd = path.join(sandbox, 'outside-cwd');

  try {
    // Copy scripts/clean.mjs into an isolated temporary project root so real REPO_ROOT/dist is never deleted
    fs.mkdirSync(path.join(isolatedRepo, 'scripts'), { recursive: true });
    fs.copyFileSync(
      path.join(REPO_ROOT, 'scripts', 'clean.mjs'),
      path.join(isolatedRepo, 'scripts', 'clean.mjs')
    );

    fs.mkdirSync(path.join(isolatedRepo, 'dist', 'assets'), { recursive: true });
    fs.writeFileSync(path.join(isolatedRepo, 'dist', 'index.html'), '<html>tmp dist</html>');
    fs.mkdirSync(path.join(isolatedRepo, 'dev-dist'), { recursive: true });
    fs.writeFileSync(path.join(isolatedRepo, 'dev-dist', 'sw.js'), '// tmp sw');
    fs.writeFileSync(path.join(isolatedRepo, 'server.js'), '// tmp server');
    const protectedRelPaths = seedProtectedProjectFiles(isolatedRepo);

    fs.mkdirSync(path.join(outsideCwd, 'dist'), { recursive: true });
    fs.writeFileSync(path.join(outsideCwd, 'dist', 'keep.txt'), 'keep me');

    const isolatedScript = path.join(isolatedRepo, 'scripts', 'clean.mjs');
    const firstOut = execFileSync(process.execPath, [isolatedScript], {
      cwd: outsideCwd,
      encoding: 'utf8',
    });
    assert.match(firstOut, /Cleaned:/);
    assert.equal(fs.existsSync(path.join(isolatedRepo, 'dist')), false);
    assert.equal(fs.existsSync(path.join(isolatedRepo, 'dev-dist')), false);
    assert.equal(fs.existsSync(path.join(isolatedRepo, 'server.js')), false);
    assert.equal(fs.existsSync(path.join(outsideCwd, 'dist', 'keep.txt')), true);

    for (const relPath of protectedRelPaths) {
      assert.equal(
        fs.existsSync(path.join(isolatedRepo, ...relPath.split('/'))),
        true,
        `Protected path deleted by CLI clean: ${relPath}`
      );
    }

    // Repeated execution exits 0 cleanly with idempotent output
    const secondOut = execFileSync(process.execPath, [isolatedScript], {
      cwd: outsideCwd,
      encoding: 'utf8',
    });
    assert.match(secondOut, /Nothing to clean/);
  } finally {
    fs.rmSync(sandbox, { recursive: true, force: true });
  }
});
