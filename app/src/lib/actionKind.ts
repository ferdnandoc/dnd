// Which kind of action a spell takes, read from its casting time text. Pure: no React, no Supabase.

export type ActionKind = 'action' | 'bonus' | 'reaction' | 'other';

export const ACTION_FILTERS: { key: ActionKind | 'all'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'action', label: 'Action' },
  { key: 'bonus', label: 'Bonus action' },
  { key: 'reaction', label: 'Reaction' },
  { key: 'other', label: 'Longer or special' },
];

/** "1 action", "Bonus Action", "1 reaction, which you take when ..." and the like. Unknown text is 'other'. */
export function actionKindOf(castingTime: string | null | undefined): ActionKind {
  const t = (castingTime ?? '').trim().toLowerCase();
  if (t === '') return 'other';
  if (/\bbonus action\b/.test(t)) return 'bonus';
  if (/\breaction\b/.test(t)) return 'reaction';
  if (/^(1 )?action\b/.test(t)) return 'action';
  return 'other';
}

export function matchesActionFilter(filter: ActionKind | 'all', castingTime: string | null | undefined): boolean {
  return filter === 'all' || actionKindOf(castingTime) === filter;
}
