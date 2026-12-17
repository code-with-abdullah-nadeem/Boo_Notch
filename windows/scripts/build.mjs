// Bundles the main process, preload and both renderer pages into dist/ with esbuild.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const out = path.join(root, 'dist');
const prod = process.env.NODE_ENV === 'production' || process.argv.includes('--prod');
fs.rmSync(out, { recursive: true, force: true });

const common = { bundle: true, sourcemap: prod ? false : 'inline', minify: prod, logLevel: 'info', absWorkingDir: root };

await build({
  ...common,
  entryPoints: { main: 'src/main/main.ts', preload: 'src/main/preload.ts' },
  outdir: out,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  external: ['electron'],
});

await build({
  ...common,
  entryPoints: { notch: 'src/renderer/notch/Notch.tsx', settings: 'src/renderer/settings/Settings.tsx' },
  outdir: path.join(out, 'renderer'),
  platform: 'browser',
  target: 'chrome130',
  format: 'iife',
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': JSON.stringify(prod ? 'production' : 'development') },
});

for (const page of ['notch', 'settings']) {
  fs.copyFileSync(path.join(root, 'src/renderer/html', `${page}.html`), path.join(out, 'renderer', `${page}.html`));
}
fs.cpSync(path.join(root, 'assets'), path.join(out, 'assets'), { recursive: true });
console.log('BOO built to', out);
