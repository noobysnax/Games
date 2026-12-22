// Turns an uploaded .html or .zip into a checked set of files, and packs a game into one offline page.
import path from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import { fail } from './util.js';

export const TYPES = {
  html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8', map: 'application/json; charset=utf-8', txt: 'text/plain; charset=utf-8', md: 'text/plain; charset=utf-8',
  xml: 'application/xml; charset=utf-8', csv: 'text/csv; charset=utf-8', atlas: 'text/plain; charset=utf-8', fnt: 'text/plain; charset=utf-8',
  glsl: 'text/plain; charset=utf-8', vert: 'text/plain; charset=utf-8', frag: 'text/plain; charset=utf-8', tmx: 'application/xml; charset=utf-8', tsx: 'application/xml; charset=utf-8',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', svg: 'image/svg+xml', ico: 'image/x-icon', ktx2: 'image/ktx2', hdr: 'application/octet-stream',
  mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4', webm: 'video/webm', mp4: 'video/mp4',
  woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf',
  wasm: 'application/wasm', glb: 'model/gltf-binary', gltf: 'model/gltf+json', obj: 'text/plain; charset=utf-8', mtl: 'text/plain; charset=utf-8',
  bin: 'application/octet-stream', data: 'application/octet-stream', pck: 'application/octet-stream', unityweb: 'application/octet-stream',
};
export const ext = (p) => path.posix.extname(p).slice(1).toLowerCase();
const MAX_FILES = 1500;
export const OFFLINE_LIMIT = 25 * 1024 * 1024;

/** @returns {{files: Map<string, Uint8Array>, entry: string, size: number}} */
export function readUpload(filename, buf, maxBytes) {
  const kind = ext(filename);
  const isZip = buf[0] === 0x50 && buf[1] === 0x4b;
  if (!isZip && (kind === 'html' || kind === 'htm')) {
    const text = new TextDecoder('utf-8').decode(buf);
    if (!/<[a-z!]/i.test(text)) fail(400, 'That file has no HTML in it. Export your game as a single .html file or a .zip.');
    return { files: new Map([['index.html', Buffer.from(buf)]]), entry: 'index.html', size: buf.length };
  }
  if (!isZip) fail(400, 'Upload an .html file, or a .zip that has an index.html inside.');

  let count = 0, total = 0;
  const skipped = [];
  let out;
  try {
    out = unzipSync(buf, {
      filter(f) {
        const name = f.name.replace(/\\/g, '/').replace(/^(\.\/)+/, '');
        if (name.startsWith('/') || name.split('/').includes('..')) fail(400, 'That zip has a file with an unsafe path.');
        if (name.endsWith('/') || /(^|\/)(__MACOSX|\.|node_modules\/)/.test(name)) return false;
        if (!TYPES[ext(name)]) { skipped.push(name); return false; }
        count++; total += f.originalSize;
        if (count > MAX_FILES) fail(400, `That zip has more than ${MAX_FILES} files. Upload only the built game.`);
        if (total > maxBytes * 2) fail(400, `Unzipped, that game is over ${Math.round(maxBytes * 2 / 1048576)} MB. Compress images and audio, then try again.`);
        return true;
      },
    });
  } catch (e) {
    if (e.statusCode) throw e;
    fail(400, 'That zip could not be opened. Zip the game folder again and retry.');
  }
  let files = new Map();
  for (const [raw, data] of Object.entries(out)) {
    const name = raw.replace(/\\/g, '/').replace(/^(\.\/)+/, '');
    const norm = path.posix.normalize(name);
    if (norm.startsWith('../') || norm.startsWith('/') || norm.includes('\0') || norm.length > 300 || /^[a-z]:/i.test(norm)) fail(400, 'That zip has a file with an unsafe path.');
    files.set(norm, data);
  }
  const indexes = [...files.keys()].filter((f) => /(^|\/)index\.html?$/i.test(f)).sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b));
  let entry = indexes[0];
  if (!entry) {
    const pages = [...files.keys()].filter((f) => /\.html?$/i.test(f));
    if (pages.length !== 1) fail(400, 'No index.html found in that zip. Name your main page index.html.');
    entry = pages[0];
  }
  // Lift the game out of a wrapping folder.
  const root = path.posix.dirname(entry);
  if (root !== '.') {
    files = new Map([...files].filter(([f]) => f.startsWith(`${root}/`)).map(([f, d]) => [f.slice(root.length + 1), d]));
    entry = path.posix.basename(entry);
  }
  let size = 0;
  for (const d of files.values()) size += d.length;
  // Build tools write "/assets/x.js"; here a game does not live at the site root, so make those relative.
  const html = strFromU8(files.get(entry));
  const fixed = html.replace(/(\s(?:src|href|poster)\s*=\s*["'])\/(?!\/)([^"'?#]+)/gi, (m, pre, p) => (files.has(p) ? `${pre}./${p}` : m));
  if (fixed !== html) files.set(entry, Buffer.from(fixed));
  return { files, entry, size, skipped };
}

const isLocal = (u) => u && !/^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(u);
const local = (files, from, u) => {
  if (!isLocal(u)) return null;
  let clean = u.split(/[?#]/)[0];
  try { clean = decodeURIComponent(clean); } catch { return null; }
  const p = clean.startsWith('/') ? clean.slice(1) : path.posix.normalize(path.posix.join(path.posix.dirname(from), clean));
  return files.has(p) ? p : null;
};
const dataUri = (p, bytes) => `data:${(TYPES[ext(p)] || 'application/octet-stream').replace('; ', ';')};base64,${Buffer.from(bytes).toString('base64')}`;
const IMPORT = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)(["'])(\.{0,2}\/[^"'\n]+)\2/g;

/**
 * Packs a game into one HTML string with no local file requests.
 * @returns {{html: string|null, needsInternet: boolean, reason?: string}}
 */
export function packGame(files, entry) {
  let total = 0;
  for (const d of files.values()) total += d.length;
  const text = (p) => strFromU8(files.get(p));
  const allCode = [...files.keys()].filter((f) => /\.(html?|js|mjs)$/i.test(f)).map(text);
  const needsInternet = allCode.some((c) => /<(?:script|link)[^>]+(?:src|href)\s*=\s*["']https?:|(?:from|import)\s*\(?\s*["']https?:|"imports"[\s\S]{0,2000}https?:/i.test(c));
  if (total > OFFLINE_LIMIT) return { html: null, needsInternet, reason: 'too big' };
  if (allCode.some((c) => /new\s+(?:Shared)?Worker\s*\(\s*["'](?!data:|blob:|https?:)/.test(c))) return { html: null, needsInternet, reason: 'uses a separate worker file' };

  const css = (src, from) => src
    .replace(/@import\s+(?:url\(\s*)?["']?([^"')\s;]+)["']?\s*\)?\s*;/gi, (m, u) => { const p = local(files, from, u); return p && p !== from ? css(text(p), p) : m; })
    .replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/gi, (m, q, u) => { const p = local(files, from, u); return p ? `url("${dataUri(p, files.get(p))}")` : m; });

  // Modules: point every local import at a made-up "pc:/file" name and let an import map supply the source.
  const modules = new Map();
  const moduleSource = (src, from) => src.replace(IMPORT, (m, pre, q, u) => {
    const p = local(files, from, u);
    if (!p) return m;
    addModule(p);
    return `${pre}${q}pc:/${p}${q}`;
  });
  const addModule = (p) => {
    if (modules.has(p)) return;
    modules.set(p, '');
    modules.set(p, moduleSource(text(p), p));
  };

  let html = text(entry);
  let imports = {};
  html = html.replace(/<script[^>]*type\s*=\s*["']importmap["'][^>]*>([\s\S]*?)<\/script>/gi, (m, json) => {
    try {
      const map = JSON.parse(json);
      for (const [k, v] of Object.entries(map.imports || {})) {
        const p = local(files, entry, v);
        if (p) addModule(p);
        imports[k] = p ? `pc:/${p}` : v;
      }
      return '';
    } catch { return m; }
  });
  html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (m, attrs, body) => {
    const src = /\ssrc\s*=\s*["']?([^"'\s>]+)["']?/i.exec(attrs);
    const isModule = /type\s*=\s*["']?module/i.test(attrs);
    if (!src) return isModule ? `<script${attrs}>${moduleSource(body, entry)}</script>` : m;
    const p = local(files, entry, src[1]);
    if (!p) return m;
    const code = isModule ? moduleSource(text(p), p) : text(p);
    return `<script${attrs.replace(src[0], ` src="data:text/javascript;charset=utf-8;base64,${Buffer.from(code).toString('base64')}"`).replace(/\s(?:integrity|crossorigin)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/gi, '')}></script>`;
  });
  html = html.replace(/<link\b[^>]*>/gi, (m) => {
    const href = /\shref\s*=\s*["']?([^"'\s>]+)["']?/i.exec(m);
    const p = href && local(files, entry, href[1]);
    if (!p) return m;
    if (/rel\s*=\s*["']?(?:modulepreload|preload|prefetch|manifest)/i.test(m)) return '';
    if (/rel\s*=\s*["']?stylesheet/i.test(m)) return `<style>${css(text(p), p).replace(/<\/style/gi, '<\\/style')}</style>`;
    return m.replace(href[1], () => dataUri(p, files.get(p)));
  });
  html = html.replace(/<(?:img|audio|video|source|image|track|embed)\b[^>]*>/gi, (tag) => tag.replace(/(\s(?:src|href|poster)\s*=\s*["'])([^"']+)/gi, (m, pre, u) => {
    const p = local(files, entry, u);
    return p ? pre + dataUri(p, files.get(p)) : m;
  }));
  html = html.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (m, a, body, z) => a + css(body, entry) + z);

  for (const [p, code] of modules) imports[`pc:/${p}`] = `data:text/javascript;charset=utf-8;base64,${Buffer.from(code).toString('base64')}`;
  let head = '';
  const assets = {};
  for (const [p, d] of files) if (!/\.(html?|js|mjs|css|map|md)$/i.test(p)) assets[p] = dataUri(p, d);
  if (Object.keys(assets).length) head += `<script>window.__pcFiles=${JSON.stringify(assets).replace(/</g, '\\u003c')}</script>`;
  if (Object.keys(imports).length) head += `<script type="importmap">${JSON.stringify({ imports }).replace(/</g, '\\u003c')}</script>`;
  return { html: injectHead(html, head), needsInternet };
}

/** Puts markup ahead of everything the game loads, without disturbing the doctype. */
export function injectHead(html, markup) {
  const at = /<head\b[^>]*>/i.exec(html) || /<html\b[^>]*>/i.exec(html) || /^\s*<!doctype[^>]*>/i.exec(html);
  if (!at) return markup + html;
  const i = at.index + at[0].length;
  return html.slice(0, i) + markup + html.slice(i);
}

export function imageKind(b) {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  return null;
}
