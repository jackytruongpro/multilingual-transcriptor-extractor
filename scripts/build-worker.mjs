import { build } from 'esbuild';

await build({
  entryPoints: ['worker/index.js'],
  outfile: 'dist-worker/index.js',
  bundle: true,
  format: 'esm',
  target: 'es2022',
  platform: 'neutral',
  logLevel: 'info',
});
