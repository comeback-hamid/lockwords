import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';

import type { CardsStore, WidgetStore } from '../app.js';
import type { AuthUser } from '../auth.js';
import { reviewDay } from '../review/day.js';
import { countPassed, emptyState, makePlan } from '../widget/plan.js';
import { UnauthorizedSchema } from './me.js';
import { imageUrl, publicOrigin } from './pictures.js';

const json = <T extends z.ZodType>(schema: T, description: string) => ({ description, content: { 'application/json': { schema } } });

const WidgetSlotSchema = z
  .object({ at: z.string(), cardId: z.string(), word: z.string(), translation: z.string(), look: z.number().int(), example: z.string().optional(), imageUrl: z.string().optional(), stage: z.number().int().optional(), kind: z.enum(['hard', 'review', 'new']).optional() }) // look: 1 to 5, the look this slot is for that word; in a night slot (not a look) the looks the word has so far, 0 to 5. example and imageUrl are for the home screen widgets; imageUrl is left out when the card has no picture. stage: the word's plant stage (0 = seed … 5 = full bloom), drawn next to the word (V3). kind: why the word is here: hard, one to review, or a new word of a coming deck
  .openapi('WidgetSlot');
const WidgetPlanSchema = z
  .object({ slots: z.array(WidgetSlotSchema), endsAt: z.string().nullable() }) // endsAt: the end of the last slot; null with no slots
  .openapi('WidgetPlan');

const getPlan = createRoute({
  method: 'get',
  path: '/widget/plan',
  security: [{ bearer: [] }],
  responses: { 200: json(WidgetPlanSchema, 'The words for the widget (the hard ones; with none, words to review and coming words), one per 30-minute slot, for the next 48 hours'), 401: json(UnauthorizedSchema, 'No valid login token') },
});

type Deps = { cards?: CardsStore; widget?: WidgetStore; reviewNow?: () => Date };

// The widget shows the hard words. With none it is never empty (Hamid, 2026-12-23): the words to review, then the words of
// the coming decks. The plan is kept so the next call can count the slots that passed.
export function widgetRoutes(deps: Deps) {
  const app = new OpenAPIHono<{ Variables: { user: AuthUser } }>();
  return app.openapi(getPlan, async (c) => {
    if (!deps.cards?.widgetWords || !deps.widget) throw new Error('widget stores are not set');
    const now = deps.reviewNow ? deps.reviewNow() : new Date();
    const userId = c.get('user').id;
    const zone = c.req.header('X-Time-Zone');
    const [hard, kept] = await Promise.all([deps.cards.widgetWords(userId), deps.widget.get(userId)]);
    // The plan sorts by age; the other words come in the order they should show, so their place stands in for it.
    const words = hard.length
      ? hard.map((w) => ({ ...w, kind: 'hard' as const }))
      : ((await deps.cards.widgetFill?.(userId, reviewDay(now, zone).end)) ?? []).map((w, i) => ({ ...w, createdAt: new Date(i) }));
    const counted = countPassed(kept ?? emptyState(now), now);
    // Only words that are still in the list keep their looks.
    const looks = Object.fromEntries(words.filter((h) => counted.looks[h.id] !== undefined).map((h) => [h.id, counted.looks[h.id]!]));
    const plan = makePlan(words.map((h) => ({ cardId: h.id, word: h.word, translation: h.translation, createdAt: h.createdAt, looks: looks[h.id] ?? 0 })), now, zone);
    await deps.widget.save(userId, { slots: plan.slots.map(({ at, end, cardId, newLap, night }) => ({ at, end, cardId, ...(newLap ? { newLap } : {}), ...(night ? { night } : {}) })), looks, countedUntil: now });
    const byId = new Map(words.map((h) => [h.id, h]));
    const origin = publicOrigin(c);
    const slots = plan.slots.map((s) => {
      const card = byId.get(s.cardId)!;
      return { at: s.at.toISOString(), cardId: s.cardId, word: s.word, translation: s.translation, look: s.look, kind: card.kind, example: card.example, ...(card.imageUrl ? { imageUrl: imageUrl(origin, card.imageUrl)! } : {}), ...(card.stage !== undefined ? { stage: card.stage } : {}) };
    });
    return c.json({ slots, endsAt: plan.endsAt?.toISOString() ?? null }, 200);
  });
}
