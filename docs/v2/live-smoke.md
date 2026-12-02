# Smoke test of the live V2 server

Run by the Join stream on 2026-12-02, 18:22 to 18:29 UTC, against **https://lockwords-rhaic.ondigitalocean.app** (the `v2` server on the live app, deployment 35e7174b). Through the routes only, the way the app calls them. Nothing in the cloud was changed by hand; no other learner's data was read or touched.

## Result: everything passed
| Check | Result |
|---|---|
| Guest sign-in, as the app does it | 200. `GET /v1/me` knows the guest. |
| The plan is made | `ready` in **61 s** (first run) and **74 s** (second run). 45 decks, `goalWords` 1200, "Ready for your interview on 20 January." |
| The plan comes from a real template | Yes, `en-b1-b2-work`: **44 of the 45 deck titles are the template's 44 titles**. The 45th is the tailored first deck, "Your product design interview". The server does not send the template's name, so this is read from the titles. |
| First deck: pictures and word sounds | All 10 cards of the first round had a picture and a sound. A picture answered 200, `image/webp`, 4,874 bytes. A sound answered 200, `audio/mpeg`, 7,629 bytes. |
| The first round | 10 cards and the 2 quick checks (pick the meaning after card 3, fill the gap after card 7). |
| Got it, Hard, Too easy | 200 each. Too easy brought a spare word (`replacement`). |
| Both quick-check answers | 200, `correct: true`. |
| Undo | 200, the card came back; swiping it again worked. |
| Learn 5 more | 200, 6 items (the 5 new ones and the one today's "Too easy" freed). |
| Summary, memory, profile | 200. 8 Got it, 1 Hard, 1 Too easy; memory 18 new, 9 learning. |
| A deck page and one card | 200. `state: ready`, 28 words, every `cardReady` true. |
| One Kai plan change | Kai answered in 3 s with a `planChange`. The change was **done in 22 s**: 43 decks made harder. Kai's "what changed" turn came with "Change something else" and "Show my plan". |
| Background jobs run in the cloud | Yes. **Decks 2 and 3 were ready 61 s after the plan was ready**, with nobody asking. After the plan change, the changed first deck was prepared again by itself and was ready about 90 s later. |
| Speed | A normal route answers in 120 to 600 ms from this Mac. Kai's chat turns take about 3 s. `/health` 250 ms. |

## Things to know
- **Two test learners were made, not one.** The session that ran the test restarted in the middle of the first run, right after the plan-change request, and the first guest's login was only in memory. A second guest ran the two parts still missing (the plan change to its end, and decks 2 and 3). Both are guests named "Smoke Test": `5f022f61-1ecd-41e9-862b-ded63a76c9bd` and `4ba19f31-2679-4ef3-afb7-7ee11862f58f`. They can be removed when wanted. The first guest's plan change was started and never read to its end by this test.
- **A plan change also replaces a ready deck that is not started.** In the second run no word was swiped before the change, so the ready first deck became a new deck and was "preparing" for about 90 seconds. That follows the contract (only started decks are kept). In the app a learner reaches the Kai button after the first round, so their first deck is already started. Said here so nobody is surprised.
- Not tested here: a second day (due words), an own deck, adding a single word, the old TestFlight app against this server (see `docs/v2/join-findings.md`, section 2), and load.

## Run 1: profile, plan, first round, review routes, deck page, Kai's opening (guest 5f022f61…)
| At (s) | Request | Sent | Status | Time | Answer (shortened) |
|---|---|---|---|---|---|
| 0.0 | `POST (Supabase) /auth/v1/signup`<br>guest sign-in |  | 200 | 1103 ms | guest 5f022f61-1ecd-41e9-862b-ded63a76c9bd, anonymous true |
| 1.1 | `GET /v1/me`<br>who am I |  | 200 | 668 ms | {"id":"5f022f61-1ecd-41e9-862b-ded63a76c9bd","isGuest":true,"createdAt":"2026-12-02T18:22:50.409Z"} |
| 1.8 | `PUT /v1/profile`<br>profile | `{"learningLanguage":"en","nativeLanguage":"es","level":"intermediate","knownWords":2800,"cefr":"B1","goal":"wo…` | 200 | 220 ms | {"learningLanguage":"en","nativeLanguage":"es","level":"intermediate","knownWords":2800,"cefr":"B1","goal":"work","goalOther":null,"interests":[],"exam":null,"wordsPerDay":10,"appLanguage":null} |
| 2.0 | `PUT /v1/profile/chat`<br>chat answers | `{"name":"Smoke Test","occupation":"product designer at a bank","targetDate":"2027-01-20","targetNote":"Be read…` | 200 | 211 ms | {"name":"Smoke Test","occupation":"product designer at a bank","targetDate":"2027-01-20","targetNote":"Be ready for my job interview in English","firstWords":"words for my interview"} |
| 2.2 | `POST /v1/plan`<br>make the plan |  | 202 | 310 ms | {"state":"making","steps":[{"key":"pick","done":false},{"key":"tailor","done":false},{"key":"check","done":false},{"key":"first_deck","done":false},{"key":"pictures","done":false}]} |
| 6.5 | `GET /v1/plan/status`<br>steps done: pick |  | 200 | 197 ms | {"state":"making","steps":[{"key":"pick","done":true},{"key":"tailor","done":false},{"key":"check","done":false},{"key":"first_deck","done":false},{"key":"pictures","done":false}]} |
|  | **… 12 more polls like this, about every 4 seconds …** | | | |  |
| 62.9 | `GET /v1/plan/status`<br>steps done: pick,tailor,check,first_deck,pictures |  | 200 | 263 ms | {"state":"ready","steps":[{"key":"pick","done":true},{"key":"tailor","done":true},{"key":"check","done":true},{"key":"first_deck","done":true},{"key":"pictures","done":true}]} |
| 63.1 | **PLAN ready after 61 s** | | | |  |
| 63.1 | `GET /v1/plan`<br>the plan |  | 200 | 212 ms | {"goalWords":1200,"deckCount":45,"sentence":"Ready for your interview on 20 January.","wordsPerDay":10,"first6":["0 plan ready 27w Your product design interview (pic)","1 plan preparing 28w Job interviews: the basics","2 plan preparing 27w Strengths and achievements","3 plan skeleton 27w Describing your job","4 plan skeleton 28w… |
| 63.4 | `GET /v1/review`<br>first round |  | 200 | 281 ms | {"items":["card:user+pic+voice","card:design+pic+voice","card:feature+pic+voice","CHECK meaning: design [precio / error / diseño]","card:mobile app+pic+voice","card:portfolio+pic+voice","card:bank account+pic+voice","card:I've been working as a designer for+pic+voice","CHECK gap: I need a ______ to receive my salary. [bank accou… |
|  | **first round: 10 cards, 10 with a picture, 10 with a sound, 2 quick checks** | | | |  |
| 63.6 | `GET /pictures/<id>`<br>a word picture |  | 200 | 225 ms | image/webp, 4874 bytes |
| 63.9 | `GET /voices/<id>`<br>a word sound |  | 200 | 248 ms | audio/mpeg, 7629 bytes |
| 64.1 | `GET /pictures/<id>`<br>the first deck's picture |  | 200 | 79 ms | image/webp, 4874 bytes |
| 64.2 | `GET /v1/review/home`<br>Review home |  | 200 | 248 ms | {"newCount":10,"dueCount":0,"fromDeckTitle":"Your product design interview","fromDeckTitleTranslation":"Tu entrevista de diseño de producto","widgetCardOpen":true} |
| 64.4 | `POST /v1/cards/{id}/swipe`<br>got_it: user | `{"direction":"got_it"}` | 200 | 167 ms | {"id":"a306df54-fcf3-42e3-a38c-8feffb314ff0","stage":2,"known":false,"hard":false,"backInDays":3,"again":false} |
| 64.6 | `POST /v1/cards/{id}/swipe`<br>hard: design | `{"direction":"hard"}` | 200 | 150 ms | {"id":"06189894-cff7-4d97-8e9e-05224e579ae8","stage":1,"known":false,"hard":true,"backInDays":1,"again":false} |
| 64.8 | `POST /v1/cards/{id}/swipe`<br>got_it: feature | `{"direction":"got_it"}` | 200 | 320 ms | {"id":"677ec6b9-e1ed-4ee5-a291-d1447202e48c","stage":2,"known":false,"hard":false,"backInDays":3,"again":false} |
| 65.1 | `POST /v1/checks/{id}/answer`<br>quick check (meaning), the right option | `{"choice":2}` | 200 | 137 ms | {"correct":true,"stage":1} |
| 65.2 | `POST /v1/cards/{id}/swipe`<br>got_it: mobile app | `{"direction":"got_it"}` | 200 | 222 ms | {"id":"73e24ab2-05cb-447d-a014-7668c5fa3e51","stage":2,"known":false,"hard":false,"backInDays":3,"again":false} |
| 65.4 | `POST /v1/cards/{id}/swipe`<br>too_easy: portfolio | `{"direction":"too_easy"}` | 200 | 184 ms | {"id":"498c9857-d73c-42e5-bc4d-6133a0d7a359","stage":0,"known":true,"hard":false,"backInDays":null,"again":false,"replacement":{"id":"243d1e35-890a-4e48-b238-153e587e1e32","deckId":"b84050a2-6fe1-4669-aebf-06bb1f4f41fd","word":"iterate"}} |
| 65.6 | `POST /v1/cards/{id}/swipe`<br>got_it: bank account | `{"direction":"got_it"}` | 200 | 149 ms | {"id":"34831586-83a8-4aa9-8d8e-d5f0cf293e7e","stage":2,"known":false,"hard":false,"backInDays":3,"again":false} |
| 65.8 | `POST /v1/cards/{id}/swipe`<br>got_it: I've been working as a designer for | `{"direction":"got_it"}` | 200 | 325 ms | {"id":"757284b9-69b3-404c-95a7-6910de0928d3","stage":2,"known":false,"hard":false,"backInDays":3,"again":false} |
| 66.1 | `POST /v1/checks/{id}/answer`<br>quick check (gap), the right option | `{"choice":0}` | 200 | 118 ms | {"correct":true,"stage":2} |
| 66.2 | `POST /v1/cards/{id}/swipe`<br>got_it: user experience | `{"direction":"got_it"}` | 200 | 129 ms | {"id":"acdeaa03-6858-4917-857c-88e68569b11c","stage":2,"known":false,"hard":false,"backInDays":3,"again":false} |
| 66.3 | `POST /v1/cards/{id}/swipe`<br>got_it: user research | `{"direction":"got_it"}` | 200 | 166 ms | {"id":"98f389e0-6a18-421f-8ec8-623729ce99da","stage":2,"known":false,"hard":false,"backInDays":3,"again":false} |
| 66.5 | `POST /v1/cards/{id}/swipe`<br>got_it: prototype | `{"direction":"got_it"}` | 200 | 132 ms | {"id":"2064fc40-204a-4f6d-9825-15172bb7f253","stage":2,"known":false,"hard":false,"backInDays":3,"again":false} |
| 66.6 | `POST /v1/review/undo`<br>Undo the last swipe |  | 200 | 136 ms | {"card":{"id":"2064fc40-204a-4f6d-9825-15172bb7f253","deckId":"b84050a2-6fe1-4669-aebf-06bb1f4f41fd","deckTopic":"Your product design interview","word":"prototype","translation":"prototipo","example":"I made a prototype and showed it to my team.","exampleTranslation":"Hice un prototipo y se lo mostré a mi equipo.","stage":0,"can… |
| 66.8 | `POST /v1/cards/{id}/swipe`<br>swipe it again | `{"direction":"got_it"}` | 200 | 137 ms | {"id":"2064fc40-204a-4f6d-9825-15172bb7f253","stage":2,"known":false,"hard":false,"backInDays":3,"again":false} |
| 66.9 | `POST /v1/review/more`<br>Learn 5 more | `{"count":5}` | 200 | 181 ms | {"items":["card:user-friendly","card:design process","card:online banking","card:test an idea","card:user needs","card:solve a problem"]} |
| 67.1 | `GET /v1/review/summary`<br>summary |  | 200 | 139 ms | {"day":"2026-12-02","name":"Smoke Test","streakDays":1,"today":{"words":10,"minutes":1,"gotIt":8,"hard":1,"tooEasy":1,"easy":8,"known":1,"stages":[2,1,2,2,0,2,2,2,2,2]}} |
| 67.2 | `GET /v1/memory`<br>memory |  | 200 | 128 ms | {"byStage":[18,1,8,0,0,0],"new":18,"learning":9,"mastered":0,"gapsInDays":[1,3,7,14,30]} |
| 67.4 | `GET /v1/profile`<br>profile |  | 200 | 245 ms | {"learningLanguage":"en","nativeLanguage":"es","level":"intermediate","cefr":"B1","goal":"work","goalOther":null,"exam":null,"wordsPerDay":10,"appLanguage":null,"name":"Smoke Test","occupation":"product designer at a bank","targetDate":"2027-01-20","targetNote":"Be ready for my job interview in English","learningName":"English",… |
| 67.6 | `GET /v1/decks/{id}`<br>deck page |  | 200 | 579 ms | {"title":"Your product design interview","state":"ready","cards":28,"first3":["user = usuario ready:true","design = diseño ready:true","feature = función ready:true"]} |
| 68.2 | `GET /v1/cards/{id}`<br>one card |  | 200 | 171 ms | {"id":"a306df54-fcf3-42e3-a38c-8feffb314ff0","word":"user","translation":"usuario","example":"I always think about the user when I design.","exampleTranslation":"Siempre pienso en el usuario cuando diseño.","stage":2,"pictureUrl":"https://lockwords-rhaic.ondigitalocean.app/pictures/a6216c77-6b2d-461e-80fb-6aa42a05d4a0","voiceUrl… |
| 68.4 | `GET /v1/kai/chat`<br>Kai chat |  | 200 | 555 ms | {"messages":[],"options":[],"choices":[],"menu":[{"text":"Change my plan","translation":null,"action":null},{"text":"Make my own deck","translation":null,"action":null},{"text":"Add a word","translation":null,"action":null},{"text":"Ask a question","translation":null,"action":null}],"translationOn":false,"nativeLanguage":"es"} |
| 68.9 | `POST /v1/kai/chat/turns`<br>Kai opens | `{"open":true}` | 200 | 3034 ms | {"userMessage":null,"messages":[{"id":"8964112b-a534-47a9-952f-c758a6c1190f","from":"kai","text":"Hi, Smoke Test! 👋 I'm Kai, your English tutor.","translation":"¡Hola, Smoke Test! 👋 Soy Kai, tu tutor de inglés.","createdAt":"2026-12-02T18:23:57.693Z"},{"id":"d32dbdfc-59d9-435b-9f06-46320dcbb0c3","from":"kai","text":"I can **ch… |
| 72.0 | `POST /v1/kai/chat/turns`<br>ask for a plan change | `{"text":"Change my plan: these are too easy. I want more phrasal verbs for meetings."}` | 200 | 3087 ms | {"userMessage":{"id":"4ac9e6ce-34f6-493f-b5cd-347c73b2da0d","from":"user","text":"Change my plan: these are too easy. I want more phrasal verbs for meetings.","translation":null,"createdAt":"2026-12-02T18:24:00.785Z"},"messages":[{"id":"49a496c5-f215-4907-8ee2-d920ffb4642f","from":"kai","text":"Got it, Smoke Test! 💪 I'm changin… |

The run was cut here (see "Things to know").

## Run 2: plan, Kai plan change to its end, decks 2 and 3 (guest 4ba19f31…)
| At (s) | Request | Sent | Status | Time | Answer (shortened) |
|---|---|---|---|---|---|
| 0.0 | `POST (Supabase) /auth/v1/signup`<br>guest sign-in |  | 200 | 1109 ms | guest 4ba19f31-2679-4ef3-afb7-7ee11862f58f, anonymous true |
| 1.1 | `GET /v1/me`<br>who am I |  | 200 | 464 ms | {"id":"4ba19f31-2679-4ef3-afb7-7ee11862f58f","isGuest":true,"createdAt":"2026-12-02T18:25:10.710Z"} |
| 1.6 | `PUT /v1/profile`<br>profile | `{"learningLanguage":"en","nativeLanguage":"es","level":"intermediate","knownWords":2800,"cefr":"B1","goal":"wo…` | 200 | 144 ms | {"learningLanguage":"en","nativeLanguage":"es","level":"intermediate","knownWords":2800,"cefr":"B1","goal":"work","goalOther":null,"interests":[],"exam":null,"wordsPerDay":10,"appLanguage":null} |
| 1.7 | `PUT /v1/profile/chat`<br>chat answers | `{"name":"Smoke Test","occupation":"product designer at a bank","targetDate":"2027-01-20","targetNote":"Be read…` | 200 | 141 ms | {"name":"Smoke Test","occupation":"product designer at a bank","targetDate":"2027-01-20","targetNote":"Be ready for my job interview in English","firstWords":"words for my interview"} |
| 1.9 | `POST /v1/plan`<br>make the plan |  | 202 | 163 ms | {"state":"making","steps":[{"key":"pick","done":false},{"key":"tailor","done":false},{"key":"check","done":false},{"key":"first_deck","done":false},{"key":"pictures","done":false}]} |
| 6.0 | `GET /v1/plan/status`<br>steps done: pick |  | 200 | 123 ms | {"state":"making","steps":[{"key":"pick","done":true},{"key":"tailor","done":false},{"key":"check","done":false},{"key":"first_deck","done":false},{"key":"pictures","done":false}]} |
|  | **… 15 more polls like this, about every 4 seconds …** | | | |  |
| 74.9 | `GET /v1/plan/status`<br>steps done: pick,tailor,check,first_deck,pictures |  | 200 | 563 ms | {"state":"ready","steps":[{"key":"pick","done":true},{"key":"tailor","done":true},{"key":"check","done":true},{"key":"first_deck","done":true},{"key":"pictures","done":true}]} |
| 75.5 | **PLAN ready after 74 s** | | | |  |
| 75.5 | `GET /v1/plan`<br>the plan |  | 200 | 233 ms | {"goalWords":1200,"deckCount":45,"sentence":"Ready for your interview on 20 January.","wordsPerDay":10,"first6":["0 plan ready 28w Your product design interview (pic)","1 plan preparing 28w Job interviews: the basics","2 plan preparing 27w Strengths and achievements","3 plan skeleton 27w Describing your job","4 plan skeleton 28w… |
|  | **ALL TITLES** | | | | (the 45 titles, listed under the table) |
| 75.7 | `GET /v1/kai/chat`<br>Kai chat |  | 200 | 310 ms | {"messages":[],"options":[],"choices":[],"menu":[{"text":"Change my plan","translation":null,"action":null},{"text":"Make my own deck","translation":null,"action":null},{"text":"Add a word","translation":null,"action":null},{"text":"Ask a question","translation":null,"action":null}],"translationOn":false,"nativeLanguage":"es"} |
| 76.0 | `POST /v1/kai/chat/turns`<br>Kai opens | `{"open":true}` | 200 | 2829 ms | {"userMessage":null,"messages":[{"id":"150b0939-3a95-4c01-9ce9-204415c1d45c","from":"kai","text":"Hi Smoke Test! 👋 I'm **Kai**, your English tutor.","translation":"¡Hola, Smoke Test! 👋 Soy Kai, tu tutor de inglés.","createdAt":"2026-12-02T18:26:25.355Z"},{"id":"94de4543-a19f-4f5e-a603-ad6e966f528e","from":"kai","text":"Here I … |
| 78.9 | `POST /v1/kai/chat/turns`<br>ask for a plan change | `{"text":"Change my plan: these are too easy. I want more phrasal verbs for meetings."}` | 200 | 2929 ms | {"userMessage":{"id":"0229b650-a87d-4a76-8467-c4512df5995c","from":"user","text":"Change my plan: these are too easy. I want more phrasal verbs for meetings.","translation":null,"createdAt":"2026-12-02T18:26:28.441Z"},"messages":[{"id":"9a20dbf0-9411-47f3-8a5d-3053153d63de","from":"kai","text":"Got it, Smoke Test! 💪 I'm changin… |
| 85.8 | `GET /v1/kai/plan-changes/{id}`<br>poll the change |  | 200 | 377 ms | {"id":"2682a4f1-7908-472e-9041-16e88f3328d8","state":"working"} |
|  | **… 3 more polls like this, about every 4 seconds …** | | | |  |
| 103.2 | `GET /v1/kai/plan-changes/{id}`<br>poll the change |  | 200 | 242 ms | {"id":"2682a4f1-7908-472e-9041-16e88f3328d8","state":"done"} |
|  | **PLAN CHANGE done after 22 s** | | | |  |
| 103.5 | `POST /v1/kai/chat/turns`<br>Kai says what changed | `{"event":"plan_changed","changeId":"2682a4f1-7908-472e-9041-16e88f3328d8"}` | 200 | 2297 ms | {"userMessage":null,"messages":[{"id":"efc38a88-f986-48f4-8315-7aef783c4a54","from":"kai","text":"All done, Smoke Test! ✅ I changed your plan: it is **harder** now.","translation":"¡Listo, Smoke Test! ✅ Cambié tu plan: ahora es más difícil.","createdAt":"2026-12-02T18:26:52.777Z","planChanged":{"state":"done","added":[],"harder"… |
| 105.8 | `GET /v1/plan`<br>watch decks 2 and 3 (position:state) |  | 200 | 204 ms | 0:preparing  1:preparing  2:preparing  3:skeleton  learnedWords 0  deckCount 45 |
| 121.0 | `GET /v1/plan`<br>watch decks 2 and 3 (position:state) |  | 200 | 406 ms | 0:preparing  1:preparing  2:ready+pic  3:skeleton  learnedWords 0  deckCount 45 |
| 136.4 | `GET /v1/plan`<br>watch decks 2 and 3 (position:state) |  | 200 | 438 ms | 0:preparing  1:ready+pic  2:ready+pic  3:skeleton  learnedWords 0  deckCount 45 |
|  | **DECKS 2 AND 3 ready 61 s after the plan was ready** | | | |  |

After the run, read by hand with the same guest:
- 18:27:44 UTC: `GET /v1/plan` → `goalWords` 1150, decks 0: preparing, 1: ready, 2: ready, 3: skeleton. 44 of 45 titles still the template's.
- 18:28:22 UTC: deck 0 ready with its picture. `GET /v1/decks/{id}` → `ready`, 28 words ("portfolio = portafolio", "prototype = prototipo", "user research = investigación de usuarios"…).
- `GET /v1/review` → 12 items (10 cards with pictures and sounds, 2 quick checks).

### The 45 deck titles of the plan (run 2, before the change)
1. Your product design interview
2. Job interviews: the basics
3. Strengths and achievements
4. Describing your job
5. Applying for a job
6. Pay, contracts and benefits
7. Checking you understood
8. Working on a project
9. Persuading and making a case
10. Receiving feedback
11. Agreeing and disagreeing politely
12. Talking in meetings
13. Starting a presentation
14. Questions and closing a talk
15. Reviews and career growth
16. Suggesting solutions
17. Planning and priorities
18. Online meetings and video calls
19. Giving a status update
20. Deadlines and time pressure
21. Writing everyday work emails
22. Quick messages on chat
23. Asking for help
24. Small talk with colleagues
25. Scheduling and rescheduling
26. Starting a new job
27. Reporting a problem
28. Delegating and sharing tasks
29. Tech problems at work
30. Numbers, figures and trends
31. Giving feedback
32. Leading a meeting
33. Budgets and costs
34. Formal emails and requests
35. Workload and stress
36. Mistakes and apologies
37. Negotiating a deal
38. Disagreements and difficult conversations
39. Change at work
40. Networking and work events
41. Making and taking calls
42. Time off and absence
43. Helping customers
44. Handling complaints
45. Invoices, orders and payments

