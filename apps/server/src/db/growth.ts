import { sql } from 'drizzle-orm';

import { cards, reviewEvents } from './schema.js';

// SRS and plant growth (item 107, docs/product.md 7.5): the one rule for "is this word a plant", in SQL. The same
// rule in code is `isPlanted` in src/review/srs.ts.
// A word is a plant once it has a planted day. A card with a stage and no planted day was moved by a server from
// before this change (while the new one was starting), and is a plant too.
// Every query that means "new" or "started" uses these, never the stage alone: a planted seed has stage 0.
export const plantedSql = sql`(${cards.plantedAt} is not null or ${cards.stage} > 0)`;
export const unseenSql = sql`(${cards.plantedAt} is null and ${cards.stage} = 0)`;
// A history row of a swipe or an answer on a word that was unseen before it. Rows from before item 107 have no
// `plantedAt`: for them the word was unseen when its stage was 0.
export const wasUnseenSql = sql`((${reviewEvents.before} ->> 'stage')::int = 0 and ${reviewEvents.before} ->> 'plantedAt' is null)`;
