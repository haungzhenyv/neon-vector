import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

function copyDirRecursive(src, dest) {
  mkdirSync(dest, { recursive: true });
  for (const entry of readdirSync(src, { withFileTypes: true })) {
    const srcPath = join(src, entry.name);
    const destPath = join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      copyFileSync(srcPath, destPath);
    }
  }
}

const rootDir = resolve(process.cwd());
const distDir = join(rootDir, 'dist');
const indexHtml = join(distDir, 'index.html');

if (!existsSync(indexHtml)) {
  console.error('dist/index.html not found. Run "npm run build" first.');
  process.exit(1);
}

const remoteUrl = execFileSync('git', ['remote', 'get-url', 'origin'], {
  cwd: rootDir,
  encoding: 'utf8'
}).trim();

if (!remoteUrl) {
  console.error('Git remote "origin" is not configured.');
  process.exit(1);
}

const tempDir = mkdtempSync(join(rootDir, '.deploy-tmp-'));
try {
  copyDirRecursive(distDir, tempDir);
  writeFileSync(join(tempDir, '.nojekyll'), '');

  const runGit = (args) => execFileSync('git', args, { cwd: tempDir, stdio: 'inherit' });
  runGit(['init', '-b', 'gh-pages']);
  runGit(['config', 'user.name', 'haungzhenyv']);
  runGit(['config', 'user.email', '342939816+haungzhenyv@users.noreply.github.com']);
  runGit(['add', '.']);
  runGit(['commit', '-m', 'Deploy NEON VECTOR to GitHub Pages']);
  runGit(['remote', 'add', 'origin', remoteUrl]);
  runGit(['push', '--force', 'origin', 'gh-pages']);
  console.log('Successfully pushed built site to gh-pages branch.');
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
