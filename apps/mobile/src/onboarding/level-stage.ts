// The plant next to a CEFR level (Figma O7 "About level A2" pill shows stage 2, a young plant): a higher level is a
// bigger plant. Anything unknown is a seed.
const STAGES: Record<string, number> = { A0: 0, A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 5 };
export const levelStage = (cefr: string): number => STAGES[cefr] ?? 0;
