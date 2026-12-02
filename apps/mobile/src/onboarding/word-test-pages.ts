import type { TestPage } from '@/api/client';
import type { TextKey } from '@/i18n';

// The word test pages (docs/vocab-engine.md). A and B always show; the server says when C and D come.
export const PAGES: TestPage[] = ['A', 'B', 'C', 'D'];
export const PAGE_TITLE: Record<TestPage, TextKey> = { A: 'onboarding.wordTest.pageA', B: 'onboarding.wordTest.pageB', C: 'onboarding.wordTest.pageC', D: 'onboarding.wordTest.pageD' };
export const isPage = (p: string | undefined): p is TestPage => PAGES.includes(p as TestPage);
