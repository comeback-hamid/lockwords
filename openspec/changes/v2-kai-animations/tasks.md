## 1. Numbers
- [x] 1.1 `npm run kai:spec` copies the guide's JSON into the app; a test compares the two

## 2. Engine
- [x] 2.1 Tests for the moves (wave, hops, glide, blink, eye swap, voice, look, tap, rest, 60 and 120 frames)
- [x] 2.2 `engine.ts`: the guide's reference renderer as worklets

## 3. Figure
- [x] 3.1 `kai-figure.tsx`: one puppet from parts and pins, face shapes, the frame loop, rest, still pictures
- [x] 3.2 `kai-prop.tsx`: the eight props and their loops
- [x] 3.3 `moods.ts`: app state to guide state, hold times, the rest rule

## 4. New in the app
- [x] 4.1 Tap on Kai (test first)
- [x] 4.2 Pop-in on five screens (test first)

## 5. Check
- [x] 5.1 All Jest tests, typecheck, lint
- [x] 5.2 A look on the simulator: twelve states side by side, the welcome wave

Not done: the real voice level for the mouth, no audio level is read in the app yet (Kai fakes the voice, as the guide allows).
Not done: "look at" while a card is dragged, the figure takes the value (`look`) but no screen sends it yet.
Not done: the garden growth step and the small head's blink, they are their own parts (plant pictures, the Kai button).
Not done: Android, the web, Maestro, by the V2 rule (iOS only until Hamid approves the whole V2).
