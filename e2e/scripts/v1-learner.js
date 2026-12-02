// Turn the learner ${USER_ID} into a V1 learner: no plan, their started deck kept as a V1 deck
// (POST /dev/v1-learner, local stack only). LOCKWORDS_API is passed by scripts/e2e.sh.
const api = typeof LOCKWORDS_API !== 'undefined' && LOCKWORDS_API ? LOCKWORDS_API : 'http://localhost:8787';
const res = http.post(`${api}/dev/v1-learner`, { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: USER_ID }) });
if (res.status !== 200) throw new Error(`POST ${api}/dev/v1-learner answered ${res.status}: ${res.body}`);
