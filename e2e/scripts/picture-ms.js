// Make the local server's stand-in pictures take ${MS} milliseconds (POST /dev/fixture-picture-ms, local stack only),
// so "Making your plan" lasts long enough to close the app during it. LOCKWORDS_API is passed by scripts/e2e.sh.
const api = typeof LOCKWORDS_API !== 'undefined' && LOCKWORDS_API ? LOCKWORDS_API : 'http://localhost:8787';
const res = http.post(`${api}/dev/fixture-picture-ms`, { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ms: Number(MS) }) });
if (res.status !== 200) throw new Error(`POST ${api}/dev/fixture-picture-ms answered ${res.status}: ${res.body}`);
