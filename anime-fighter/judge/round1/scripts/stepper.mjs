// frame-stepping helpers (game exposes G)
export async function freeze(page) { await page.evaluate(() => { const G = __game.G; G.speed = 0; G.paused = true; }); }
export async function stepN(page, n) {
  await page.evaluate(async n => { const G = __game.G; for (let i = 0; i < n; i++) { G.paused = false; G.speed = 0; G.acc = 1000 / 60 + 0.01; await new Promise(r => requestAnimationFrame(() => r())); await new Promise(r => requestAnimationFrame(() => r())); G.paused = true; } await new Promise(r => requestAnimationFrame(() => r())); }, n);
}
export async function unfreeze(page) { await page.evaluate(() => { const G = __game.G; G.paused = false; G.speed = 1; }); }
