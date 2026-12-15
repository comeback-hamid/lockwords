import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';

import type { AuthUser } from '../auth.js';
import { UnauthorizedSchema } from '../routes/me.js';
import { CHATS, REASONS, type ReportStore } from './store.js';

// Report a message of Kai (openspec: android-report-message). Only the Android app can report; the route does not care.
export const MAX_REPORTS_PER_DAY = 50; // nobody fills the table
const DAY_MS = 86_400_000;
const json = <T extends z.ZodType>(schema: T, description: string) => ({ description, content: { 'application/json': { schema } } });
const error = <T extends string>(code: T, name: string) => z.object({ error: z.literal(code) }).openapi(name);
const line = z.string().max(4000).refine((s) => s.trim() !== '', 'empty');

const ReportSchema = z.object({ chat: z.enum(CHATS), text: line, translation: line.optional(), reason: z.enum(REASONS) }).openapi('KaiReport');

const postReport = createRoute({
  method: 'post',
  path: '/kai/report',
  security: [{ bearer: [] }],
  request: { body: { required: true, content: { 'application/json': { schema: ReportSchema } } } },
  responses: {
    204: { description: 'The report is saved' },
    400: json(error('bad_request', 'KaiReportBadRequest'), 'An unknown chat or reason, or an empty or too long text'),
    401: json(UnauthorizedSchema, 'No valid login token'),
    429: json(error('too_many_reports', 'KaiTooManyReports'), 'More than 50 reports in 24 hours'),
  },
});

// The flag on top of the Android Kai chats (Hamid, 2026-12-15: to be able to hide it from the server). Only "off" hides
// it. It is the flag's look only: press and hold on a message always reports, as Google asks of the live app too.
export const showReportFlag = (setting: string | undefined) => setting?.trim().toLowerCase() !== 'off';

const getFlag = createRoute({
  method: 'get',
  path: '/kai/report-flag',
  security: [{ bearer: [] }],
  responses: {
    200: json(z.object({ show: z.boolean() }).openapi('KaiReportFlag'), 'Does the Android app show the report flag on top of a Kai chat?'),
    401: json(UnauthorizedSchema, 'No valid login token'),
  },
});

export function reportRoutes(deps: { reports?: ReportStore; reviewNow?: () => Date; showReportFlag?: boolean }) {
  const app = new OpenAPIHono<{ Variables: { user: AuthUser } }>({
    defaultHook: (result, c) => (result.success ? undefined : c.json({ error: 'bad_request' as const }, 400)),
  });
  app.openapi(getFlag, (c) => c.json({ show: deps.showReportFlag ?? true }, 200));
  return app.openapi(postReport, async (c) => {
    if (!deps.reports) throw new Error('reports is not set');
    const userId = c.get('user').id;
    const now = deps.reviewNow ? deps.reviewNow() : new Date();
    if ((await deps.reports.countSince(userId, new Date(now.getTime() - DAY_MS))) >= MAX_REPORTS_PER_DAY) return c.json({ error: 'too_many_reports' as const }, 429);
    await deps.reports.save(userId, c.req.valid('json'), now);
    return c.body(null, 204);
  });
}
