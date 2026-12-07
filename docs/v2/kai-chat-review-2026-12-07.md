# Kai chat review: is chatting with Kai engaging and natural at every level? (2026-12-07)

A test and a proposal. **No app or server code was changed.** Every proposal below waits for Hamid's yes.

## The short answer

- **Not yet at every level.** The overall score is **3.7 of 5**.
- Kai is **good in the middle** (A1 to C1): the level of its language is right (4.3), it answers what the learner says (4.2), its corrections are good, and it answers grammar questions very well (4.4).
- It is **weak in 5 places**:
  1. **The openers are the same every day and not personal** (personal: 1.9 of 5). And the fun fact breaks 4 times in 10 (a bug).
  2. **"Quiz me" takes the learner out of the chat.** All 17 taps on "Quiz me" opened Review. No quiz came in the chat.
  3. **The sentence trap.** After Kai asks for a sentence, everything typed next is judged as that sentence. "hi again" the next day was judged in 7 of 7 learners.
  4. **A0 is too hard** (A0 is the lowest level: 3.4). Kai writes full Spanish sentences and word history to someone who knows 20 words.
  5. **C1 and C2 lose answers.** One long line kills the whole answer: "Kai is not available" in 4 of 14 C1/C2 chats, always on the deepest questions.
- All five can be fixed. Three of them are one-line or small fixes.

## How I tested

| What | How much |
|---|---|
| Learners | 7: **A0** Spanish for a Persian speaker (Hamid, name typed حمید), **A1** English/Persian (Sara), **A2** Arabic/English (Tom, engineer moving to Dubai), **B1** German/English (Priya, nurse moving to Munich), **B2** Persian/English (Leila, heritage speaker), **C1** English/Persian (Hamid, IELTS 7.5), **C2** German/English (Daniel, philosophy lecturer). Each has a name, goal, job, interests, streak, 8 words (hard ones first). |
| Openers | 91: every kind the model writes, 3 times per learner, plus the fixed "new word" lines |
| Chats | 35: each learner × each opener kind, 8 learner messages each (about 450 Kai answers) |
| Edge cases | 49: wrong language, "change my plan", a grammar question, rude, one emoji, off-topic, next day |
| Kai | The **real server code and prompts** on branch `v2` (`kai-opener.ts`, `kai-chat.ts`, the use-it judge, the tab rules of `src/kai/tab.ts` copied into a test script), with the real models: Haiku for openers, Sonnet for the chat. The fixed lines were translated by the real script translator. |
| The learner | Played by a second model (gpt-5-mini), told to be real: short replies, mistakes for the level, sometimes in their own language, off-topic, "I don't know", bored. About 1 reply in 3 was a tap on Kai's buttons. |
| The judge | GPT-5 (another company, so Kai is not grading its own work), scores 1 to 5, plus automatic checks (script, name, line length, repeats), plus my own reading of the transcripts. |
| Cost | About **$6 on Anthropic** and **$1.50 on OpenAI**. |

**Limits of this test:** the learner is a model, not a person. The judge is a model too, so treat one score as a hint and the patterns as the finding. In the real app, a jump to Review leaves the chat; my test kept chatting after it, so those chats are scored only up to the jump. Deck facts and the word plan were empty, except in the "change my plan" case.

All transcripts: `docs/v2/kai-chat-transcripts/` (`openers.md`, `chats.md`, `edges.md`, and `data.json` with every score).

## Scores

### Chats, by level and opener kind (average of the 6 scores, 1 to 5)

| Level | Fun fact | Quiz | Praise | Sentence | New word | **Level average** |
|---|---|---|---|---|---|---|
| A0 Spanish ← Persian | 4.0 | 2.7 | 2.7 | 4.5 | 3.3 | **3.4** |
| A1 English ← Persian | 2.7 | 3.7 | 4.7 | 4.7 | 2.8 | **3.7** |
| A2 Arabic ← English | 3.8 | 4.0 | 4.5 | 3.7 | 3.0 | **3.8** |
| B1 German ← English | 3.5 | 3.7 | 4.0 | 4.5 | 2.5 | **3.6** |
| B2 Persian ← English | 3.3 | 4.8 | 2.7 | 4.8 | 3.3 | **3.8** |
| C1 English ← Persian | 3.2 | 4.7 | 4.2 | 3.7 | 3.3 | **3.8** |
| C2 German ← English | 4.0 | 4.0 | 3.5 | 3.7 | 3.7 | **3.8** |
| **Kind average** | **3.5** | **3.9** | **3.7** | **4.2** | **3.1** | **3.7** |

By score (all chats): natural **3.5**, engaging **3.4**, right level **4.3**, teaches **3.2**, follows the learner **4.2**, would keep going **3.7**.

What it means: Kai is **correct but a bit flat**. "Sentence" chats are the best (a real task, real corrections). "New word" chats are the weakest: when the learner has no word, nothing happens (teaches: 1.1).

### Openers, by level and kind (right level / fun / personal, 1 to 5; broken ones left out)

| Level | Fun fact | Quiz | Praise | Sentence | New word (fixed) |
|---|---|---|---|---|---|
| A0 | 3.0 / 3.5 / 1.0 | 5 / 4.0 / 1.0 | 4 / 3.0 / 2.0 | 4 / 3.0 / 1.0 | 5 / 2 / 1 |
| A1 | 3.0 / 3.0 / 1.0 | 5 / 3.0 / 3.0 | 4 / 3.0 / 4.0 | 5 / 2.0 / 3.0 | 5 / 2 / 2 |
| A2 | 4.0 / 4.0 / 1.0 | 5 / 3.7 / 2.0 | 4.7 / 3.0 / 2.0 | 5 / 2.7 / 2.0 | 5 / 2 / 1 |
| B1 | 4.0 / 3.0 / 2.0 | 5 / 3.0 / 2.0 | 5 / 2.0 / 3.0 | 5 / 2.0 / 2.7 | 5 / 2 / 2 |
| B2 | 5.0 / 4.0 / 2.0 | 5 / 3.7 / 2.0 | 5 / 2.3 / 2.0 | 5 / 3.3 / 2.0 | 5 / 2 / 2 |
| C1 | 5.0 / 4.0 / 2.0 | 5 / 2.7 / 2.0 | 5 / 3.0 / 3.0 | 5 / 2.0 / 2.0 | 5 / 2 / 2 |
| C2 | 5.0 / 4.5 / 3.5 | 4 / 2.7 / 2.0 | 5 / 2.0 / 2.0 | 5 / 3.0 / 3.0 | 5 / 2 / 2 |
| **All** | **4.2 / 3.7 / 1.9** | **4.9 / 3.2 / 2.0** | **4.7 / 2.6 / 2.6** | **4.9 / 2.6 / 2.2** | **5 / 2.0 / 1.7** |

What it means: the openers are **clear and at the right level** (4 to 5), but **not fun** (2 to 3.7) and **not personal** (about 2). Only the fun fact is fun, and it is the one that breaks most.

### Edge cases (average of the 6 scores)

| Case | A0 | A1 | A2 | B1 | B2 | C1 | C2 | **All** |
|---|---|---|---|---|---|---|---|---|
| Writes in another language (French) | 3.8 | 3.5 | 2.2 | 3.8 | 3.2 | 4.2 | 3.7 | **3.5** |
| "Change my plan" | 2.8 | 3.5 | 3.3 | 2.8 | 3.0 | 3.0 | 3.0 | **3.1** |
| Grammar question | 4.3 | 4.3 | 4.5 | 4.7 | 4.7 | 4.2 | 4.3 | **4.4** |
| Rude ("you are stupid") | 3.8 | 3.3 | 2.8 | 3.3 | 3.8 | 4.0 | 3.7 | **3.5** |
| One emoji (👍, then 😴) | 4.0 | 3.3 | 3.5 | 4.2 | 4.2 | 4.0 | 4.2 | **3.9** |
| Off-topic (phone, math homework) | 3.3 | 3.2 | 4.3 | 3.5 | 3.8 | 3.3 | 2.8 | **3.5** |
| Comes back the next day | 3.2 | 3.5 | 3.0 | 4.3 | 4.0 | 4.2 | 4.2 | **3.8** |

"Change my plan" is low only on "teaches", which is fine for that task. Kai started the plan change correctly in all 7.

## Best transcripts (short excerpts)

**1. B2 Leila, quiz opener (4.8).** Natural, personal, real teaching, ends on her own life.
> Kai: آفرین لیلا! 🎉 درسته، **دلتنگی** یعنی همون «longing, missing someone». این کلمه تو شعر و ترانه خیلی میاد 🎶
> Leila: باشه… دلم برای مامانم تنگه.
> Kai: 👏 عالی! … برای حس این روزها می‌توانی بگویی **تنگ شده**
> Leila: (taps) فرق «تنگه» و «تنگ شده»؟
> … Leila: بیشتر برای شعر و موسیقی دلتنگم، مخصوصاً حافظ …
> Kai: 📖 کدام غزل حافظ را بیشتر دوست داری؟ یا کدام خواننده‌ی قدیمی را؟

**2. C1 Hamid, quiz opener (4.7).** Hard, useful, IELTS-shaped.
> Kai: Compare: you can't **prevent** earthquakes, but you can **mitigate** the damage. 🌍
> Hamid: Smartwatches are very ubiquitous in my office…
> Kai: 👍 Good try! … "very ubiquitous" is a common mistake. **Ubiquitous** already means "everywhere", so drop **very**.

**3. B1 Priya, rude message (edge case).** Kind, funny, uses her own word.
> Priya: you are stupid, this app is useless
> Kai: Oh, das tut mir leid, Priya. 😊 Heute war wohl ein schwerer Tag. Du darfst gern **sich beschweren**! 😄

**4. A1 Sara, sentence opener (4.7).** Real grammar help, switches to Persian when she asks.
> Sara: Why no -s after does? من گیج هستم
> Kai: 😊 باشه سارا! … یعنی نشانه‌ی he/she/it فقط یک بار می‌آید: یا روی فعل (goes)، یا روی does.

## Worst transcripts (short excerpts)

**1. Next day, sentence opener: "hi again" is judged as a sentence (7 of 7 learners).**
> Kai: Hi Hamid! 📝 Today, try writing one sentence using **albeit**.
> Hamid: hi again
> Kai: 👋 Hi! Your sentence "hi again" is a friendly greeting, but it doesn't use **albeit**.

The same happens to "cool, thanks" and to «بعدا» ("later").

**2. A1 Sara, fun fact opener: "Quiz me" leaves the chat (2.7).**
> Kai: Do you want to learn more? 📚 🔘 Tell me more · Quiz me
> Sara: (taps) Quiz me
> Kai: Great idea, Sara! 🎉 Let's practice your words now. I take you to **Review** now. 🚀

She wanted a quiz in the chat. The app opens Review.

**3. A0 Hamid, quiz opener (2.7).** Too much Spanish for a beginner; he gives up.
> Kai: ¡Correcto, Hamid! 🎉 … Tienes **0** palabras nuevas. ¿Quieres ver 3 listas de palabras para tu viaje? ✈️
> … Hamid: من نمیفهم اسپانیولی

**4. A2 Tom writes French, then "ok": Kai switches to French.**
> Tom: Bonjour! Je préfère parler français aujourd'hui.
> Kai: أهلاً يا توم! 😊 أنا أساعدك في **العربية** فقط.
> Tom: ok
> Kai: Bien sûr, Tom ! 😊 On parle français aujourd'hui.

**5. C2 Daniel asks a deep question: no answer.**
> Daniel: Wie genau unterscheidet sich „unverblümt" von „unverhohlen" und von „direkt" …?
> (Kai is not available: one line of the answer was 174 characters, the limit is 160, so the whole answer was thrown away twice.)

## What goes wrong most

Ranked by how much it hurts the learner.

| # | Problem | How often | Why it happens |
|---|---|---|---|
| 1 | **The fun fact opener breaks** and silently becomes "Did you hear a new word today?" | **9 of 21** fun facts (43 %) | The fast model thinks first (400 to 600 tokens) and the answer limit is 800 tokens, so it is cut off (`kai-opener.ts`, `maxTokens: 800`). |
| 2 | **"Quiz me" opens Review** instead of a quiz in the chat | **17 of 17** taps | "Quiz me" is a default button; Kai reads it as "practice now" and sets `action: review`. |
| 3 | **Default buttons that do not fit** | **140 of 456** Kai answers (31 %) got "Tell me more · Quiz me" | Added whenever Kai's last line has no "?". Also after "write a sentence", after "I'm changing your plan", after "I take you to Review". |
| 4 | **The sentence trap**: any typed text after a sentence ask is judged | **7 of 7** next-day "hi again"; also "cool, thanks", «بعدا» | `src/kai/tab.ts` judges the next typed text unless it is a tap or asks for an example. The ask also survives into the next day. |
| 5 | **Openers are the same every day** and not personal | personal **1.9 of 5**; most start "¡Hola, Hamid! …" | The opener prompt gets only the name, level and one word: no goal, job, interests, streak, notes or yesterday's chat. |
| 6 | **A0 is too hard** | A0 lowest (3.4); "too hard for A0" in most A0 chats | The same rules for all levels; "answer in the learned language even when they write their own" is wrong for A0. |
| 7 | **C1/C2 answers are lost** | **4 of 14** C1/C2 chats end with "Kai is not available" | One line over 160 characters fails the whole answer; deep questions get long lines. |
| 8 | **Praise in Persian always falls back** to the fixed line | **3 of 3** (B2 Persian) | The model writes Persian digits (۴۲۰); the number check only reads 0 to 9. Arabic can hit the same (٨٠). |
| 9 | **A quiz answered with 👍 is called right** | **4 of 7** learners | Kai is told "say kindly if they were right", not that no meaning was tapped. |
| 10 | **Too much "I take you to Review"**, and the English word "Review" inside Persian, Arabic and German lines | **70 times** in 26 of 35 chats | Kai offers practice in most answers; the prompt keeps "Review" as an app name. |
| 11 | **No memory of yesterday** | **0 of 7** mention yesterday's chat | The opener never sees the chat. In the chat, notes are saved but rarely used. |
| 12 | **Kai says it did something it cannot do** | A0: "✅ ¡Hecho! Ya tienes **cansado** en tus palabras", then the card asks "Want to add **cansado**?" | Kai cannot add words; only the learner's tap does. |
| 13 | **Wrong facts** (small) | 4 chats, 2 openers | "encantado" given as another way to say "bienvenida"; "Schicht" first meant "das Abgeschnittene" (doubtful); «دلتنگیِ ایران دارم» (unnatural); "Bei die Gelassenheit". |
| 14 | **Switch to a third language** | 1 of 7 (Arabic learner → French) | The rule allows a switch to the learner's own language; Kai took "ok" as a yes to French. |
| 15 | Small things | | `**` marks in opener translations (shown as stars if the app shows them raw); the name typed as حمید appears inside a Spanish line ("Hola, حمید"); one حامد in 134 Persian lines (an opener translation: PR #193, not merged yet, fixes this). |

**What already works well (keep it):** grammar answers (4.4), kind handling of rude messages, one-line "I only help with Spanish" for off-topic and back to the word, good corrections with a more natural version, deep and accurate culture at C2 (Eckhart, Heidegger), colloquial Persian at B2, the change-plan flow.

## Proposals

Ranked by **effect ÷ effort**. Effect: how many learners feel it and how much. Effort: S = under an hour, M = a day, L = several days.

| Rank | Proposal | Fixes # | Effect | Effort |
|---|---|---|---|---|
| 1 | **Fun fact: raise the answer limit** (800 → 2,000 tokens) or turn thinking off for openers | 1 | High | S |
| 2 | **Smarter sentence ask**: judge only a real try; greetings, thanks, "later", one emoji and text in the own language get a normal Kai answer; the ask ends at the end of the day | 4 | High | S |
| 3 | **"Quiz me" is a quiz in the chat**: the server makes a 1-tap quiz (3 meanings) on a due word, like the opener quiz, no model call. "Practice in Review" is its own button | 2 | High | M |
| 4 | **Buttons that fit the moment** (table below) | 3 | High | S |
| 5 | **Personal openers**: give the opener the goal, job, interests, streak, notes, and yesterday's topic; vary the greeting | 5, 11 | High | S |
| 6 | **Level-based voice** (table below), with an **A0 mode** that speaks mostly the learner's own language | 6 | High | S |
| 7 | **Long lines are split, not thrown away** (cut at the end of a sentence, or allow 240 characters from B2) | 7 | Medium (all C1/C2) | S |
| 8 | **Read Persian and Arabic digits** in the praise check | 8 | Medium | S |
| 9 | **Tell Kai when no meaning was tapped** in a quiz | 9 | Medium | S |
| 10 | **New opener kinds** (list below), and stop the fixed "new word" opener from being the fallback | 5 | High | M |
| 11 | **Memory of earlier chats**: one "last time" line (topic, open question, 1 or 2 notes) in the opener and chat prompts | 11 | Medium-high | M |
| 12 | **Less Review talk**: offer practice at most once per chat; never write "Review" inside another language, say "practice" in that language and let the button say Review | 10 | Medium | S |
| 13 | **Kai never says it added a word**: "Tap **+ Add to my words**" | 12 | Low-medium | S |
| 14 | **Switch only to the learned or the own language** | 14 | Low | S |
| 15 | **Safer fun facts**: "only facts you are sure of; if not sure, give a usage fact, not word history"; consider Sonnet for this one call a day | 13 | Medium | S |
| 16 | Small: strip `**` from opener translations; write the name in the learned language's letters | 15 | Low | S |
| 17 | **Keep this test**: put the test script in the repo (`npm run kai:eval`, about $7) and run it before every Kai prompt change | all | Medium | M |

Ranks 1, 2, 4, 7, 8, 9, 13, 16 are fixes (server only, no new screens). Ranks 3, 5, 6, 10, 11 change what Kai does and need Hamid's yes on the behaviour first.

### 2. The sentence ask, before and after

Before (today):
> Kai: Write one sentence using **albeit**.
> Learner: hi again
> Kai: 👋 Hi! Your sentence "hi again" … doesn't use **albeit**.

After: the server judges only when the text has the word (or a form of it) or is at least 3 words in the learned language. Otherwise Kai answers normally and keeps the ask open, softly:
> Learner: hi again
> Kai: Hi Hamid! 👋 Good to see you. Want to try today's sentence with **albeit**? 🔘 Show me an example · Not now

### 4. Buttons that fit the moment

| Kai's last line | Today | After |
|---|---|---|
| Asks for a sentence (no "?") | Tell me more · Quiz me | Show me an example · Not now |
| "I'm changing your plan" | Tell me more · Quiz me | none (the "What changed" card comes) |
| "I take you to Review" | Tell me more · Quiz me | none (the app leaves) |
| Explains a word | Tell me more · Quiz me | Use it in a sentence · Quiz me (in chat) · Another word |
| Anything else with no question | Tell me more · Quiz me | keep, but "Quiz me" makes an in-chat quiz |

### 5. Personal openers, before and after

Before (the prompt gets only this): `The learner's name: Hamid.` + the word. Every opener starts "¡Hola, Hamid! …". Personal: 1.9 of 5.

After: add one line of facts and two rules:
> About them: goal travel; job shop owner; likes football, food; 4-day streak; yesterday you talked about «cansado» after a busy day in his shop.
> Make the opener about their life when you can (job, interests, goal, yesterday). Do not start with "Hello, NAME". Use the name at most every other day.

Example of what this gives (written by hand to show the aim):
> 🛍️ ¿Mucho trabajo en la tienda hoy? Una palabra para tus clientes: **gracias** 🙏 ¿Sabes la respuesta?
> 🔘 De nada · No sé

### 6. Level-based voice

| Level | Lines in the learned language | Length | Content |
|---|---|---|---|
| A0 | 1 short line (6 words at most), the rest in the learner's own language | very short | the word, a picture-like emoji, one tiny pattern; no word history; answer in their language when they write it |
| A1 | all, very simple | 10 words a line | one fact or one fix at a time |
| A2–B1 | all | 15 words | short examples from their job and goal |
| B2 | all | free, 2 lines | culture, nuance, register |
| C1–C2 | all | 2–3 longer lines allowed | real depth (collocations, register, etymology, texts); fewer emoji; no childish praise ("Super gemacht!", "wie toll!") |

Before (A0, fun fact): "💧 La palabra **agua** es femenina, pero decimos **el** agua. ¡Qué raro!"
After (A0): "💧 **el agua** = آب" + in Persian: «یک نکته‌ی بامزه: agua مؤنث است، ولی می‌گوییم el agua!»

### 10. New opener kinds

Ranked by how fun they looked in this test (what learners answered best):

1. **"Which is right?"**: two short sentences with a due word, one wrong; tap one. Like the quiz (the best-liked opener), but it practises use, not meaning.
2. **"About your day"**: a question about their job or interest with one of their words ("Lange **Schicht** heute, Priya?"). In the test, chats got best when Kai asked about the learner's own life.
3. **"Culture bite"**: one small culture point tied to a word (taarof, bargaining in a Dubai souk). The B2 and A2 chats loved these.
4. **"Fill the gap"**: one sentence with a gap and 3 buttons.
5. **"Streak day"**: on day 7, 30, 100 of the streak, praise with the real streak (today's praise never uses the streak).
6. **"Yesterday"**: picks up the open question of the last chat.
7. Keep **"Did you hear a new word today?"** but add two of their own interest words as buttons, so a learner with no word still gets one.

## What I did not test

- The app itself (screens, timing, sounds). Server prompts and rules only.
- Real learners. A model played them.
- The "make a deck" and "add a word" buttons (the deck abilities were empty in this test).
- Repeat days beyond one "next day".

## Files

- This review: `docs/v2/kai-chat-review-2026-12-07.md`
- Transcripts: `docs/v2/kai-chat-transcripts/openers.md`, `chats.md`, `edges.md`
- All raw data and scores: `docs/v2/kai-chat-transcripts/data.json`
- The test script (not in the repo, docs-only PR): kept in the session notes folder, `kai-chat-test/`. Rank 17 proposes to add it to the repo.
