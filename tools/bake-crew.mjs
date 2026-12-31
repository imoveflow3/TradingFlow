// Grows the clothes and the dog and saves them as crew.bin. Run it again after changing the hoodie, trousers or dog shape in cast.js.
// Needs the dev server (node tools/dev-server.mjs 8797) and playwright-core:  node tools/bake-crew.mjs [port]
import { writeFileSync } from 'fs'; import { createRequire } from 'module';
const { chromium } = createRequire(process.cwd() + '/')('playwright-core'), port = process.argv[2] || 8797;
const b = await chromium.launch({ channel: 'chrome' }), p = await b.newPage(); await p.goto(`http://localhost:${port}/privacy.html`);
const out = await p.evaluate(async () => { const c = await import('/cast.js?bake'); const t = performance.now(); c.makeRider('man', .02); c.makeDog(0, .0175); const ms = performance.now() - t, u = new Uint8Array(c.undress()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return { ms, h: [...new Uint32Array(u.buffer, 0, 6)], s: btoa(s) }; });
writeFileSync(new URL('../crew.bin', import.meta.url), Buffer.from(out.s, 'base64')); console.log('grown in', Math.round(out.ms), 'ms. Points and corners:', out.h.join(' ')); await b.close();
