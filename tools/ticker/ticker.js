// Wakes the site every five minutes so alerts go out on time. Deploy: npx wrangler deploy (from this folder)
export default { async scheduled() { const r = await fetch('https://tradingflow.pages.dev/api/tick'); console.log(r.status, (await r.text()).slice(0, 200)); } };
