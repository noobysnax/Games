// Measures the sound in a real browser: every effect, voice and music track must make a clean, non-clipping signal.
// It can't judge whether anything sounds good; only ears can. NODE_PATH=$(npm root -g) node test/audio.mjs
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const srv = spawn(process.execPath, ['tools/serve.mjs', '8092'], { stdio: 'ignore' }); await new Promise(r => setTimeout(r, 400));
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); let bad = 0;
const measure = async (part, parts) => {
  const page = await browser.newPage(); page.on('pageerror', e => { bad++; console.log('pageerror', e.message); });
  await page.route('**/audiotest.html', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>a</title>' })); await page.goto('http://localhost:8092/audiotest.html');
  const res = await page.evaluate(async ([part, parts]) => {
    let an; const con = AudioNode.prototype.connect; AudioNode.prototype.connect = function (d, ...a) { if (d instanceof AudioDestinationNode) { an = an || new AnalyserNode(this.context, { fftSize: 8192 }); con.call(this, an); } return con.call(this, d, ...a); };
    const au = await import('/src/audio.js'), { ROSTER } = await import('/src/roster.js'); au.unlockAudio(); const buf = new Float32Array(8192);
    const listen = async ms => { let peak = 0, sum = 0, n = 0, nan = false; const t = performance.now(); while (performance.now() - t < ms) { await new Promise(r => setTimeout(r, 60)); an.getFloatTimeDomainData(buf); for (const v of buf) { if (!Number.isFinite(v)) nan = true; peak = Math.max(peak, Math.abs(v)); sum += v * v; n++; } } return { peak, rms: Math.sqrt(sum / n), nan }; };
    const jobs = [...Object.keys(au.SFX).filter(k => !['fx', 'superStart', 'superHit'].includes(k)).map(k => ['effect ' + k, () => au.play(k), 330]), ...ROSTER.map(d => ['voice ' + d.id, () => au.speak(d, 'attack'), 260]), ...ROSTER.map(d => ['super ' + d.id, () => au.play('superStart', d.id), 420]), ...au.TRACKS.map(k => ['music ' + k, () => { au.setHeat(1); au.startMusic(k); }, 2600])].filter((_, i) => i % parts === part);
    const out = []; for (const [n, f, ms] of jobs) { if (!n.startsWith('music')) au.stopMusic(); f(); out.push([n, await listen(ms)]); } return out;
  }, [part, parts]);
  await page.close(); return res;
};
const all = (await Promise.all([0, 1, 2, 3].map(i => measure(i, 4)))).flat(); await browser.close(); srv.kill();
for (const [n, r] of all) { const f = r.nan ? 'broken signal' : r.peak < 0.01 ? 'silent' : r.peak > 1 ? 'clips' : ''; if (f) { bad++; console.log('FAIL', n, f, r.peak.toFixed(3)); } }
const mus = all.filter(([n]) => n.startsWith('music')); console.log(mus.map(([n, r]) => `${n.slice(6)} ${(20 * Math.log10(r.rms)).toFixed(0)} dB`).join(', ')); console.log(`${all.length} sounds measured, loudest peak ${Math.max(...all.map(([, r]) => r.peak)).toFixed(2)}, ${bad} problems`); if (bad) process.exitCode = 1;
