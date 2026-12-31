// npm run build  ->  docs/app.js and docs/app.css (the data files in docs/data are made by data_script/make_demo_data.py)
import { build } from 'esbuild';
import { copyFileSync, mkdirSync } from 'node:fs';
mkdirSync('docs', { recursive: true });
await build({
  entryPoints: { app: 'src/main.tsx' }, outdir: 'docs', bundle: true, minify: true, format: 'iife',
  target: 'es2020', jsx: 'automatic', charset: 'utf8', legalComments: 'linked',
  define: { 'process.env.NODE_ENV': '"production"' }, loader: { '.svg': 'dataurl', '.png': 'dataurl' },
});
copyFileSync('src/index.html', 'docs/index.html');
