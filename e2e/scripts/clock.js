// Move the local server's review clock to ${DAYS} days after today (POST /dev/clock, local stack only).
// LOCKWORDS_API is passed by scripts/e2e.sh (the server the app uses).
const api = typeof LOCKWORDS_API !== 'undefined' && LOCKWORDS_API ? LOCKWORDS_API : 'http://localhost:8787';
const res = http.post(`${api}/dev/clock`, { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ days: Number(DAYS) }) });
if (res.status !== 200) throw new Error(`POST ${api}/dev/clock answered ${res.status}: ${res.body}`);
