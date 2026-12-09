## Why
Hamid (2026-12-09): "Update the app with the new animations. And if you can add some of this animation somewhere in app, do that as well."

The animation guide for the new Kai is merged (`docs/design/CHARACTER-KAI-V2.html`, #307). The app still showed Kai as ten separate pictures with five simple moves (breathe, wave, hop, think, sleep). A change of mood was a cut from one picture to the next.

## What Changes
- **Kai is one puppet now.** The app draws Kai from the guide's parts and pins and plays the guide's 19 states with the guide's numbers: the ten moods, five reactions (tap, yes, gentle no, cheer, look at) and four moments (enter, leave, wake, goodnight). Breathing, blinking, the leaf sway and the leaves' follow-through run under every state. A change of mood glides; the eyes swap behind a blink; props (stars, question mark, sound arcs, bubble, card, drop, heart, z) pop in and out.
- **One place for the numbers.** `npm run kai:spec` copies the guide's JSON into `apps/mobile/src/kai/v3/kai-spec.json`. A test fails when the two differ.
- **No screen changes its code.** Every app state (`greeting`, `making`, `streak`…) plays the guide state named in the guide's table "appStates".
- **New in the app:**
  - A tap on Kai, on any screen: a quick squash and spring, with one light tap of the phone. (A Kai that is a button keeps its own job.)
  - Kai pops in when he arrives with his screen: the round card, Kai's message and "all done" on Review, the estimate page, the commitment page.
- **Fixed on the way:** the thin dark shapes along Kai's leaf lines and smile (the old pictures had lines with no `fill`, which were filled black).

Out of scope (later): the real voice level for the mouth (Kai fakes it, as the guide allows), "look at" while a card is dragged, the garden growth step, the small head's blink on the Kai button. The widget and splash pictures stay as they are.

Analytics events: none. Other languages: no new text. Easy mode: nothing.

## Capabilities
### Modified Capabilities
- `kai/mobile`: how live Kai is drawn and moved.

## Impact
`apps/mobile/src/kai/` only, plus one prop (`appear`) on five screens. No server change, no new package, no new native code.
