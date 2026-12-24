/**
 * The game master data the installer keeps for a scene (`adventure_objects.gm_data`): the notes,
 * the pins and the Book section of the scene. Parsed defensively, because it is jsonb.
 */
export type ScenePin = { key: string; name: string; cell: [number, number]; note_md: string | null; book_section: string | null };

export type SceneGm = {
  intro_md: string | null;
  purpose_md: string | null;
  outcomes_md: string | null;
  book_section: string | null;
  pins: ScenePin[];
};

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);

export function parseSceneGm(raw: unknown): SceneGm {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const notes = o.notes && typeof o.notes === 'object' && !Array.isArray(o.notes) ? (o.notes as Record<string, unknown>) : {};
  const pins: ScenePin[] = [];
  if (Array.isArray(o.pins)) {
    for (const p of o.pins) {
      if (!p || typeof p !== 'object') continue;
      const r = p as Record<string, unknown>;
      const cell = Array.isArray(r.cell) && r.cell.length === 2 && r.cell.every((n) => Number.isInteger(n)) ? (r.cell as [number, number]) : null;
      if (typeof r.key !== 'string' || typeof r.name !== 'string' || !cell) continue;
      pins.push({ key: r.key, name: r.name, cell, note_md: str(r.note_md), book_section: str(r.book_section) });
    }
  }
  return {
    intro_md: str(notes.intro_md),
    purpose_md: str(notes.purpose_md),
    outcomes_md: str(notes.outcomes_md),
    book_section: str(o.book_section),
    pins,
  };
}

/** Token id -> the note the package keeps for that token (tokens without a note are left out). */
export function parseTokenNotes(rows: ReadonlyArray<{ target_id: string; gm_data: unknown }>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of rows) {
    const note = r.gm_data && typeof r.gm_data === 'object' ? str((r.gm_data as Record<string, unknown>).gm_note) : null;
    if (note) out[r.target_id] = note;
  }
  return out;
}

/** True when the scene has anything to show in the "Scene notes" panel. */
export function hasSceneNotes(gm: SceneGm): boolean {
  return !!(gm.intro_md || gm.purpose_md || gm.outcomes_md || gm.book_section || gm.pins.length > 0);
}
