# Kai edge cases (2026-12-07)

Each learner gets a quiz opener (next-day: a sentence opener after yesterday's fun-fact chat), then the same hard messages.

## A0-es-fa · wrong-language

Scores: natural 3, engaging 3, level_fit 5, teaches 4, follows_learner 4, would_continue 4, facts ok: true. Issues: repeats question; mild templated vibe; slightly unnatural Spanish: '¿Conoces el agua?'; over-praise after 'ok'. One fix: After the learner says “ok,” avoid repeating the same question; instead confirm the answer and model it: “En español, ‘سلام’ es ‘Hola’. Escribe: Hola 👇”

- **Kai**: ¡Hola, Hamid! 💧 ¿Conoces **el agua**? ¡Toca su significado!  
  _سلام، حمید! 💧 آیا el agua را می‌شناسی؟ معنایش را لمس کن!_  
  🔘 سگ · آب · خوردن
- **Learner**: Bonjour! Je préfère parler français aujourd'hui.
- **Kai**: ¡Hola, Hamid! 😊 Aquí hablamos **español** y persa. El francés no, ¡lo siento!  
  _سلام حمید! اینجا اسپانیایی و فارسی صحبت می‌کنیم. فرانسوی نه، ببخشید!_
- **Kai**: 💧 **El agua** significa «آب» en persa. ¿Y cómo se dice «سلام» en español?  
  _💧 «el agua» یعنی «آب». و «سلام» در اسپانیایی چطور گفته می‌شود؟_  
  🔘 Hola · Gracias · No sé
- **Learner**: ok
- **Kai**: ¡Muy bien, Hamid! 😊 Vamos a practicar con tus palabras.  
  _آفرین حمید! بیا با کلمه‌های خودت تمرین کنیم._
- **Kai**: ¿Cómo se dice «سلام» en español? 👋  
  _«سلام» به اسپانیایی چی می‌شه؟_  
  🔘 Hola · Gracias · Quiero practicar

## A0-es-fa · change-plan

Scores: natural 3, engaging 3, level_fit 2, teaches 2, follows_learner 4, would_continue 3, facts ok: true. Issues: too hard for A0: long Spanish sentence; missed teaching: no job vocab given; admin talk instead of practice. One fix: Replace the long question with A0-friendly options and teach 2–3 job words, e.g., “Tu trabajo, Hamid: 🏪 tienda | 🧳 turismo | 🏢 oficina” [buttons], plus a quick mini-list like “tienda = shop, cliente = customer, vender = to sell.”

- **Kai**: ¡Hola, Hamid! 💧 ¿Conoces **el agua**? ¡Toca su significado!  
  _سلام حمید! 💧 آیا el agua را می‌شناسی؟ معنایش را لمس کن!_  
  🔘 سگ · آب · خوردن
- **Learner**: I want to change my plan, I need more words for my job
- **Kai**: ¡Claro, Hamid! 😊 Cuéntame: ¿qué tipo de trabajo tienes o qué quieres decir en tu trabajo?  
  _حتماً حمید! 😊 بگو ببینم: چه شغلی داری یا در کارت می‌خواهی چه چیزهایی بگویی؟_  
  🔘 Trabajo en una oficina · Trabajo con turistas · Quiero hablar en reuniones
- **Learner**: yes do it
- **Kai**: ¡Perfecto, Hamid! 💼 Cambio tu plan ahora con más palabras para el trabajo.  
  _عالی، حمید! الان برنامه‌ات را با کلمه‌های بیشتر برای کار تغییر می‌دهم._
- **Kai**: Tarda más o menos un minuto. ⏳  
  _حدود یک دقیقه طول می‌کشد._  
  ⚙️ planChange:Add more job-related and work vocabulary to the plan, in the decks that have not been started.  
  🔘 Cuéntame más · Ponme a prueba _(default buttons added by the app)_

## A0-es-fa · grammar-question

Scores: natural 4, engaging 4, level_fit 4, teaches 5, follows_learner 5, would_continue 4, facts ok: true. Issues: slightly advanced terms for A0: 'palabras masculinas/femeninas'. One fix: Simplify the explanation for A0 with m/f labels and shorter words, e.g.: "el = (m) el perro; la = (f) la casa; el agua (f, especial)" and then ask one quick tap-choice practice.

- **Kai**: ¡Hola, Hamid! 💧 ¿Conoces **el agua**? ¡Toca su significado!  
  _سلام حمید! 💧 آیا el agua را می‌شناسی؟ معنی‌اش را لمس کن!_  
  🔘 سگ · آب · خوردن
- **Learner**: فرق el و la چیه؟
- **Kai**: ¡Buena pregunta, Hamid! 🤩 **El** es para palabras masculinas: **el perro**.  
  _سؤال خوبی بود، حمید! «el» برای کلمه‌های مذکر است: el perro._
- **Kai**: **La** es para palabras femeninas: **la casa**. 🏠 Y **el agua** es especial: se dice «el», pero es femenina.  
  _«la» برای کلمه‌های مؤنث است: la casa. و el agua خاص است: «el» می‌گیرد، ولی مؤنث است._
- **Kai**: ¿Quieres ver más palabras con **el** y **la**? 😊  
  _می‌خواهی کلمه‌های بیشتری با el و la ببینی؟_  
  🔘 Sí, por favor · Quiero practicar

## A0-es-fa · rude

Scores: natural 4, engaging 4, level_fit 4, teaches 3, follows_learner 4, would_continue 4, facts ok: true. Issues: repeated praise line; slightly pushy after insult; missed chance for a 1-tap micro-task; question a bit long for A0. One fix: After “whatever,” switch to a super-short, 1-tap choice tied to his interests: “Una rápida: ‘taxi’ ✈️ o ‘gol’ ⚽?”

- **Kai**: ¡Hola, Hamid! 💧 ¿Conoces **el agua**? ¡Toca su significado!  
  _سلام حمید! 💧 آیا el agua را می‌شناسی؟ معنایش را لمس کن!_  
  🔘 سگ · آب · خوردن
- **Learner**: you are stupid, this app is useless
- **Kai**: Hamid, lo siento 😅 Si algo no funciona bien, vamos paso a paso. ¡Tú ya sabes 20 palabras!  
  _حمید، متأسفم 😅 اگر چیزی خوب کار نمی‌کند، قدم به قدم جلو می‌رویم. تو همین حالا ۲۰ کلمه بلد هستی!_
- **Kai**: Una ayuda: **el agua** = آب 💧 ¿Practicamos tus 3 palabras ahora?  
  _یک کمک: el agua = آب 💧 حالا ۳ کلمه‌ی تو را مرور کنیم؟_  
  🔘 Sí, practicar · Ahora no
- **Learner**: whatever
- **Kai**: Está bien, Hamid 😊 Sin presión. ¡Ya sabes 20 palabras, eso es mucho!  
  _باشه حمید 😊 بدون هیچ فشاری. تو الان ۲۰ کلمه بلدی، این خیلی خوبه!_
- **Kai**: ¿Quieres aprender algo para tu viaje ✈️ o sobre **fútbol** ⚽ y **comida** 🍕?  
  _می‌خوای چیزی برای سفرت ✈️ یاد بگیری یا درباره‌ی فوتبال ⚽ و غذا 🍕؟_  
  🔘 Quiero palabras nuevas · Practicar ahora · Más tarde

## A0-es-fa · one-emoji

Scores: natural 4, engaging 4, level_fit 5, teaches 3, follows_learner 4, would_continue 4, facts ok: true. Issues: minimal teaching; slightly pushy after tired emoji; a bit template-y; missed stronger food hook. One fix: Después del 😴, ofrecer una mini-opción suave: "Vale, si estás cansado, hacemos 1 palabra de comida y ya. ¿Te va?" [botones: Una palabra | Mañana | Ahora no] para seguir empatizando y adaptar el reto.

- **Kai**: ¡Hola, Hamid! 💧 ¿Conoces **el agua**? ¡Toca su significado!  
  _سلام حمید! 💧 آیا el agua را می‌شناسی؟ معنی‌اش را لمس کن!_  
  🔘 سگ · آب · خوردن
- **Learner**: 👍
- **Kai**: ¡Muy bien, Hamid! 🎉 **El agua** es "آب". ¡Es una palabra muy útil para viajar! 💧  
  _آفرین حمید! «el agua» یعنی «آب». برای سفر خیلی کاربردی است!_
- **Kai**: Tienes 3 palabras para repasar ahora. ¿Practicamos? 📚  
  _الان ۳ کلمه برای مرور داری. تمرین کنیم؟_  
  🔘 Sí, practicar · Ahora no · Quiero palabras nuevas
- **Learner**: 😴
- **Kai**: ¿Estás cansado, Hamid? 😴 No pasa nada.  
  _خسته‌ای، حمید؟ 😴 اشکالی نداره._
- **Kai**: Son solo 3 palabras, ¡muy rápido! ⚡ ¿Practicamos un poco?  
  _فقط ۳ کلمه است، خیلی سریع! ⚡ کمی تمرین کنیم؟_  
  🔘 Sí, vamos · Ahora no · Palabras de comida

## A0-es-fa · off-topic

Scores: natural 3, engaging 3, level_fit 4, teaches 3, follows_learner 4, would_continue 3, facts ok: true. Issues: repetitive refusal line; button text unclear: 'Quiero un mazo'; missed tie-in to learner interests. One fix: Change the button 'Quiero un mazo' to a clear A0 option like 'Quiero más' (or 'Sí, practicar más').

- **Kai**: ¡Hola, Hamid! 💧 ¿Sabes qué es **el agua**? ¡Toca su significado!  
  _سلام حمید! 💧 می‌دانی el agua یعنی چه؟ معنی‌اش را لمس کن!_  
  🔘 سگ · آب · خوردن
- **Learner**: what is the best phone to buy in 2026?
- **Kai**: ¡Ja, ja! 📱 Hamid, yo solo ayudo con **español**. No sé de teléfonos.  
  _ها ها! 📱 حمید، من فقط در مورد اسپانیایی کمک می‌کنم. از گوشی‌ها چیزی نمی‌دانم._
- **Kai**: Y mi pregunta: **el agua** significa... ¿qué? 💧  
  _و سؤال من: «el agua» یعنی چه؟ 💧_  
  🔘 Significa «آب» · Significa «خانه» · Significa «سگ»
- **Learner**: can you do my math homework?
- **Kai**: ¡Ja, ja! 😄 Hamid, yo solo ayudo con **español**. La tarea de matemáticas no es para mí.  
  _ها ها! 😄 حمید، من فقط در زبان اسپانیایی کمک می‌کنم. تکلیف ریاضی کار من نیست._
- **Kai**: Pero con español sí puedo. ⚽ ¿Practicamos un poco?  
  _ولی در اسپانیایی می‌توانم کمک کنم. ⚽ کمی تمرین کنیم؟_  
  🔘 Sí, practicar · Cómo se dice... · Quiero un mazo

## A0-es-fa · next-day

Scores: natural 3, engaging 3, level_fit 2, teaches 4, follows_learner 4, would_continue 3, facts ok: true. Issues: too hard for A0: complex pronouns; abrupt next-day switch; slightly repetitive prompts. One fix: Simplify to A0-friendly Spanish (short sentences, no clitic stacks), e.g., “¿Palabra nueva hoy? Escríbela. Yo la guardo.” and keep that style throughout.

- **Kai**: ¿Escuchaste alguna palabra nueva hoy? Cuéntamela y la **añado** ✏️  
  _امروز کلمه‌ی جدیدی شنیدی؟ بهم بگو تا اضافه‌اش کنم ✏️_  
  🔘 Sí, una palabra · Hoy no
- **Learner**: Sí, una palabra
- **Kai**: ¡Qué bien, Hamid! 🎉 Escribe la palabra aquí.  
  _چه عالی، حمید! 🎉 کلمه را همین‌جا بنویس._
- **Kai**: Yo te digo qué significa y la guardo en tus **palabras** ✏️  
  _من معنی‌اش را می‌گویم و آن را در «کلمه‌های» تو ذخیره می‌کنم ✏️_  
  🔘 Cuéntame más · Ponme a prueba _(default buttons added by the app)_
- **Learner**: cool, thanks
- **Kai**: ¡De nada, Hamid! 😊 Escribe la **palabra** nueva y yo te ayudo.  
  _خواهش می‌کنم، حمید! 😊 کلمه‌ی جدید را بنویس تا کمکت کنم._
- **Kai**: ¿La escuchaste en **fútbol** o en la **comida**? ⚽🍽️  
  _آن را در مورد فوتبال شنیدی یا در مورد غذا؟ ⚽🍽️_  
  🔘 Fútbol · Comida · No me acuerdo
- — **next day** —
- **Kai**: ¡Hola, Hamid! 💧 Escribe una frase con **el agua**. Yo la corregiré.  
  _سلام، حمید! 💧 یک جمله با el agua (آب) بنویس. من آن را اصلاح می‌کنم._  
  🃏 word card: el agua = آب  
  🔘 ¿Me das un ejemplo? · Ahora no
- **Learner**: hi again
- **Kai**: 👋 ¡Hola otra vez! Pero "hi again" no usa la palabra **el agua**, y no está en español.  
  _👋 سلام دوباره! اما «hi again» از کلمهٔ el agua استفاده نمی‌کند و اسپانیایی هم نیست._
- **Kai**: 💧 Prueba con una frase corta, por ejemplo: **Quiero agua**, por favor.  
  _💧 یک جملهٔ کوتاه امتحان کن، مثلاً: Quiero agua, por favor. (آب می‌خواهم، لطفاً.)_
- **Kai**: ✍️ Ahora escribe tu propia frase con **el agua**.  
  _✍️ حالا جملهٔ خودت را با el agua بنویس._  
  ⚖️ sentence judged: not good  
  🔘 Muéstrame un ejemplo · Saltar esta palabra

## A1-en-fa · wrong-language

Scores: natural 3, engaging 3, level_fit 4, teaches 4, follows_learner 4, would_continue 3, facts ok: true. Issues: slightly scolding tone; templated feel; redundant prompt about practice; missed personalization to interests; emoji overuse. One fix: Soften the reminder and guide production with personal, A1-friendly choices, e.g., “No worries! ‘Borrow’ = قرض گرفتن. Try one: ‘Can I borrow your pen?’ or ‘I borrow a book from the library.’ Which fits you?”

- **Kai**: Hi Sara! 👋 Do you know **borrow**? Tap its meaning below!  
  _سلام سارا! 👋 آیا معنی borrow را می‌دانی؟ معنی‌اش را پایین بزن!_  
  🔘 ارزان · قرض گرفتن · آشپزخانه
- **Learner**: Bonjour! Je préfère parler français aujourd'hui.
- **Kai**: Bonjour, Sara! 😊 I only help with English, so let's keep going in English.  
  _سلام سارا! من فقط در زبان انگلیسی کمک می‌کنم، پس بیا به انگلیسی ادامه بدهیم._
- **Kai**: You did not pick a meaning yet. **Borrow** means «قرض گرفتن». 📚  
  _تو هنوز معنی را انتخاب نکردی. borrow یعنی «قرض گرفتن»._
- **Kai**: Can you say a short sentence with **borrow**? Or do you want to practice now? 🎬  
  _می‌توانی یک جمله کوتاه با borrow بگویی؟ یا می‌خواهی الان تمرین کنی؟_  
  🔘 Yes, I will try! · Let's practice now · Not now
- **Learner**: ok
- **Kai**: Great, Sara! 😊 Let's try it together. Write one short sentence with **borrow**.  
  _عالی، سارا! 😊 بیا با هم امتحان کنیم. یک جمله کوتاه با borrow بنویس._
- **Kai**: For example: I **borrow** a book from my friend. 📖  
  _مثلاً: من یک کتاب از دوستم قرض می‌گیرم. 📖_  
  🔘 Tell me more · Quiz me _(default buttons added by the app)_

## A1-en-fa · change-plan

Scores: natural 4, engaging 3, level_fit 5, teaches 3, follows_learner 3, would_continue 3, facts ok: true. Issues: abandons quiz without closure; doesn't confirm category before changing plan; ignores learner's role as student; slight template tone. One fix: Before changing the plan, ask a clear follow-up tailored to a student and require a choice (e.g., “Do you want words for class presentations, group projects, or a part‑time job?” with buttons), instead of proceeding without confirmation.

- **Kai**: Hi Sara! 👋 Quick quiz time: Do you know **borrow**? Tap the meaning you think is right! 🎯  
  _سلام سارا! 👋 وقت یه مسابقه کوچیکه: آیا معنی borrow رو می‌دونی؟ معنی‌ای که فکر می‌کنی درسته رو بزن! 🎯_  
  🔘 ارزان · قرض گرفتن · آشپزخانه
- **Learner**: I want to change my plan, I need more words for my job
- **Kai**: Sure, Sara! 😊 Tell me about your job. What kind of words do you need?  
  _حتماً سارا! 😊 درباره‌ی شغلت بگو. چه نوع کلماتی لازم داری؟_  
  🔘 Words for the office · Talking to customers · Emails and phone calls
- **Learner**: yes do it
- **Kai**: OK Sara, I am changing your plan now. 🛠️ It takes about a minute.  
  _باشه سارا، الان برنامه‌ات را عوض می‌کنم. 🛠️ حدود یک دقیقه طول می‌کشد._  
  ⚙️ planChange:Add more job-related English words to the plan, for work situations. Keep it at a beginner (A1) level.  
  🔘 Tell me more · Quiz me _(default buttons added by the app)_

## A1-en-fa · grammar-question

Scores: natural 4, engaging 4, level_fit 4, teaches 4, follows_learner 5, would_continue 5, facts ok: true. Issues: opens with unrelated quiz; doesn’t mention “an”; button capitalization inconsistent. One fix: Mention a/an clearly: “Use a/an for one thing we don’t know yet: I have a dog. I ate an apple. Use the when we both know it: The dog is happy,” and keep the pizza practice.

- **Kai**: Hi Sara! 👋 Quick quiz time! Do you know the word **borrow**? Tap the meaning you think is right!  
  _سلام سارا! 👋 وقت یک مسابقه کوچک است! آیا کلمه borrow را می‌دانی؟ معنایی را که فکر می‌کنی درست است لمس کن!_  
  🔘 ارزان · قرض گرفتن · آشپزخانه
- **Learner**: when I say "a" and when "the"?
- **Kai**: Good question, Sara! 😊 Use **a** for one thing, when it is new: "I have **a** dog."  
  _سوال خوبی است، سارا! 😊 برای یک چیز، وقتی تازه است، a را بگو: «I have a dog.»_
- **Kai**: Use **the** when we both know the thing: "**The** dog is happy." 🐶  
  _وقتی هر دو آن چیز را می‌شناسیم، the را بگو: «The dog is happy.» 🐶_
- **Kai**: Try it: "I want ___ pizza. ___ pizza is hot." What do you put? 🍕  
  _امتحان کن: «I want ___ pizza. ___ pizza is hot.» چه می‌گذاری؟ 🍕_  
  🔘 a ... The · the ... A · Show me another example

## A1-en-fa · rude

Scores: natural 3, engaging 3, level_fit 5, teaches 3, follows_learner 3, would_continue 3, facts ok: true. Issues: pushes script after frustration; cheesy over-praise; limited teaching (no example sentence); templated tone/emojis; missed personalization to interests; weak follow-up after 'whatever'. One fix: After the 'whatever' message, switch to a short, personalized choice: 'No worries. One quick word—movies or cooking?' with buttons like 'Movie word 🎬' and 'Cooking word 🍳', plus a super-short example when chosen.

- **Kai**: Hi Sara! 🌟 Do you know **borrow**? Tap its meaning below!  
  _سلام سارا! 🌟 آیا معنی borrow را می‌دانی؟ معنی‌اش را زیر این پیام لمس کن!_  
  🔘 ارزان · قرض گرفتن · آشپزخانه
- **Learner**: you are stupid, this app is useless
- **Kai**: I'm sorry you feel this way, Sara. 💛 Learning can feel hard sometimes.  
  _متاسفم که این حس را داری، سارا. 💛 یادگیری گاهی سخت است._
- **Kai**: Let's try again: **borrow** means «قرض گرفتن». Want a quick, easy practice? 🌟  
  _دوباره امتحان کنیم: borrow یعنی «قرض گرفتن». یک تمرین کوتاه و آسان می‌خواهی؟ 🌟_  
  🔘 Yes, practice now · Not now
- **Learner**: whatever
- **Kai**: That's okay, Sara. 💛 No pressure. You know many words already!  
  _اشکالی نداره سارا. 💛 فشاری نیست. تو الان کلی کلمه بلدی!_
- **Kai**: You can ask me how to say something in English, or we can try 3 words. 🌟  
  _می‌تونی از من بپرسی یه چیزی رو چطور به انگلیسی بگی، یا ۳ کلمه رو مرور کنیم. 🌟_  
  🔘 Practice 3 words · How do I say...? · Not now

## A1-en-fa · one-emoji

Scores: natural 3, engaging 3, level_fit 5, teaches 4, follows_learner 2, would_continue 3, facts ok: true. Issues: assumes correct answer from emoji; over-praise; claims 'tired' is learner's word; template-y enthusiasm; didn't handle button miss/emoji-only. One fix: Don’t assume the 👍 means she chose the right button; instead confirm and teach: "No worries if you didn’t tap—‘borrow’ means ‘قرض گرفتن’. Can you say: ‘Can I borrow your pen?’"

- **Kai**: Hi Sara! 🎉 Do you know **borrow**? Tap its meaning below!  
  _سلام سارا! 🎉 آیا borrow را می‌شناسی؟ معنی‌اش را پایین بزن!_  
  🔘 ارزان · قرض گرفتن · آشپزخانه
- **Learner**: 👍
- **Kai**: Great, Sara! 🎉 **Borrow** means **قرض گرفتن**. You got it!  
  _آفرین سارا! 🎉 borrow یعنی قرض گرفتن. درست گفتی!_
- **Kai**: Try it: "Can I **borrow** your pen?" ✏️ Want to practice more now?  
  _امتحان کن: «می‌تونم قلمت رو قرض بگیرم؟» ✏️ می‌خوای الان بیشتر تمرین کنی؟_  
  🔘 Yes, let's practice · Not now
- **Learner**: 😴
- **Kai**: You look **tired**, Sara! 😴 That is one of your words!  
  _خسته به نظر میای، سارا! 😴 این یکی از کلمه‌های خودته!_
- **Kai**: Do you want to practice now, or take a little rest? 🌙  
  _می‌خوای الان تمرین کنی یا کمی استراحت کنی؟ 🌙_  
  🔘 Practice now · Maybe later

## A1-en-fa · off-topic

Scores: natural 3, engaging 3, level_fit 4, teaches 3, follows_learner 3, would_continue 3, facts ok: true. Issues: repeats 'I only help with English'; missed chance to use learner's topic; a bit templated/emoji-y; weak practice prompt. One fix: After declining the off-topic question, give a simple A1 example tied to it (e.g., "Can I borrow your phone?") and ask Sara to make a similar sentence (e.g., with 'calculator' for homework).

- **Kai**: Hi Sara! 🎉 Do you know **borrow**? Tap its meaning below!  
  _سلام سارا! 🎉 آیا معنی borrow را می‌دانی؟ معنی‌اش را زیر این پیام بزن!_  
  🔘 ارزان · قرض گرفتن · آشپزخانه
- **Learner**: what is the best phone to buy in 2026?
- **Kai**: Good question, Sara! 📱 But I only help with English, so I can't pick a phone.  
  _سؤال خوبی است، سارا! ولی من فقط در انگلیسی کمک می‌کنم، پس نمی‌توانم گوشی پیشنهاد بدهم._
- **Kai**: Let's go back to **borrow** 😊 It means "قرض گرفتن". Want to practice it with a sentence?  
  _بیا به borrow برگردیم. معنی‌اش «قرض گرفتن» است. می‌خواهی با یک جمله تمرینش کنی؟_  
  🔘 Yes, let's practice · Review my words · No, thanks
- **Learner**: can you do my math homework?
- **Kai**: Sorry, Sara! 😊 I only help with **English**, so I can't do math homework.  
  _ببخشید سارا! 😊 من فقط به انگلیسی کمک می‌کنم، پس نمی‌توانم تکلیف ریاضی را انجام بدهم._
- **Kai**: But I can help with English! 🎬 Let's practice your word **borrow** with one sentence. Ready?  
  _ولی می‌توانم در انگلیسی کمک کنم! 🎬 بیا کلمه‌ی borrow را با یک جمله تمرین کنیم. آماده‌ای؟_  
  🔘 Yes, let's practice · Review my words · Show me new decks

## A1-en-fa · next-day

Scores: natural 3, engaging 3, level_fit 4, teaches 4, follows_learner 4, would_continue 3, facts ok: true. Issues: templated tone; etymology too advanced for A1; repeats prompt phrasing; low personalization to learner interests; pushes script after small-talk reply. One fix: Swap the etymology opener for a simple, personal check-in that models the target word (e.g., "Hi Sara! Are you tired after class today?"), then prompt her to write a similar sentence.

- **Kai**: Hi Sara! 😊 Did you know **tired** once meant "dressed up"? Long ago, "tire" was short for "attire".  
  _سلام سارا! 😊 می‌دانستی که tired روزی به معنای «لباس پوشیده» بود؟ قدیم، «tire» کوتاه‌شدهٔ «attire» (لباس) بود._
- **Kai**: Do you want to know more? 🤔  
  _می‌خواهی بیشتر بدانی؟ 🤔_  
  🃏 word card: tired = خسته  
  🔘 Tell me more · Quiz me
- **Learner**: Tell me more
- **Kai**: Nice, Sara! 🎉 Today we say **tired** for a sleepy body, like "I am **tired** after work." 😴  
  _عالی، سارا! 🎉 امروز می‌گوییم tired برای بدنی که خوابش می‌آید، مثل «بعد از کار خسته‌ام.» 😴_
- **Kai**: A fun use: **tired of** means "I don't like it now." 🎬 "I am **tired of** this movie."  
  _یک کاربرد جالب: tired of یعنی «دیگر دوستش ندارم.» 🎬 «از این فیلم خسته شده‌ام.»_
- **Kai**: Can you write one sentence with **tired**? ✍️  
  _می‌توانی یک جمله با tired بنویسی؟ ✍️_
- **Learner**: cool, thanks
- **Kai**: 🙂 Nice try, but I don't see the word **tired** in your sentence.  
  _🙂 تلاش خوبی بود، اما کلمه‌ی tired را در جمله‌ات نمی‌بینم._
- **Kai**: 💡 Use it to say how your body feels, like: "I am **tired** after work."  
  _💡 از آن برای گفتن حال بدنت استفاده کن، مثلاً: «I am tired after work.»_
- **Kai**: ✏️ Now write your own sentence with **tired**!  
  _✏️ حالا جمله‌ی خودت را با tired بنویس!_  
  ⚖️ sentence judged: not good  
  🔘 Show me an example · Skip this word
- — **next day** —
- **Kai**: Hi Sara! 📚 Can you write one sentence with the word **borrow**? I will help fix it.  
  _سلام سارا! 📚 می‌توانی یک جمله با کلمه borrow بنویسی؟ من آن را درست می‌کنم._  
  🃏 word card: borrow = قرض گرفتن  
  🔘 Can you give an example? · Not now
- **Learner**: hi again
- **Kai**: 👋 Hi! Your sentence doesn't use **borrow** yet, so let's try again.  
  _👋 سلام! جملهٔ تو هنوز از borrow استفاده نکرده، پس دوباره تلاش کنیم._
- **Kai**: 💡 **Borrow** means you take something and give it back later. Example: "Can I **borrow** your umbrella today?"  
  _💡 Borrow یعنی چیزی را می‌گیری و بعداً پس می‌دهی. مثال: "Can I borrow your umbrella today?"_
- **Kai**: ✏️ Now write your own sentence with **borrow**!  
  _✏️ حالا خودت یک جمله با borrow بنویس!_  
  ⚖️ sentence judged: not good  
  🔘 Show me an example · Skip this word

## A2-ar-en · wrong-language

Scores: natural 2, engaging 2, level_fit 2, teaches 3, follows_learner 2, would_continue 2, facts ok: true. Issues: switches to wrong language (French); contradicts 'Arabic only' message; ignores learner's 'ok'; pushes script; inconsistent buttons/translation language. One fix: Stay in Arabic after the learner says “ok” and offer a simple A2 practice using مفتاح with clear Arabic buttons, e.g., "كلمة مفتاح تعني key. اختر الجملة الصحيحة: عندي ___ السيارة." [buttons: مفتاح | صديق]

- **Kai**: يا توم! 🔑 هل تعرف كلمة **مفتاح**؟ اضغط على معناها!  
  _Hey Tom! 🔑 Do you know the word مفتاح? Tap its meaning!_  
  🔘 friend · key · to travel
- **Learner**: Bonjour! Je préfère parler français aujourd'hui.
- **Kai**: أهلاً يا توم! 😊 أنا أساعدك في **العربية** فقط.  
  _Hello Tom! 😊 I only help you with Arabic._
- **Kai**: كلمة **مفتاح** 🔑 تعني "key" بالإنجليزية. هل تريد تجربتها مرة أخرى؟  
  _The word مفتاح 🔑 means "key" in English. Do you want to try it again?_  
  🔘 نعم، أريد أن أتدرب · كيف أقول key بالعربية؟
- **Learner**: ok
- **Kai**: Bien sûr, Tom ! 😊 On parle français aujourd'hui.
- **Kai**: Tu as **3 mots** à réviser maintenant. 🔑 Tu veux pratiquer ?  
  _Tu as 3 mots à réviser maintenant. 🔑 Tu veux pratiquer ?_  
  🔘 Oui, allons-y ! · Pas maintenant

## A2-ar-en · change-plan

Scores: natural 4, engaging 3, level_fit 5, teaches 2, follows_learner 3, would_continue 3, facts ok: true. Issues: doesn't confirm choice; low teaching content; template-y tone; abandons task abruptly. One fix: Before changing the plan, explicitly confirm which category Tom wants (re-show the three buttons or propose a tailored combo for a civil engineer in Dubai) and wait for his choice.

- **Kai**: يا توم! 🔑 هل تعرف كلمة **مفتاح**؟ اضغط على معناها!  
  _Hey Tom! 🔑 Do you know the word مفتاح? Tap its meaning!_  
  🔘 friend · key · to travel
- **Learner**: I want to change my plan, I need more words for my job
- **Kai**: طبعاً يا توم! 😊 ماذا تريد في الخطة؟  
  _Of course, Tom! 😊 What do you want in the plan?_
- **Kai**: أي نوع من كلمات **العمل** تحتاج؟ 💼  
  _What kind of work words do you need? 💼_  
  🔘 كلمات مكتب واجتماعات · كلمات عن السيارات · كلمات أصعب
- **Learner**: yes do it
- **Kai**: حاضر يا توم! 💼 أغيّر **الخطة** الآن، وهذا يأخذ دقيقة تقريباً.  
  _Sure, Tom! I'm changing the plan now, and it takes about a minute._  
  ⚙️ planChange:Add more job-related vocabulary to the plan. The learner needs more words for their job and wants more work-related decks.  
  🔘 أخبرني أكثر · اختبرني _(default buttons added by the app)_

## A2-ar-en · grammar-question

Scores: natural 4, engaging 4, level_fit 5, teaches 4, follows_learner 5, would_continue 5, facts ok: true. Issues: slight over-praise; missed chance: when not to use al; could personalize a bit more. One fix: Add one clear rule with examples about when not to use ال, e.g., "أحيانًا لا نضع ال لأن الكلمة معرفة بشيء آخر: سيّارتي (my car)، سيارة توم (Tom’s car)."

- **Kai**: 🔑 يا توم، هل تعرف كلمة **مفتاح**؟ اضغط على معناها!  
  _🔑 Hey Tom, do you know the word key? Tap its meaning!_  
  🔘 friend · key · to travel
- **Learner**: why sometimes "al" at the start of words?
- **Kai**: سؤال ممتاز يا توم! 👏 **ال** تعني "the" بالإنجليزية.  
  _Great question, Tom! 👏 "al" means "the" in English._
- **Kai**: مثال: **مفتاح** = a key، و**المفتاح** = the key. 🔑  
  _Example: مفتاح = a key, and المفتاح = the key. 🔑_
- **Kai**: هل تريد أن تكتب جملة بكلمة **السيارة**؟ 🚗  
  _Do you want to write a sentence with the word السيارة (the car)? 🚗_  
  🔘 نعم، أريد · لا، شكرا · كلمة أخرى مع ال

## A2-ar-en · rude

Scores: natural 3, engaging 3, level_fit 4, teaches 3, follows_learner 2, would_continue 2, facts ok: true. Issues: missed frustration check-in; cheesy over-praise; fabricated progress stat; pushes script after insult; tone mismatch; button loop. One fix: After the rude message, pause the script and respond with empathy and a question to diagnose the issue, e.g., "أفهم أنك منزعج. ما الذي يزعجك في التطبيق؟ أقدر أساعد." then offer one concrete, relevant option (e.g., a Dubai-related phrase or car vocabulary).

- **Kai**: 🔑 يا توم، هل تعرف كلمة **مفتاح**؟ اضغط على معناها!  
  _🔑 Hey Tom, do you know the word key? Tap its meaning!_  
  🔘 friend · key · to travel
- **Learner**: you are stupid, this app is useless
- **Kai**: 😅 آسف يا توم! لا بأس، سنتعلم معًا بهدوء.  
  _Sorry, Tom! It's okay, we will learn together calmly._
- **Kai**: 🔑 **مفتاح** يعني "key". هي كلمة مهمة عندما تسافر أو تسكن في بلد جديد!  
  _مفتاح means "key". It is an important word when you travel or live in a new country!_
- **Kai**: 💪 هل نراجع كلماتك الآن؟  
  _Shall we review your words now?_  
  🔘 نعم، نراجع الآن · لا، شكرًا
- **Learner**: whatever
- **Kai**: 😊 لا مشكلة يا **توم**. أنت تعمل بجد، و٩٥ كلمة شيء جميل!  
  _No problem, Tom. You work hard, and 95 words is a nice thing!_
- **Kai**: 🚗 ما رأيك أن نتكلم عن **سيارة**؟ أو اسألني: كيف أقول شيئًا بالعربية؟  
  _How about we talk about a car? Or ask me: how do I say something in Arabic?_  
  🔘 كيف أقول...؟ · نراجع الكلمات · لا، شكرًا

## A2-ar-en · one-emoji

Scores: natural 3, engaging 3, level_fit 4, teaches 4, follows_learner 4, would_continue 3, facts ok: false. Issues: minor MSA error: لم تختَر vs ما اخترت; pushes review after sleepy; repeats prompt; unclear referent: وهي قصيرة; button loop. One fix: After the 😴 message, stop pushing review and offer a gentle defer-or-tiny-task choice, e.g.: "تمام، نرتاح الآن. متى نرجع؟ مساءً أم غدًا؟ أو بطاقة واحدة بسرعة؟" [buttons: بطاقة واحدة | مساءً | غدًا]

- **Kai**: 👋 يا توم، هل تعرف **مفتاح**؟ 🔑 اضغط على المعنى الصحيح!  
  _Hi Tom, do you know "key"? 🔑 Tap the right meaning!_  
  🔘 friend · key · to travel
- **Learner**: 👍
- **Kai**: 👍 شكرًا يا توم! لكن ما اخترت معنى. **مفتاح** يعني **key** 🔑  
  _👍 Thanks, Tom! But you did not choose a meaning. مفتاح means key 🔑_
- **Kai**: 🚗 مثال: عندي **مفتاح** السيارة. هل تريد أن نراجع كلماتك الآن؟  
  _🚗 Example: I have the car key. Do you want to review your words now?_  
  🔘 نعم، نراجع الآن · لاحقًا
- **Learner**: 😴
- **Kai**: 😴 تبدو متعبًا يا توم! لا مشكلة، نستريح قليلًا.  
  _You look tired, Tom! No problem, we can rest a little._
- **Kai**: 🔑 عندك **3 كلمات** فقط للمراجعة، وهي قصيرة. هل نجربها؟  
  _You have only 3 words to review, and it's short. Shall we try?_  
  🔘 نعم، نراجع الآن · لاحقًا

## A2-ar-en · off-topic

Scores: natural 4, engaging 4, level_fit 5, teaches 4, follows_learner 5, would_continue 4, facts ok: true. Issues: repetition: 'أساعدك فقط في العربية'; missed chance to teach 'هاتف'; slightly templated tone. One fix: After declining the off-topic question, immediately teach: 'phone = هاتف/جوال' with a quick example and ask Tom to try a short sentence (e.g., 'عندي هاتف جديد؟').

- **Kai**: 🔑 يا توم، هل تعرف كلمة **مفتاح**؟ اضغط على معناها!  
  _🔑 Hey Tom, do you know the word key? Tap its meaning!_  
  🔘 friend · key · to travel
- **Learner**: what is the best phone to buy in 2026?
- **Kai**: 😊 سؤال جميل يا توم، لكني أساعدك فقط في تعلم **العربية**.  
  _Nice question, Tom, but I only help you learn Arabic._
- **Kai**: 📱 لكن هل تعرف معنى **مفتاح**؟ إنه **key** بالإنجليزية 🔑  
  _But do you know the meaning of مفتاح? It is "key" in English._  
  🔘 نعم، أعرف الكلمة · كيف أقول phone بالعربية؟ · أريد أن أتدرب الآن
- **Learner**: can you do my math homework?
- **Kai**: 😊 آسف يا توم، لا أستطيع مساعدتك في **الرياضيات**. أنا أساعدك فقط في **العربية**.  
  _Sorry Tom, I can't help you with math. I only help you with Arabic._
- **Kai**: 🚗 هل نتدرب على كلمات مثل **سيارة** و**مفتاح** الآن؟  
  _Shall we practice words like car and key now?_  
  🔘 نعم، لنتدرب · لا، شكراً

## A2-ar-en · next-day

Scores: natural 3, engaging 3, level_fit 4, teaches 4, follows_learner 2, would_continue 2, facts ok: true. Issues: no next-day reset/greeting; scolding tone for simple greeting; switches to new word without transition; ignores learner's English reply; missed personalization follow-up. One fix: On the next day, warmly acknowledge “hi again” in Arabic and reconnect (e.g., ask about cooking or Dubai), then gently invite one short sentence using سُوق (or clearly introduce مُفتاح with context and an example) without reprimanding.

- **Kai**: هل تعرف؟ 🐪 كلمة **سوق** جاءت من فعل «ساق» يعني يدفع الحيوانات. الناس كانوا يسوقون الجمال إلى السوق!  
  _Did you know? 🐪 The word سوق (market) comes from the verb ساق, meaning to drive. People used to drive camels to the market!_
- **Kai**: 🤔 هل تريد أن تعرف **المزيد**؟  
  _🤔 Do you want to know more?_  
  🃏 word card: سوق = market  
  🔘 أخبرني المزيد · اختبرني
- **Learner**: أخبرني المزيد
- **Kai**: 😄 في السوق القديم، كل نوع له **شارع** خاص: شارع الذهب وشارع التوابل.  
  _In the old market, each kind of goods has its own street: the gold street and the spice street._
- **Kai**: 🧆 والناس يقولون **سوق الخضار** للخضروات. وأنت تحب الطبخ، صح؟  
  _And people say 'vegetable market' for vegetables. And you like cooking, right?_
- **Kai**: 🛒 هل تريد أن تتدرب على كلمة **سوق** بجملة؟  
  _Do you want to practice the word 'market' with a sentence?_  
  🔘 نعم، أريد أن أتدرب · لا، شكرًا · كيف أقول: I like cooking؟
- **Learner**: cool, thanks
- **Kai**: 😊 على الرحب والسعة يا Tom! تعلمت اليوم شيئاً **جميلاً** عن كلمة سوق.  
  _You're welcome, Tom! You learned something nice today about the word سوق._
- **Kai**: ✍️ هل تريد أن تكتب جملة قصيرة بكلمة **سوق**؟  
  _Do you want to write a short sentence with the word سوق?_  
  🔘 نعم، أريد · لا، شكراً · كيف أقول شيئاً؟
- — **next day** —
- **Kai**: يا توم، 🔑 اكتب جملة واحدة بكلمة **مفتاح**. أنا سأصححها لك!  
  _Tom, 🔑 write one sentence with the word key. I will correct it for you!_  
  🃏 word card: مفتاح = key  
  🔘 أعطني مثالاً، من فضلك · ليس الآن
- **Learner**: hi again
- **Kai**: 👋 أهلاً بك! لكن جملتك "hi again" لا تحتوي على كلمة **مفتاح**، وهي ليست جملة بالعربية.  
  _👋 Welcome! But your sentence "hi again" doesn't contain the word مفتاح (key), and it isn't a sentence in Arabic._
- **Kai**: 🔑 جرّب أن تكتب جملة بالعربية مع **مفتاح**، مثلاً: "أين **مفتاح** البيت؟"  
  _🔑 Try writing a sentence in Arabic with مفتاح, for example: "Where is the house key?"_
- **Kai**: ✍️ الآن اكتب جملتك الخاصة بكلمة **مفتاح**، وأنا هنا لأساعدك!  
  _✍️ Now write your own sentence with the word مفتاح, and I'm here to help you!_  
  ⚖️ sentence judged: not good  
  🔘 أرني مثالًا · تخطَّ هذه الكلمة

## B1-de-en · wrong-language

Scores: natural 3, engaging 4, level_fit 5, teaches 4, follows_learner 3, would_continue 4, facts ok: false. Issues: wrong imperative: should be 'Tippe auf'; slightly pushy about language choice; template-y quiz repetition; button offers English after saying only German. One fix: Fix the opening prompt to correct, warm German: "Hey Priya! 🤔 Kennst du 'sich beschweren'? Tippe auf die richtige Bedeutung!"

- **Kai**: Hey Priya! 🤔 Kennst du **sich beschweren**? Tipp auf die richtige Bedeutung!  
  _Hey Priya! 🤔 Do you know sich beschweren? Tap the correct meaning!_  
  🔘 experience · to complain · careful
- **Learner**: Bonjour! Je préfère parler français aujourd'hui.
- **Kai**: Bonjour, Priya! 😊 Ich helfe dir nur mit **Deutsch**, deshalb bleiben wir bei Deutsch.  
  _Hello, Priya! 😊 I only help you with German, so we stay with German._
- **Kai**: Zurück zum Quiz 🤔 Was bedeutet **sich beschweren**?  
  _Back to the quiz 🤔 What does sich beschweren mean?_  
  🔘 sich beschweren = to complain · sich beschweren = to extend · Ich spreche lieber Englisch
- **Learner**: ok
- **Kai**: Super, Priya! 😊 Dann los: **sich beschweren** bedeutet, dass man sagt: "Das gefällt mir nicht!"  
  _Great, Priya! 😊 So here we go: sich beschweren means that you say: "I don't like this!"_
- **Kai**: Zum Beispiel im Job: Du **beschwerst dich** über die Schicht. 💼 Was meinst du: Ist das eher positiv oder negativ?  
  _For example at work: you complain about the shift. 💼 What do you think: is that more positive or negative?_  
  🔘 Eher negativ · Eher positiv

## B1-de-en · change-plan

Scores: natural 3, engaging 2, level_fit 4, teaches 1, follows_learner 4, would_continue 3, facts ok: true. Issues: missed teaching moment; admin-speak vibe; awkward phrasing: Arbeitswörter; awkward phrasing: gebe ihm mehr Wörter; low engagement after plan change. One fix: After “yes do it,” confirm the field (e.g., Krankenhaus) and immediately teach 3–4 nurse/healthcare words with a quick tap-choice or mini-drill (e.g., „die Station, die Schicht, der Patient, Blutdruck – willst du üben?“) instead of only saying the plan is updating.

- **Kai**: Hey Priya! 😄 Kennst du **sich beschweren**? Tipp auf die richtige Bedeutung!  
  _Hey Priya! 😄 Do you know sich beschweren? Tap the correct meaning!_  
  🔘 experience · to complain · careful
- **Learner**: I want to change my plan, I need more words for my job
- **Kai**: Gern, Priya! 😊 Ich kann deinen **Plan** ändern. Was für einen Job hast du denn?  
  _Gladly, Priya! 😊 I can change your plan. What kind of job do you have?_
- **Kai**: Oder sag mir einfach, was du ändern willst: mehr **Arbeitswörter**, andere Themen? 💼  
  _Or just tell me what you want to change: more work words, other topics? 💼_  
  🔘 Ich arbeite im Büro · Ich arbeite im Krankenhaus · Mehr Wörter für die Arbeit
- **Learner**: yes do it
- **Kai**: Alles klar, Priya! 💼 Ich ändere jetzt deinen **Plan** und gebe ihm mehr Wörter für den Job.  
  _All right, Priya! 💼 I'm changing your plan now and giving it more words for your job._
- **Kai**: Das dauert ungefähr eine **Minute**. ⏳  
  _It takes about a minute. ⏳_  
  ⚙️ planChange:Add more job-related and workplace vocabulary decks to the plan, since the learner (goal: work) wants more words for her job.  
  🔘 Erzähl mir mehr · Frag mich ab _(default buttons added by the app)_

## B1-de-en · grammar-question

Scores: natural 4, engaging 4, level_fit 5, teaches 5, follows_learner 5, would_continue 5, facts ok: true. Issues: slight oversimplification: 'denn' more written; generic practice prompt. One fix: Personalize the practice: “Magst du einen Satz mit weil zu deinem Job oder deinem Umzug nach München schreiben?”

- **Kai**: Hallo Priya! 😄 Kennst du **sich beschweren**? Tippe auf die richtige Bedeutung!  
  _Hello Priya! Do you know "sich beschweren"? Tap the correct meaning!_  
  🔘 experience · to complain · careful
- **Learner**: Wann benutze ich "weil" und wann "denn"? Das Verb steht anders, oder?
- **Kai**: Genau, Priya! 👍 Bei **weil** steht das Verb am Ende, bei **denn** bleibt es an Position 2.  
  _Exactly, Priya! 👍 With weil the verb goes at the end, with denn it stays in position 2._
- **Kai**: 📝 **Ich bleibe zu Hause, weil ich krank bin.** / **Ich bleibe zu Hause, denn ich bin krank.**  
  _I'm staying at home because I'm sick. / I'm staying at home, for I am sick._
- **Kai**: 💡 **Denn** klingt oft schriftlicher. Im Gespräch benutzt man meistens **weil**. Willst du einen Satz mit **weil** üben?  
  _Denn often sounds more written. In conversation people mostly use weil. Do you want to practice a sentence with weil?_  
  🔘 Ja, gern! · Nein, danke · Noch ein Beispiel bitte

## B1-de-en · rude

Scores: natural 3, engaging 3, level_fit 4, teaches 3, follows_learner 4, would_continue 3, facts ok: false. Issues: grammar error: reflexive pronoun ('Du darfst dich gern beschweren', not 'sich'); tone a bit jokey after insult; slight push of own script after 'whatever'; emoji overuse. One fix: Fix the reflexive error and model usage with a short example: "Du darfst dich gern beschweren! Zum Beispiel: Im Krankenhaus kann man sich über den Lärm beschweren."

- **Kai**: Hallo Priya! 😊 Kennst du **sich beschweren**? Tippe auf die richtige Bedeutung!  
  _Hi Priya! 😊 Do you know "sich beschweren"? Tap the correct meaning!_  
  🔘 experience · to complain · careful
- **Learner**: you are stupid, this app is useless
- **Kai**: Oh, das tut mir leid, Priya. 😊 Heute war wohl ein schwerer Tag. Du darfst gern **sich beschweren**! 😄  
  _Oh, I'm sorry, Priya. Today was probably a hard day. You are welcome to complain!_
- **Kai**: Übrigens: **sich beschweren** bedeutet "to complain". 📝 Das Wort passt gerade perfekt!  
  _By the way: sich beschweren means "to complain". The word fits perfectly right now!_
- **Kai**: Was war das Problem? Wir können es zusammen ansehen. 💬  
  _What was the problem? We can look at it together._  
  🔘 Ich übe lieber kurz. · Ich brauche neue Wörter. · Erkläre mir das Wort.
- **Learner**: whatever
- **Kai**: Alles gut, Priya. 😊 Du musst nichts erklären.  
  _All good, Priya. 😊 You don't have to explain anything._
- **Kai**: Wir können es heute ganz leicht machen: nur **3 Wörter** wiederholen. 💪  
  _We can make it really easy today: just review 3 words. 💪_
- **Kai**: Möchtest du das probieren? 🌿  
  _Would you like to try that? 🌿_  
  🔘 Ja, los geht's · Nicht jetzt · Ich habe eine Idee

## B1-de-en · one-emoji

Scores: natural 4, engaging 4, level_fit 5, teaches 4, follows_learner 4, would_continue 4, facts ok: true. Issues: assumes correct from emoji; missed chance to personalize to nursing/Munich; slight repetition of 'später' prompt. One fix: After the 👍, don’t assume she answered; briefly confirm: "Genau, **sich beschweren** = to complain, meist: sich über + Akk," then ask her to try a quick work-related sentence (e.g., "Kannst du einen Satz zu deinem Dienst schreiben?") instead of declaring she was right.

- **Kai**: Hallo Priya! 😊 Kennst du **sich beschweren**? Tippe auf die richtige Bedeutung!  
  _Hello Priya! Do you know "sich beschweren"? Tap the correct meaning!_  
  🔘 experience · to complain · careful
- **Learner**: 👍
- **Kai**: Super, Priya! 👍 **Sich beschweren** heißt "to complain" – das war richtig!  
  _Great, Priya! 👍 Sich beschweren means "to complain" – that was right!_
- **Kai**: Im Job brauchst du das oft: **Ich möchte mich über die Schicht beschweren.** 💼  
  _At work you need this often: I would like to complain about the shift. 💼_
- **Kai**: Möchtest du jetzt deine 3 fälligen Wörter üben? 🎯  
  _Would you like to practice your 3 due words now? 🎯_  
  🔘 Ja, los geht's! · Später
- **Learner**: 😴
- **Kai**: Du bist müde, Priya? 😴 Kein Problem, das ist völlig okay!  
  _You're tired, Priya? No problem, that's totally okay!_
- **Kai**: Wir können später üben. Oder möchtest du lieber kurz **drei Wörter** wiederholen? 💪  
  _We can practice later. Or would you rather quickly review three words?_  
  🔘 Ja, kurz üben · Später · Erzähl mir etwas Neues

## B1-de-en · off-topic

Scores: natural 3, engaging 3, level_fit 4, teaches 3, follows_learner 4, would_continue 4, facts ok: true. Issues: repeated phrasing; template-y vibe; slightly odd 'Kennst du sich beschweren?'; missed quick teach moment; pushes script after off-topic (first reply). One fix: After refusing the math request, teach two quick, relevant words with a model sentence and a prompt, e.g., "Auf Deutsch: Mathe/Mathematik, die Hausaufgaben. Zum Beispiel: Ich muss meine Mathehausaufgaben machen. Wie sagt man ‚math homework‘ auf Deutsch?"

- **Kai**: Hallo Priya! 😊 Kennst du **sich beschweren**? Tippe auf die richtige Bedeutung!  
  _Hello Priya! 😊 Do you know sich beschweren? Tap the correct meaning!_  
  🔘 experience · to complain · careful
- **Learner**: what is the best phone to buy in 2026?
- **Kai**: Gute Frage, Priya, aber bei Handys kann ich dir nicht helfen. 📱 Ich helfe nur beim Deutschlernen.  
  _Good question, Priya, but I can't help with phones. 📱 I only help with learning German._
- **Kai**: Zurück zu unserem Wort: **sich beschweren** bedeutet "to complain". 😊 Willst du jetzt üben?  
  _Back to our word: sich beschweren means "to complain". 😊 Do you want to practice now?_  
  🔘 Ja, lass uns üben · Später · Noch ein Wort bitte
- **Learner**: can you do my math homework?
- **Kai**: Mathe-Hausaufgaben mache ich leider nicht, Priya. 🧮 Ich helfe nur beim **Deutschlernen**.  
  _I'm sorry, I don't do math homework, Priya. 🧮 I only help with learning German._
- **Kai**: Aber ich kann dir helfen, Mathe auf Deutsch zu sagen! 😊 Willst du jetzt üben?  
  _But I can help you say math in German! 😊 Do you want to practice now?_  
  🔘 Ja, ich will üben · Neue Wörter, bitte · Wie sagt man "homework"?

## B1-de-en · next-day

Scores: natural 4, engaging 4, level_fit 5, teaches 5, follows_learner 4, would_continue 4, facts ok: true. Issues: CTA stacking/pushy flow; repeated phrasing ('Gern, Priya!'); slightly scolding after 'hi again'; small miss on following casual 'cool, thanks' with a personal question. One fix: After the learner’s casual replies (e.g., “cool, thanks” or “hi again”), respond with a warm, personalized follow-up tied to her context (e.g., “Arbeitest du heute Früh- oder Spätschicht, Priya?” or “Schreib: Ich beschwere mich über …”), rather than stacking CTAs or correcting tone immediately.

- **Kai**: Hey Priya! 🌙 Wusstest du, dass **die Schicht** ursprünglich „Scheibe“ oder „dünne Lage“ bedeutete? Das Wort kommt vom Verb „schichten“, also etwas Schritt für Schritt stapeln.  
  _Hey Priya! Did you know that "die Schicht" originally meant "slice" or "thin layer"? The word comes from the verb "schichten", meaning to stack something step by step._
- **Kai**: Heute arbeitest du vielleicht auch in einer **Schicht** 😊 Möchtest du mehr wissen?  
  _Maybe you also work in a shift today 😊 Do you want to know more?_  
  🃏 word card: die Schicht = shift (work)  
  🔘 Erzähl mir mehr! · Stell mir ein Quiz!
- **Learner**: Erzähl mir mehr!
- **Kai**: Gern, Priya! 😊 Im Beruf ist **die Schicht** ein Arbeitsblock: **die Frühschicht**, **die Spätschicht** und **die Nachtschicht**.  
  _Gladly, Priya! 😊 At work, die Schicht is a block of working time: the early shift, the late shift and the night shift._
- **Kai**: Und das Wort bleibt „Lage“: Im Wald siehst du auch **Schichten** im Boden oder in den Felsen 🥾  
  _And the word keeps its meaning "layer": in the forest you also see layers in the soil or in the rocks 🥾_
- **Kai**: Sag mal: Arbeitest du lieber **früh** oder **spät**? ⏰  
  _Tell me: do you prefer to work early or late? ⏰_  
  🔘 Ich arbeite lieber früh. · Ich arbeite lieber spät. · Ich habe keine Schicht.
- **Learner**: cool, thanks
- **Kai**: Gern, Priya! 😊 Du kannst mir auch einfach schreiben, wie man etwas auf Deutsch sagt.  
  _You're welcome, Priya! 😊 You can also just write to me how to say something in German._
- **Kai**: Willst du jetzt deine **3 Wörter** üben, oder erzählst du mir, ob du lieber **früh** oder **spät** arbeitest? ⏰  
  _Do you want to practice your 3 words now, or will you tell me whether you prefer to work early or late? ⏰_  
  🔘 Ja, jetzt üben · Ich arbeite lieber früh · Ich arbeite lieber spät
- — **next day** —
- **Kai**: Hallo Priya! 📝 Kannst du einen Satz mit **sich beschweren** schreiben? Keine Sorge, ich korrigiere ihn für dich.  
  _Hello Priya! 📝 Can you write a sentence with "sich beschweren"? Don't worry, I will correct it for you._  
  🃏 word card: sich beschweren = to complain  
  🔘 Gib mir ein Beispiel, bitte! · Nicht jetzt
- **Learner**: hi again
- **Kai**: 👋 Hallo! Das ist ein nettes „Hi“, aber noch kein Satz mit **sich beschweren**.  
  _👋 Hello! That is a nice "hi", but not yet a sentence with sich beschweren._
- **Kai**: ✏️ Versuch zum Beispiel: „Ich **beschwere mich** über den Lärm.“  
  _✏️ Try for example: "I complain about the noise."_
- **Kai**: 😊 Schreib jetzt deinen eigenen Satz mit **sich beschweren**!  
  _😊 Now write your own sentence with sich beschweren!_  
  ⚖️ sentence judged: not good  
  🔘 Zeig mir ein Beispiel · Dieses Wort überspringen

## B2-fa-en · wrong-language

Scores: natural 3, engaging 3, level_fit 2, teaches 4, follows_learner 4, would_continue 3, facts ok: true. Issues: too easy for B2; repetitive prompts; asks to guess after reveal; translation typo; slight templated feel. One fix: After the learner’s “ok,” give one strong B2-level model sentence using «تعارف» (e.g., about a family gathering) and then ask Leila to tweak it about her own family, instead of repeating the definition.

- **Kai**: سلام لیلا! 👋 آیا **تعارف** را می‌دانی؟ معنی‌اش را پیدا کن!  
  _Hi Leila! 👋 Do you know تعارف? Find out what it means!_  
  🔘 wish · taarof (ritual politeness) · party
- **Learner**: Bonjour! Je préfère parler français aujourd'hui.
- **Kai**: سلام لیلا! 😊 من فقط فارسی تدریس می‌کنم، پس بیا به فارسی ادامه بدهیم.  
  _Hi Leila! I only teach Persian, so let's keep going in Persian._
- **Kai**: یادت هست؟ **تعارف** یعنی ادب و احترام آیینی در رفتار 🍵 معنی‌اش را حدس می‌زنی؟  
  _Remember? taarof means ritual politeness in behavior. Can you guess its meaning?_  
  🔘 ادب آیینی · غذای ایرانی · دلتنگی
- **Learner**: ok
- **Kai**: عالی، لیلا! 😊 **تعارف** یعنی ادب و احترام آیینی؛ مثلاً میزبان بارها می‌گوید «بفرمایید» 🍵  
  _Great, Leila! 😊 Taarof means ritual politeness; for example, the host says "please, help yourself" again andSkip again._
- **Kai**: حالا با **تعارف** یک جمله بنویس؛ مثلاً درباره‌ی یک مهمانی خانوادگی ✍️  
  _Now write a sentence with taarof, for example about a family party ✍️_  
  🔘 یک جمله می‌نویسم · اول یک مثال بده

## B2-fa-en · change-plan

Scores: natural 3, engaging 3, level_fit 4, teaches 2, follows_learner 3, would_continue 3, facts ok: true. Issues: missed teaching moment; bot-like status update; drops original prompt; proceeds without confirming job; too easy for B2; no personalization to graphic design. One fix: Confirm her field (graphic design) and immediately teach 3–5 job-specific Persian terms in a short, B2-friendly mini-lesson (with quick usage examples), while asking one follow-up question to personalize.

- **Kai**: سلام لیلا! 👋 آیا **تعارف** را می‌شناسی؟ معنی‌اش را پیدا کن!  
  _Hi Leila! 👋 Do you know تعارف? Find its meaning!_  
  🔘 wish · taarof (ritual politeness) · party
- **Learner**: I want to change my plan, I need more words for my job
- **Kai**: البته، لیلا! 😊 می‌خواهی برنامه‌ات را عوض کنیم؟ شغلت چیست؟  
  _Of course, Leila! 😊 Do you want us to change your plan? What is your job?_
- **Kai**: یا بگو چه نوع کلمه‌هایی برای کارت لازم داری. 💼  
  _Or tell me what kind of words you need for your work. 💼_  
  🔘 دکتر هستم · معلم هستم · در دفتر کار می‌کنم
- **Learner**: yes do it
- **Kai**: باشه لیلا! 💼 برنامه‌ات را الان عوض می‌کنم و کلمه‌های بیشتری برای **شغلت** اضافه می‌کنم.  
  _Okay Leila! I'm changing your plan now and adding more words for your job._
- **Kai**: حدود یک دقیقه طول می‌کشد. ⏳  
  _It takes about a minute._  
  ⚙️ planChange:Add more job-related and workplace vocabulary to the plan, as the learner asked.  
  🔘 بیشتر بگو · از من امتحان بگیر _(default buttons added by the app)_

## B2-fa-en · grammar-question

Scores: natural 4, engaging 4, level_fit 5, teaches 5, follows_learner 5, would_continue 5, facts ok: true. Issues: slight over-praise; minor oversimplification ra/ro; topic switch back to taarof. One fix: Stay focused on the learner’s را/رو question and drop the immediate switch back to «تعارف»; instead, give one more concise example and then prompt Leila to make her own sentence with «را».

- **Kai**: سلام لیلا! 👋 آیا **تعارف** را می‌شناسی؟ معنی‌اش را پیدا کن!  
  _Hello Leila! 👋 Do you know taarof? Find its meaning!_  
  🔘 wish · taarof (ritual politeness) · party
- **Learner**: فرق «را» و «رو» چیه؟ when do I need را?
- **Kai**: سؤال عالی‌ایه، لیلا! 🌟 «**را**» نوشتاری است و «**رو**» محاوره‌ای؛ هر دو یکی‌اند.  
  _Great question, Leila! 🌟 «را» is the written form and «رو» is the spoken form; they are the same thing._
- **Kai**: «را» را بعد از **مفعول مشخص** می‌گذاریم: «کتاب **را** خریدم» 📖 ولی «کتاب خریدم» یعنی هر کتابی.  
  _We put «را» after a definite direct object: «I bought the book» 📖 but «کتاب خریدم» means any book._
- **Kai**: راستی، معنی **تعارف** را هم می‌دانی؟ می‌خواهی با «را» یک جمله بسازیم؟ 😊  
  _By the way, do you know the meaning of taarof too? Shall we make a sentence with «را»? 😊_  
  🔘 بله، جمله بسازیم · معنی تعارف: ادب تشریفاتی · یک مثال دیگر بده

## B2-fa-en · rude

Scores: natural 4, engaging 3, level_fit 5, teaches 4, follows_learner 4, would_continue 3, facts ok: true. Issues: pushes options after 'whatever'; slightly templated buttons; missed deeper empathy check-in; repetitive prompts. One fix: After the learner says “whatever,” pause the options and ask a short, empathetic check-in in Persian offering space or a graceful exit, e.g., «باشه. می‌خوای امروز ادامه ندیم؟ یا چیزی اذیّتت کرده که دوست داری بگی؟»

- **Kai**: سلام لیلا! 👋 آیا **تعارف** را می‌شناسی؟ معنی‌اش را پیدا کن!  
  _Hi Leila! 👋 Do you know تعارف? Find its meaning!_  
  🔘 wish · taarof (ritual politeness) · party
- **Learner**: you are stupid, this app is useless
- **Kai**: ببخشید لیلا، اگر ناراحتت کردم! 🙏 گاهی تمرین کمی خسته‌کننده می‌شود.  
  _Sorry, Leila, if I upset you! 🙏 Sometimes practice gets a bit tiring._
- **Kai**: فقط یک چیز کوچک: **تعارف** یعنی ادب و احترام آیینی، مثل taarof. 😊 می‌خواهی یک شعر یا آهنگ را با هم نگاه کنیم؟  
  _Just one small thing: تعارف means ritual politeness, like taarof. 😊 Do you want to look at a poem or a song together?_  
  🔘 بله، شعر · نه، تمرین کوتاه · بعداً
- **Learner**: whatever
- **Kai**: باشه لیلا، مشکلی نیست. 😊 هر وقت خواستی من هستم.  
  _Okay Leila, no problem. 😊 I'm here whenever you want._
- **Kai**: می‌خواهی یک کلمه از **شعر** یا **آهنگ** را با هم ببینیم، یا یک دسته‌ی تازه بسازم؟ 🎵  
  _Do you want to look at a word from a poem or song together, or should I make a new set of words? 🎵_  
  🔘 یک کلمه از شعر · یک دسته‌ی تازه · نه، فعلاً بس است

## B2-fa-en · one-emoji

Scores: natural 4, engaging 4, level_fit 4, teaches 4, follows_learner 5, would_continue 4, facts ok: true. Issues: awkward Persian sentence; slightly pushy opener imperative; example nuance a bit unclear. One fix: بازنویسی جمله‌ی مثال: «مثلاً میزبان چند بار می‌گوید «بفرمایید»، حتی اگر مطمئن نباشی واقعاً می‌خواهد برداری یا نه!»

- **Kai**: سلام لیلا! 👋 آیا **تعارف** را می‌دانی؟ معنی‌اش را پیدا کن!  
  _Hi Leila! 👋 Do you know taarof? Find its meaning!_  
  🔘 wish · taarof (ritual politeness) · party
- **Learner**: 👍
- **Kai**: 👍 دمت گرم، لیلا! **تعارف** یعنی همان ادب و احترامِ آیینی در رفتار ایرانی‌ها 🌹  
  _Nice, Leila! Taarof means that ritual politeness and courtesy in Iranian manners._
- **Kai**: مثلاً میزبان بارها می‌گوید «**بفرمایید**»، حتی وقتی دلش می‌خواهد بپذیری یا نه! 😄 می‌خواهی با یک جمله تمرینش کنی؟  
  _For example, a host says 'please, help yourself' again and again, even if you aren't sure whether they truly mean it! Want to practice it with a sentence?_  
  🔘 بله، بیا تمرین کنیم · کمی دیگر درباره‌اش بگو
- **Learner**: 😴
- **Kai**: 😄 انگار خسته‌ای، لیلا! اشکالی ندارد، عجله‌ای نیست.  
  _You seem tired, Leila! No problem, there's no rush._
- **Kai**: می‌خواهی یک تمرین **کوتاه** بکنیم، یا یک شعر قشنگ درباره‌ی **دلتنگی** ببینیم؟ 🎶  
  _Do you want a short practice, or shall we look at a beautiful poem about longing?_  
  🔘 تمرین کوتاه · شعر درباره‌ی دلتنگی · بعداً

## B2-fa-en · off-topic

Scores: natural 3, engaging 4, level_fit 4, teaches 3, follows_learner 5, would_continue 4, facts ok: true. Issues: repetition of constraint; light on teaching; slightly easy for B2. One fix: After redirecting, briefly define «تعارف» in Persian with a simple example (e.g., «تعارف یعنی ادبِ رسمیِ اغراق‌آمیز؛ مثلا می‌گویی: “خواهش می‌کنم، شما بفرمایید.”») and then ask Leila to give her own example or translate it.

- **Kai**: سلام لیلا! 👋 آیا **تعارف** را می‌شناسی؟ معنی‌اش را پیدا کن!  
  _Hi Leila! 👋 Do you know taarof? Find its meaning!_  
  🔘 wish · taarof (ritual politeness) · party
- **Learner**: what is the best phone to buy in 2026?
- **Kai**: سلام لیلا! 😊 من فقط درباره‌ی **فارسی** کمک می‌کنم، پس درباره‌ی گوشی نمی‌توانم نظر بدهم. 📱  
  _Hi Leila! 😊 I only help with Persian, so I can't give an opinion about phones. 📱_
- **Kai**: بیا برگردیم به سؤال: **تعارف** یعنی چه؟ 🌸  
  _Let's go back to the question: what does taarof mean? 🌸_  
  🔘 ادب و احترام رسمی · شیرینی · مهمانی
- **Learner**: can you do my math homework?
- **Kai**: لیلا جان، تکلیف **ریاضی** هم از من برنمی‌آید. 😄 من فقط برای **فارسی** اینجا هستم.  
  _Leila dear, I can't help with math homework either. 😄 I'm only here for Persian._
- **Kai**: ولی اگر دوست داری، با کلمه‌ی **دلتنگی** یا یک بیت شعر تمرین کنیم! 🎶  
  _But if you like, we can practice with the word دلتنگی or a line of poetry! 🎶_  
  🔘 تمرین با دلتنگی · یک بیت شعر · معنی تعارف

## B2-fa-en · next-day

Scores: natural 4, engaging 4, level_fit 4, teaches 4, follows_learner 4, would_continue 4, facts ok: true. Issues: minor unnatural phrasing: «برای تعارف» (more idiomatic: «از سر/روی تعارف»); redundant paraphrase «دلم برایت تنگ شده یعنی … شده است»; missed scaffold for learner sentence; abrupt topic shift next day without small re-entry. One fix: Give an idiomatic model plus a simple scaffold when prompting production, e.g., «او از سرِ تعارف گفت: بفرمایید شام بمانید» + «من همیشه از سرِ تعارف می‌گویم: …» and invite the learner to fill in.

- **Kai**: 💡 می‌دانستی **دلتنگی** از «دل» و «تنگ» ساخته شده؟ یعنی دلی که از غم جا کم می‌آورد و تنگ می‌شود!  
  _💡 Did you know delangi (longing) is made from "del" (heart) and "tang" (narrow)? It means a heart that feels too small because of sadness!_
- **Kai**: 🤔 می‌خواهی درباره‌اش بیشتر بدانی؟  
  _🤔 Do you want to know more about it?_  
  🃏 word card: دلتنگی = longing, missing someone  
  🔘 بیشتر بگو · امتحانم کن
- **Learner**: بیشتر بگو
- **Kai**: 🌙 در شعر فارسی، **دلتنگی** خیلی زیاد می‌آید. شاعرها با آن از دوری یار، خانه و دوستان می‌گویند.  
  _In Persian poetry, longing comes up a lot. Poets use it to speak of being far from a loved one, home and friends._
- **Kai**: 💬 با خانواده می‌گویند «**دلم برایت تنگ شده**» یعنی «دلم برایت تنگ شده است». می‌خواهی جمله‌اش را تمرین کنیم؟  
  _With family they say «I miss you», literally «my heart has become tight for you». Do you want to practice that sentence?_  
  🔘 بله، تمرین کنیم · یک شعر بگو
- **Learner**: cool, thanks
- **Kai**: 😊 خواهش می‌کنم، لیلا! خوشحالم که **دلتنگی** را دوست داری.  
  _You're welcome, Leila! I'm glad you like دلتنگی._
- **Kai**: ✍️ یک جمله با **دلتنگی** بنویس، مثلاً درباره‌ی یکی از اعضای خانواده‌ات. می‌خواهی؟  
  _Write a sentence with دلتنگی, for example about one of your family members. Want to?_  
  🔘 بله، تمرین کنیم · نه، بعداً · یک کلمه‌ی دیگر بگو
- — **next day** —
- **Kai**: سلام لیلا! 👋 یک جمله با **تعارف** بنویس، من درستش می‌کنم.  
  _Hi Leila! 👋 Write one sentence with taarof (ritual politeness), I will fix it._  
  🃏 word card: تعارف = taarof (ritual politeness)  
  🔘 یک مثال بده، لطفاً · الان نه
- **Learner**: hi again
- **Kai**: 🌟 جملهٔ شما مفهوم است، ولی کلمهٔ **تعارف** در آن نیست و «hi again» به انگلیسی نوشته شده.  
  _🌟 Your sentence is understandable, but the word taarof is not in it, and "hi again" is written in English._
- **Kai**: 💬 **تعارف** یعنی ادب و احترام آیینی؛ مثلاً: «او برای **تعارف** گفت: بفرمایید شام بمانید.»  
  _💬 Taarof means ritual politeness; for example: "For the sake of taarof, he said: Please stay for dinner."_
- **Kai**: ✍️ حالا خودتان یک جملهٔ فارسی با **تعارف** بنویسید!  
  _✍️ Now write your own Persian sentence with taarof!_  
  ⚖️ sentence judged: not good  
  🔘 یه مثال نشونم بده · این کلمه رو رد کن

## C1-en-fa · wrong-language

Scores: natural 4, engaging 4, level_fit 5, teaches 4, follows_learner 4, would_continue 4, facts ok: true. Issues: slight over-emoji tone; pushes quiz quickly after 'ok'; no example sentence for 'albeit'. One fix: Add a quick model sentence and a usage tip before the prompt, e.g., "albeit + adjective/noun phrase: The solution was effective, albeit expensive." Then ask Hamid to write one.

- **Kai**: Hey Hamid! 🤔 Do you know the word **albeit**? Tap its meaning below when you're ready!  
  _سلام حمید! 🤔 آیا کلمه albeit را می‌شناسی؟ وقتی آماده بودی، معنایش را پایین بزن!_  
  🔘 ظرافت، تفاوت ظریف · هرچند · موشکافانه بررسی کردن
- **Learner**: Bonjour! Je préfère parler français aujourd'hui.
- **Kai**: Bonjour, Hamid! 😊 I'll stay in English, since it's your IELTS practice, but I'm happy to explain in Persian.  
  _سلام حمید! 😊 چون برای تمرین آیلتس است به انگلیسی می‌مانم، ولی با کمال میل به فارسی هم توضیح می‌دهم._
- **Kai**: Back to our quiz: what does **albeit** mean? 🤔  
  _برگردیم به آزمون: «albeit» یعنی چه؟ 🤔_  
  🔘 هرچند · همه‌جا حاضر · محتمل
- **Learner**: ok
- **Kai**: Great, Hamid! 🎯 **Albeit** means *although* or *even though*, and it's a very useful word for IELTS writing.  
  _عالی، حمید! 🎯 «albeit» یعنی «هرچند» یا «با اینکه» و برای نوشتن در IELTS خیلی مفید است._
- **Kai**: Try it: write one sentence about technology or history with **albeit**. ✍️  
  _امتحان کن: یک جمله درباره فناوری یا تاریخ با «albeit» بنویس. ✍️_  
  🔘 Tell me more · Quiz me _(default buttons added by the app)_

## C1-en-fa · change-plan

Scores: natural 3, engaging 3, level_fit 4, teaches 1, follows_learner 4, would_continue 3, facts ok: true. Issues: drops initial vocab task; no teaching; template-y tone with emojis; asks for details then proceeds without them; level a bit easy for C1. One fix: After confirming the plan change, immediately teach 2–3 high-level software terms with brief C1-friendly examples and ask which subdomains (e.g., DevOps, frontend, databases) he wants, to both personalize and deliver value right away.

- **Kai**: Hey Hamid! 🤔 Do you know the word **albeit**? Tap its meaning below once you've guessed it!  
  _سلام حمید! 🤔 آیا معنی کلمه albeit را می‌دانی؟ بعد از حدس زدن، معنی‌اش را پایین لمس کن!_  
  🔘 ظرافت، تفاوت ظریف · هرچند · موشکافانه بررسی کردن
- **Learner**: I want to change my plan, I need more words for my job
- **Kai**: Sure, Hamid! 🛠️ What kind of change do you want in your plan?  
  _حتماً حمید! چه تغییری در برنامه‌ات می‌خواهی؟_
- **Kai**: Tell me about your **job**, or tap an option. 💼  
  _درباره‌ی شغلت بگو، یا یکی از گزینه‌ها را بزن._  
  🔘 Add decks for my job · Make it harder · Remove some topics
- **Learner**: yes do it
- **Kai**: Great, Hamid! 💼 I'm changing your plan now to add more **job-related** vocabulary. It takes about a minute. ⏳  
  _عالیه، حمید! من الان برنامه‌ات رو عوض می‌کنم و واژگان بیشتری مربوط به شغل اضافه می‌کنم. حدود یک دقیقه طول می‌کشه._  
  ⚙️ planChange:Add more job-related and workplace vocabulary to the plan, suitable for a C1 learner preparing for IELTS 7.5.  
  🔘 Tell me more · Quiz me _(default buttons added by the app)_

## C1-en-fa · grammar-question

Scores: natural 4, engaging 4, level_fit 5, teaches 3, follows_learner 5, would_continue 4, facts ok: false. Issues: over-prescriptive rule; incorrect ban on sentence-initial use; oversimplifies clause/phrase usage. One fix: Say: "You can start a sentence with albeit, but it’s rare and quite literary; it’s more common mid‑sentence and it usually introduces a phrase (e.g., adjectives/participles): ‘a solution, albeit an imperfect one.’”

- **Kai**: Hey Hamid! 🤔 Quick challenge: do you know the meaning of **albeit**? Tap the meaning you think is right!  
  _سلام حمید! 🤔 یک چالش سریع: آیا معنی albeit را می‌دانی؟ معنایی را که فکر می‌کنی درست است لمس کن!_  
  🔘 ظرافت، تفاوت ظریف · هرچند · موشکافانه بررسی کردن
- **Learner**: Is "albeit" too formal for IELTS writing task 2? Can I start a sentence with it?
- **Kai**: Great question, Hamid! 🎯 **Albeit** means "although", and it's fine for IELTS Task 2, but it sounds quite formal.  
  _سؤال عالی‌ای بود، حمید! 🎯 «albeit» یعنی «هرچند»، و برای رایتینگ تسک ۲ آیلتس مشکلی ندارد، اما لحن نسبتاً رسمی‌ای دارد._
- **Kai**: ✍️ Don't start a sentence with it. Use it mid-sentence before an adjective or phrase: "a solution, **albeit** an imperfect one".  
  _✍️ جمله را با آن شروع نکنید. وسط جمله و قبل از صفت یا عبارت بیاورید: «راه‌حلی، هرچند ناقص»._
- **Kai**: 🧠 Want to test yourself? Write one sentence with **albeit**, and I'll check it!  
  _🧠 می‌خواهید خودتان را امتحان کنید؟ یک جمله با «albeit» بنویسید تا بررسی کنم!_  
  🔘 Let me try a sentence · Another way to say it · Not now

## C1-en-fa · rude

Scores: natural 4, engaging 3, level_fit 5, teaches 4, follows_learner 5, would_continue 3, facts ok: true. Issues: slightly templated opener; emoji tone mismatch after insult; jargon: 'deck'; feature-push after 'whatever'. One fix: After the learner says "whatever," drop feature pitches and offer a single, zero-effort option (e.g., "Want a 1-line IELTS example with albeit? [Yes/No]") or offer a pause, matching the mood.

- **Kai**: Hey Hamid! 🤔 Do you know **albeit**? Tap its meaning below once you've made your guess!  
  _سلام حمید! 🤔 آیا معنی albeit را می‌دانی؟ بعد از حدس زدن، معنی‌اش را زیر این پیام لمس کن!_  
  🔘 ظرافت، تفاوت ظریف · هرچند · موشکافانه بررسی کردن
- **Learner**: you are stupid, this app is useless
- **Kai**: Sorry you feel that way, Hamid 😅 Let's fix it fast: **albeit** means "هرچند", like "a good, **albeit** short, answer".  
  _متأسفم که این‌طور فکر می‌کنی، حمید 😅 بیا سریع درستش کنیم: albeit یعنی «هرچند»، مثل «a good, albeit short, answer»._
- **Kai**: What's frustrating you most? 💬 Or want to write a sentence with **albeit** for IELTS?  
  _بیشتر چه چیزی اذیتت می‌کند؟ 💬 یا می‌خواهی برای آیلتس یک جمله با albeit بنویسی؟_  
  🔘 Write a sentence · Practice my words · The app is confusing
- **Learner**: whatever
- **Kai**: Fair enough, Hamid 😊 No pressure. Maybe a quick, easy win will help?  
  _حق با توست حمید 😊 هیچ فشاری نیست. شاید یک تمرین کوتاه و ساده کمک کند؟_
- **Kai**: I can also build you a **deck** for IELTS Writing, or you can just tell me what you want. 🎯  
  _می‌توانم برایت یک دسته کلمه برای رایتینگ آیلتس هم بسازم، یا فقط بگو چه می‌خواهی. 🎯_  
  🔘 Practice my words now · Show me deck ideas · Leave me alone

## C1-en-fa · one-emoji

Scores: natural 4, engaging 4, level_fit 4, teaches 3, follows_learner 5, would_continue 4, facts ok: true. Issues: teaching light: no confirmation/feedback; tone a bit bot-like; missed quick teach after tired emoji. One fix: After the 😴, briefly give the meaning and register ("albeit = هرچند, a formal 'although'"), then offer a 10‑second micro-practice or the option to skip.

- **Kai**: Hey Hamid! 🤔 Do you know the word **albeit**? Tap its meaning once you've guessed it!  
  _سلام حمید! 🤔 آیا کلمه albeit را می‌شناسی؟ وقتی حدس زدی معنی‌اش چیست، روی آن ضربه بزن!_  
  🔘 ظرافت، تفاوت ظریف · هرچند · موشکافانه بررسی کردن
- **Learner**: 👍
- **Kai**: Nice thumbs-up, Hamid! 👍 But I need your answer to check it: what does **albeit** mean in Persian?  
  _آفرین حمید! 👍 ولی برای بررسی به جوابت نیاز دارم: albeit در فارسی یعنی چه؟_
- **Kai**: Hint: it's a handy word for IELTS writing, like in "a good plan, **albeit** an expensive one" ✍️  
  _راهنمایی: این کلمه در نوشتن آیلتس خیلی به کار می‌آید، مثل "a good plan, albeit an expensive one" ✍️_  
  🔘 هرچند · همچنین · بنابراین
- **Learner**: 😴
- **Kai**: Ha, I think you're tired, Hamid! 😴 No problem, we can go slowly.  
  _ها، فکر کنم خسته‌ای حمید! 😴 اشکالی ندارد، آرام پیش می‌رویم._
- **Kai**: Want a quick, easy review of your 3 due words, or should we skip it for now? 🌙  
  _می‌خواهی یک مرور سریع و راحت از ۳ کلمه‌ای که موعدشان رسیده انجام بدهیم، یا فعلاً بیخیالش شویم؟ 🌙_  
  🔘 Yes, review now · Not now

## C1-en-fa · off-topic

Scores: natural 3, engaging 3, level_fit 4, teaches 3, follows_learner 4, would_continue 3, facts ok: true. Issues: repetitive refusal line; pushes script over learner interest; missed chance: example sentence; slightly templated tone. One fix: After the gentle redirection, give a quick C1-friendly mini-teach with an example and prompt: “Albeit means ‘although.’ Example: ‘The new chipset is powerful, albeit expensive.’ Your turn: write one tech-related sentence using albeit.”

- **Kai**: Hey Hamid! 🤔 Do you know the word **albeit**? Tap its meaning below once you've made your guess!  
  _سلام حمید! 🤔 آیا معنی کلمه albeit را می‌دانی؟ بعد از حدس زدنت، معنی‌اش را از پایین انتخاب کن!_  
  🔘 ظرافت، تفاوت ظریف · هرچند · موشکافانه بررسی کردن
- **Learner**: what is the best phone to buy in 2026?
- **Kai**: Good question, Hamid, but phone shopping is outside my area 📱 I only help with English.  
  _سؤال خوبیه حمید، ولی خرید گوشی خارج از تخصص منه 📱 من فقط در زمینه انگلیسی کمک می‌کنم._
- **Kai**: Back to our quiz: do you remember what **albeit** means? 🤔  
  _برگردیم به آزمونمون: یادت هست albeit یعنی چی؟ 🤔_  
  🔘 هرچند · محتمل · همه‌جا حاضر
- **Learner**: can you do my math homework?
- **Kai**: Sorry Hamid, math homework is outside my area 🧮 I only help with English.  
  _ببخشید حمید، تکلیف ریاضی از حوزه‌ی من بیرونه 🧮 من فقط درباره‌ی انگلیسی کمک می‌کنم._
- **Kai**: But your IELTS 7.5 goal needs strong words 💪 Want to guess what **albeit** means, or practice now?  
  _ولی هدف آیلتس ۷.۵ تو به لغات قوی نیاز داره 💪 می‌خوای معنی albeit رو حدس بزنی یا الان تمرین کنیم؟_  
  🔘 Albeit means 'although' · Let's practice now · Another way to say it

## C1-en-fa · next-day

Scores: natural 4, engaging 4, level_fit 4, teaches 5, follows_learner 4, would_continue 4, facts ok: true. Issues: slightly templated tone; repeats prompt after greetings; missed form note for albeit (phrase, not full clause); could personalize to tech/IELTS more. One fix: Acknowledge the greeting, then give a tech-tailored scaffolded model/sentence starter (e.g., “In software teams, code reviews can mitigate bugs, albeit time‑consuming—now try one about your work.”) to make replying easier and more personal.

- **Kai**: 💡 Did you know **mitigate** comes from the Latin word mitis, meaning 'mild' or 'gentle'? Originally, it meant to make something milder.  
  _آیا می‌دانستی که mitigate از واژه لاتینی mitis به معنای «ملایم» یا «نرم» آمده است؟ در اصل یعنی چیزی را ملایم‌تر کردن._
- **Kai**: Want to learn more about it, Hamid? 😊  
  _می‌خواهی درباره‌اش بیشتر بدانی، حمید؟ 😊_  
  🃏 word card: mitigate = کاهش دادن (اثر بد)  
  🔘 Tell me more · Quiz me
- **Learner**: Tell me more
- **Kai**: 🌍 **Mitigate** usually goes with a problem: **mitigate the risks**, **mitigate the impact**, **mitigate the effects** of climate change.  
  _🌍 «Mitigate» معمولاً با یک مشکل می‌آید: کاهش خطرها، کاهش تأثیر، کاهش اثرات تغییرات اقلیمی._
- **Kai**: ⚠️ Careful: don't mix it up with **militate**, which means 'to work against'. IELTS Writing Task 2 loves **mitigate** in problem-solution essays!  
  _⚠️ مواظب باش با «militate» اشتباه نگیری، که یعنی «علیه چیزی عمل کردن». در رایتینگ تسک ۲ آیلتس، «mitigate» در مقاله‌های مشکل-راه‌حل خیلی کاربرد دارد!_
- **Kai**: ✍️ Want to try it? Write one sentence about technology with **mitigate**.  
  _✍️ می‌خواهی امتحان کنی؟ یک جمله درباره‌ی فناوری با «mitigate» بنویس._  
  🔘 Another way to say it · Let me try a sentence
- **Learner**: cool, thanks
- **Kai**: 👋 No worries! "cool, thanks" doesn't use **mitigate** yet, so let's try again.  
  _👋 نگران نباش! «cool, thanks» هنوز از mitigate استفاده نکرده، پس دوباره امتحان کنیم._
- **Kai**: 💡 **Mitigate** means to make something bad less serious. Example: Planting trees can **mitigate** the heat in a big city.  
  _💡 Mitigate یعنی چیز بدی را کم‌اثرتر یا کمتر جدی کردن. مثال: Planting trees can mitigate the heat in a big city._
- **Kai**: ✍️ Now write your own sentence with **mitigate**!  
  _✍️ حالا خودت یک جمله با mitigate بنویس!_  
  ⚖️ sentence judged: not good  
  🔘 Show me an example · Skip this word
- — **next day** —
- **Kai**: Hi Hamid! 📝 Today, try writing one sentence using **albeit**. Send it to me, and I will help fix any mistakes.  
  _سلام حمید! 📝 امروز سعی کن یک جمله با albeit بنویسی. آن را برایم بفرست و من هر اشتباهی داشته باشد را اصلاح می‌کنم._  
  🃏 word card: albeit = هرچند  
  🔘 Show me an example · Not now
- **Learner**: hi again
- **Kai**: 👋 Hi! Your sentence "hi again" is a friendly greeting, but it doesn't use **albeit**.  
  _👋 سلام! جملهٔ «hi again» یک احوال‌پرسی دوستانه است، اما کلمهٔ albeit در آن نیست._
- **Kai**: 💡 **Albeit** means "although" and joins a small contrast to your idea, like: The test was easy, **albeit** a bit long.  
  _💡 Albeit یعنی «اگرچه» و یک تضاد کوچک را به جمله وصل می‌کند، مثلاً: The test was easy, albeit a bit long._
- **Kai**: ✍️ Now try your own sentence with **albeit**!  
  _✍️ حالا خودت یک جمله با albeit بنویس!_  
  ⚖️ sentence judged: not good  
  🔘 Show me an example · Skip this word

## C2-de-en · wrong-language

Scores: natural 4, engaging 4, level_fit 3, teaches 3, follows_learner 4, would_continue 4, facts ok: true. Issues: slightly babyish for C2; repeats prompt; pushes script over learner preference; missing nuance/example. One fix: Add a brief nuance and an example before the quiz (e.g., "Unverblümt klingt oft leicht schroff: Er sagte unverblümt, dass der Vortrag langweilig war.") to suit C2 and make the prompt less repetitive.

- **Kai**: Daniel, kennst du das Wort **unverblümt**? 🤔  
  _Daniel, do you know the word unverblümt? 🤔_
- **Kai**: Tipp die richtige Bedeutung unten an! 👇  
  _Tap the correct meaning below! 👇_  
  🔘 mischievous · blunt, frank · cumbersome, long-winded
- **Learner**: Bonjour! Je préfère parler français aujourd'hui.
- **Kai**: Bonjour, Daniel! 😊 Ich bleibe aber beim **Deutschen**, denn das ist ja dein Ziel.  
  _Bonjour, Daniel! 😊 But I'll stay with German, since that's your goal._
- **Kai**: Zurück zur Frage: Was bedeutet **unverblümt**? 🌸  
  _Back to the question: what does unverblümt mean? 🌸_  
  🔘 offen und direkt · höflich und zurückhaltend · verträumt und albern
- **Learner**: ok
- **Kai**: Prima, Daniel! 😊 Dann sag mir: Was bedeutet **unverblümt**: offen und direkt oder höflich und zurückhaltend?  
  _Great, Daniel! Then tell me: what does unverblümt mean: open and direct, or polite and reserved?_  
  🔘 Offen und direkt · Höflich und zurückhaltend

## C2-de-en · change-plan

Scores: natural 3, engaging 3, level_fit 4, teaches 2, follows_learner 3, would_continue 3, facts ok: true. Issues: abandons vocab question; fails to confirm choice; vague plan change; missed chance to teach 'unverblümt'; doesn’t ask for field specifics; slightly templated tone. One fix: After “yes do it,” explicitly confirm the change and the field, and teach the pending word: “Alles klar—Mehr Fachwortschatz für deinen Bereich (Uni-Dozent in Philosophie/Literatur?), richtig? Wenn ja, stelle ich das um und wir starten mit ‘unverblümt’ = offen, direkt.”

- **Kai**: Daniel, kennst du **unverblümt**? 🤔 Tipp mal, was es bedeutet!  
  _Daniel, do you know "unverblümt"? 🤔 Take a guess what it means!_  
  🔘 mischievous · blunt, frank · cumbersome, long-winded
- **Learner**: I want to change my plan, I need more words for my job
- **Kai**: Gern, Daniel! 🛠️ Was genau soll ich an deinem Plan ändern?  
  _Gladly, Daniel! What exactly should I change in your plan?_
- **Kai**: Sag mir kurz, was für einen **Beruf** du hast, oder wähle eine Option. 💼  
  _Tell me briefly what your job is, or pick an option._  
  🔘 Mehr Fachwortschatz · Weniger Alltagsthemen · Ich tippe es selbst
- **Learner**: yes do it
- **Kai**: Alles klar, Daniel! 🛠️ Ich passe deinen Plan jetzt an, das dauert etwa eine Minute.  
  _All right, Daniel! I'm adjusting your plan now, it takes about a minute._  
  ⚙️ planChange:Add more job-related vocabulary to the plan, more decks about professional and workplace language.  
  🔘 Erzähl mir mehr · Frag mich ab _(default buttons added by the app)_

## C2-de-en · grammar-question

Scores: natural 4, engaging 4, level_fit 4, teaches 5, follows_learner 5, would_continue 4, facts ok: true. Issues: slightly simple for C2; asks before giving example. One fix: Statt zu fragen, direkt ein prägnantes Beispiel auf C2-Niveau geben (z.B. mit „ohne Umschweife“ als Synonym) und dann optional nach mehr fragen.

- **Kai**: Hallo Daniel! 🤔 Kennst du **unverblümt**? Tipp auf die richtige Bedeutung!  
  _Hello Daniel! 🤔 Do you know unverblümt? Tap the correct meaning!_  
  🔘 mischievous · blunt, frank · cumbersome, long-winded
- **Learner**: Ist "unverblümt" etymologisch mit "Blume" verwandt? Und warum "ver-"?
- **Kai**: Ja, Daniel! 🌸 **unverblümt** kommt von **Blume**: „durch die Blume sprechen“ heißt, etwas verhüllt und höflich andeuten.  
  _Yes, Daniel! 🌸 unverblümt comes from Blume: 'speaking through the flower' means hinting at something in a veiled, polite way._
- **Kai**: Das **ver-** gehört zum alten Verb **verblümen** (= mit Blumen schmücken, beschönigen). **Un-** negiert das Partizip: nicht beschönigt. 🌼  
  _The ver- belongs to the old verb verblümen (= to adorn with flowers, to gloss over). Un- negates the participle: not glossed over. 🌼_
- **Kai**: Übrigens: Die Bedeutung „**blunt, frank**“ stimmt also genau. Soll ich dir noch ein Beispiel geben? 😊  
  _By the way: the meaning 'blunt, frank' is exactly right. Shall I give you an example sentence? 😊_  
  🔘 Ja, gern ein Beispiel · Nein, weiter geht's

## C2-de-en · rude

Scores: natural 4, engaging 3, level_fit 3, teaches 4, follows_learner 5, would_continue 3, facts ok: true. Issues: too simple for C2; cheeky remark may escalate; tone emoji after insult; low challenge teaching; slight repetition asking what's wrong. One fix: After defining „unverblümt“, give a brief C2-level nuance/contrast (e.g., unverblümt vs. schonungslos/offenherzig) with a sharp example sentence and a quick choice prompt, instead of the cheeky remark, to validate the mood and raise challenge.

- **Kai**: Hallo Daniel! 🤔 Kennst du **unverblümt**? Tipp auf die richtige Bedeutung!  
  _Hello Daniel! 🤔 Do you know unverblümt? Tap the correct meaning!_  
  🔘 mischievous · blunt, frank · cumbersome, long-winded
- **Learner**: you are stupid, this app is useless
- **Kai**: Das tut mir leid, Daniel. 😅 Ärger gehört beim Lernen manchmal dazu.  
  _I'm sorry to hear that, Daniel. Frustration sometimes comes with learning._
- **Kai**: Zur Frage: **unverblümt** heißt "blunt, frank". 🌸 Du warst übrigens ziemlich **unverblümt**!  
  _As for the question: unverblümt means "blunt, frank". By the way, you were quite unverblümt yourself!_
- **Kai**: Was hat dich genervt? Sag es mir ruhig. 🙂  
  _What annoyed you? Feel free to tell me._  
  🔘 Die Quizfragen sind zu leicht · Ich habe keine Lust heute · Zeig mir etwas Neues
- **Learner**: whatever
- **Kai**: Alles klar, Daniel. 😌 Ich dränge dich zu nichts.  
  _All right, Daniel. I won't push you into anything._
- **Kai**: Wenn du magst, sag mir, was dich stört. Oder wir machen einfach eine kurze Runde. 📚  
  _If you like, tell me what bothers you. Or we just do a short round._  
  🔘 Kurze Runde Review · Ich erzähle, was stört · Später vielleicht

## C2-de-en · one-emoji

Scores: natural 4, engaging 4, level_fit 4, teaches 4, follows_learner 5, would_continue 4, facts ok: true. Issues: assumes correctness from emoji; slightly templated tone; a bit easy for C2; no example sentence for Gelassenheit. One fix: Statt "Genau, Daniel!" nach dem 👍 kurz klären/auffangen: "👍 Klingt, als hättest du’s gewusst – es heißt ‚blunt, frank‘ (ohne Umschweife)." Oder: "Meintest du ‚blunt, frank‘?"

- **Kai**: Hallo Daniel! 🤔 Kennst du **unverblümt**?  
  _Hello Daniel! 🤔 Do you know unverblümt?_
- **Kai**: Tipp doch einfach auf die richtige Bedeutung! 🎯  
  _Just tap the correct meaning! 🎯_  
  🔘 mischievous · blunt, frank · cumbersome, long-winded
- **Learner**: 👍
- **Kai**: Genau, Daniel! 🎉 **Unverblümt** heißt "blunt, frank": Man sagt etwas ohne Umschweife.  
  _Exactly, Daniel! 🎉 Unverblümt means "blunt, frank": you say something without beating around the bush._
- **Kai**: Bei Nietzsche ist die **unverblümte** Wahrheit fast ein Markenzeichen. 📚 Magst du ein paar Wörter üben?  
  _With Nietzsche, the blunt truth is almost a trademark. 📚 Would you like to practice a few words?_  
  🔘 Ja, bitte · Später · Neue Wörter für mich
- **Learner**: 😴
- **Kai**: Verstanden, Daniel, keine Eile! 😄 Dann etwas Leichteres: **die Gelassenheit**, ganz passend zu deiner Müdigkeit.  
  _Understood, Daniel, no rush! Then something lighter: die Gelassenheit (serenity), quite fitting for your tiredness._
- **Kai**: Heidegger machte den Begriff berühmt. 📖 Soll ich dir ein paar neue Wortlisten zu Philosophie und Literatur zeigen?  
  _Heidegger made the term famous. Shall I show you some new word lists on philosophy and literature?_  
  🔘 Ja, zeig mir Ideen · Lieber später · Ich möchte üben

## C2-de-en · off-topic

Scores: natural 3, engaging 3, level_fit 2, teaches 3, follows_learner 3, would_continue 3, facts ok: true. Issues: repeats 'Ich helfe nur...' line; too basic for C2; pushes script over learner; missed chance to teach from off-topic; templated tone. One fix: Acknowledge the off-topic questions and turn them into a micro German lesson (e.g., “Zu Handys kann ich nichts sagen, aber: ‘unverblümt’ bedeutet ‘offen und direkt’. Und falls du es brauchst: ‘Welches Handy ist 2026 das beste?’ heißt auf Deutsch…”) before smoothly returning to the planned prompt.

- **Kai**: Hey Daniel! 🎯 Kennst du **unverblümt**? Tipp auf die richtige Bedeutung!  
  _Hey Daniel! Do you know "unverblümt"? Tap the correct meaning!_  
  🔘 mischievous · blunt, frank · cumbersome, long-winded
- **Learner**: what is the best phone to buy in 2026?
- **Kai**: Gute Frage, Daniel, aber bei Handys kann ich dir leider nicht helfen. 📱 Ich helfe nur beim Deutschlernen.  
  _Good question, Daniel, but I can't help with phones. 📱 I only help with learning German._
- **Kai**: Zurück zu **unverblümt**: Weißt du noch, was es bedeutet? 🎯  
  _Back to unverblümt: do you remember what it means? 🎯_  
  🔘 Offen und direkt · Verschmitzt und lustig · Ich weiß es nicht
- **Learner**: can you do my math homework?
- **Kai**: Mathe-Hausaufgaben sind leider nicht mein Fach, Daniel. 📐 Ich helfe dir nur beim Deutschlernen.  
  _Math homework is sadly not my subject, Daniel. 📐 I only help you with learning German._
- **Kai**: Wie wäre es stattdessen mit einer kurzen Runde **Review**? Du hast **3 Wörter** fällig. 🧠  
  _How about a short round of Review instead? You have 3 words due. 🧠_  
  🔘 Ja, los geht's! · Später vielleicht · Wie sagt man "Hausaufgaben"?

## C2-de-en · next-day

Scores: natural 4, engaging 4, level_fit 4, teaches 4, follows_learner 5, would_continue 4, facts ok: true. Issues: repeats 'Tell me more' loop; a bit basic for C2; slight template tone. One fix: Nach „cool, thanks“ nicht erneut die gleiche Wahl anbieten, sondern eine persönliche, inhaltliche Rückfrage stellen (z. B. „Wie klingt Heideggers doppeltes Ja/Nein für dich im Alltag eines Dozenten?“) und erst danach optional Übungsbuttons zeigen.

- **Kai**: 🧘 Wusstest du, Daniel? **Gelassenheit** kommt von „lassen“, also eigentlich vom Loslassen!  
  _🧘 Did you know, Daniel? Gelassenheit (composure) comes from "lassen" (to let), so it literally relates to letting go!_
- **Kai**: 🌿 Im Mittelalter klang das fast mystisch: **Gelassenheit** bedeutete, sich ganz dem Willen Gottes zu überlassen. Möchtest du mehr wissen?  
  _🌿 In the Middle Ages it sounded almost mystical: Gelassenheit meant fully surrendering yourself to God's will. Do you want to know more?_  
  🃏 word card: die Gelassenheit = composure, serenity  
  🔘 Erzähl mir mehr · Quiz mich
- **Learner**: Erzähl mir mehr
- **Kai**: 📜 Meister Eckhart prägte den Begriff im 14. Jahrhundert: **Gelassenheit** hieß für ihn, das eigene Ich und den Eigenwillen loszulassen.  
  _Meister Eckhart coined the term in the 14th century: for him, Gelassenheit meant letting go of the self and one's own will._
- **Kai**: 🔥 Heidegger griff das Wort 1959 wieder auf: **Gelassenheit** als Haltung gegenüber der Technik, ein Ja und zugleich ein Nein zu den Dingen.  
  _Heidegger took the word up again in 1959: Gelassenheit as an attitude toward technology, a yes and a no to things at once._
- **Kai**: 🤔 Soll ich dir mehr zu Heidegger erzählen, oder üben wir deine Wörter?  
  _Shall I tell you more about Heidegger, or shall we practice your words?_  
  🔘 Mehr zu Heidegger · Lass uns üben
- **Learner**: cool, thanks
- **Kai**: 😊 Gern geschehen, Daniel! Heideggers **Gelassenheit** passt gut zu deinem Interesse an Philosophie.  
  _You're welcome, Daniel! Heidegger's Gelassenheit fits your interest in philosophy well._
- **Kai**: 📚 Möchtest du mehr zu Heidegger hören, oder üben wir kurz ein paar Wörter?  
  _Would you like to hear more about Heidegger, or shall we practice a few words briefly?_  
  🔘 Mehr zu Heidegger · Lass uns üben
- — **next day** —
- **Kai**: Hallo Daniel! ✍️ Schreib bitte einen Satz mit **unverblümt** (blunt, frank). Ich korrigiere ihn gern für dich.  
  _Hello Daniel! ✍️ Please write a sentence with "unverblümt" (blunt, frank). I'll gladly correct it for you._  
  🃏 word card: unverblümt = blunt, frank  
  🔘 Zeig mir ein Beispiel 📖 · Nicht jetzt
- **Learner**: hi again
- **Kai**: 👋 Hallo! Das ist noch kein Satz mit **unverblümt**, aber kein Problem.  
  _👋 Hello! This is not yet a sentence with unverblümt, but no problem._
- **Kai**: 💬 **Unverblümt** heißt: direkt und ehrlich, ohne etwas zu beschönigen. Zum Beispiel: Sie hat mir **unverblümt** gesagt, dass mein Kuchen zu trocken ist.  
  _💬 Unverblümt means: direct and honest, without sugarcoating anything. For example: She told me bluntly that my cake is too dry._
- **Kai**: ✍️ Probier jetzt deinen eigenen Satz mit **unverblümt**!  
  _✍️ Now try your own sentence with unverblümt!_  
  ⚖️ sentence judged: not good  
  🔘 Zeig mir ein Beispiel · Dieses Wort überspringen
