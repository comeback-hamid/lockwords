// Make the learner ${USER_ID} ready for Make a sentence: B1, every seen word at stage 4, today's waiting round built
// again (POST /dev/practice-ready, local stack only). LOCKWORDS_API is passed by scripts/e2e.sh.
const api = typeof LOCKWORDS_API !== 'undefined' && LOCKWORDS_API ? LOCKWORDS_API : 'http://localhost:8787';
const res = http.post(`${api}/dev/practice-ready`, { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: USER_ID }) });
if (res.status !== 200) throw new Error(`POST ${api}/dev/practice-ready answered ${res.status}: ${res.body}`);
