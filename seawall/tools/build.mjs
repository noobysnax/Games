// Bundles everything (three.js and fonts included) into one offline page: dist/index.html
import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export async function bundle({ minify = true } = {}) {
  const out = await build({ entryPoints: [join(root, 'src/main.js')], bundle: true, format: 'esm', write: false, minify, target: 'es2021', legalComments: 'none' });
  const font = async (f, fam, w) => `@font-face{font-family:"${fam}";font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${(await readFile(join(root, 'node_modules/@fontsource', f))).toString('base64')}) format("woff2")}`;
  const fonts = (await Promise.all([font('saira-stencil-one/files/saira-stencil-one-latin-400-normal.woff2', 'Saira Stencil One', 400), font('saira-semi-condensed/files/saira-semi-condensed-latin-500-normal.woff2', 'Saira Semi Condensed', 500), font('saira-semi-condensed/files/saira-semi-condensed-latin-700-normal.woff2', 'Saira Semi Condensed', 700)])).join('\n');
  const js = out.outputFiles[0].text.replace(/<\/script/g, '<\\/script'), tag = '<script type="module" src="src/main.js"></script>'; let html = await readFile(join(root, 'index.html'), 'utf8'); if (!html.includes(tag) || !html.includes('/*FONTS*/')) throw new Error('index.html lost its script tag or font marker');
  return html.replace('/*FONTS*/', () => fonts).replace(tag, () => `<script type="module">\n${js}</script>`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const h = await bundle(); await mkdir(join(root, 'dist'), { recursive: true }); await writeFile(join(root, 'dist/index.html'), h); console.log(`dist/index.html ${(h.length / 1024).toFixed(0)} KB`); }
