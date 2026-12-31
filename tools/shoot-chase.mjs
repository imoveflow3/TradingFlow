// Takes the still pictures of the home page chase that show while the moving one loads: chase.webp and chase-phone.webp.
// Needs the dev server (node tools/dev-server.mjs 8797) and playwright-core:  node tools/shoot-chase.mjs [port] [frames in]
import { writeFileSync } from 'fs'; import { createRequire } from 'module';
const { chromium } = createRequire(process.cwd() + '/')('playwright-core'), port = process.argv[2] || 8797, frames = +(process.argv[3] || 40);
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
await Promise.all([['chase.webp', 1600, 760, 1.2, .72], ['chase-phone.webp', 450, 650, 1.8, .7]].map(async ([name, w, h, dpr, q]) => {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr }); await p.goto(`http://localhost:${port}/privacy.html`);
  const s = await p.evaluate(async ([frames, q]) => {
    document.body.innerHTML = '<div id="b" style="position:fixed;inset:0"></div>'; const { startChase, steepest, dress } = await import('/chase.js'); dress(await (await fetch('/crew.bin')).arrayBuffer());
    let rows = []; for (let i = 0; i < 9 && !steepest(rows); i++) { rows = (await (await fetch('/api/board')).json()).rows.filter(r => r.hour?.o); await new Promise(r => setTimeout(r, 700)); }
    const drop = steepest(rows), c = await startChase(document.getElementById('b')); c.hold(); await c.course(rows.find(r => r.k === drop.k).hour, drop); c.hold(); c.run(frames); c.draw(); return c.canvas.toDataURL('image/webp', q);
  }, [frames, q]);
  const f = Buffer.from(s.split(',')[1], 'base64'); writeFileSync(new URL('../' + name, import.meta.url), f); console.log(name, Math.round(f.length / 1024), 'KB');
})); await b.close();
