import { t } from '@/i18n';

// Figma K1 ("YESTERDAY", "TODAY"): the first message of each day gets the day's name above it. Older days get their
// date in the app language. A line with no date (one just sent from the phone) is today.
type Dated = { id: string; createdAt?: string };

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export function dayLabels(lines: Dated[], now: Date, language: string): Record<string, string> {
  const today = dayKey(now);
  const yesterday = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const labels: Record<string, string> = {};
  let last: string | null = null;
  for (const line of lines) {
    const date = line.createdAt ? new Date(line.createdAt) : now;
    const key = Number.isNaN(date.getTime()) ? today : dayKey(date);
    if (key === last) continue;
    last = key;
    labels[line.id] = key === today ? t('kai.day.today') : key === yesterday ? t('kai.day.yesterday') : dateName(date, language);
  }
  return labels;
}

function dateName(date: Date, language: string) {
  try {
    return date.toLocaleDateString(language, { month: 'long', day: 'numeric' });
  } catch {
    return date.toLocaleDateString('en', { month: 'long', day: 'numeric' });
  }
}
