'use client';

import { Button } from '@/components/ui/Button';
import { useCollapsed } from '@/components/ui/useCollapsed';
import { CompendiumMarkdown } from '@/components/compendium/CompendiumMarkdown';
import { useCompendiumBridge } from '@/components/compendium/CompendiumBridge';
import { hasSceneNotes, type SceneGm } from '@/lib/adventures/sceneGm';

/**
 * Game master only (MapTable renders it for the game master of a campaign with a Book): the notes
 * and pins the adventure package keeps for this scene, with "Open in Book" for each linked section.
 * Pins have no layer on the board yet; here they are a list with their cell.
 */
export function SceneNotesPanel({ gm, onOpenInBook }: { gm: SceneGm; onOpenInBook: (sectionKey: string) => void }) {
  const { open, setOpen } = useCollapsed('scene-notes', false);
  const bridge = useCompendiumBridge();
  if (!hasSceneNotes(gm)) return null;

  const onLink = (l: { kind: string | null; slug: string | null }) => {
    if (!l.kind || !l.slug) return;
    if (l.kind === 'section') onOpenInBook(l.slug);
    else if (l.kind !== 'scene' && l.kind !== 'encounter') bridge?.open(l.kind, l.slug);
  };
  const notes: [string, string | null][] = [
    ['Intro', gm.intro_md],
    ['Purpose', gm.purpose_md],
    ['Outcomes', gm.outcomes_md],
  ];

  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="panel-bar" data-testid="scene-notes">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3 text-aux font-semibold hover:bg-slate-hover">
        <span>Scene notes</span>
        <span className="text-aux font-semibold text-ember">Game master only</span>
      </summary>
      <div className="space-y-3 p-3">
        {notes.map(([label, md]) =>
          md ? (
            <div key={label}>
              <h3 className="mb-1 text-aux font-semibold text-bone">{label}</h3>
              <CompendiumMarkdown source={md} onLink={onLink} bookLinks />
            </div>
          ) : null,
        )}
        {gm.book_section && (
          <Button variant="secondary" size="sm" onClick={() => onOpenInBook(gm.book_section as string)} data-testid="scene-open-book">
            Open in Book
          </Button>
        )}
        {gm.pins.length > 0 && (
          <div>
            <h3 className="mb-1 text-aux font-semibold text-bone">Pins</h3>
            <ul className="space-y-2">
              {gm.pins.map((p) => (
                <li key={p.key} className="space-y-1 rounded-md border border-line bg-slate p-2" data-testid="scene-pin">
                  <p className="text-aux font-semibold text-bone">
                    {p.name} <span className="font-normal text-mist">(column {p.cell[0] + 1}, row {p.cell[1] + 1})</span>
                  </p>
                  {p.note_md && <CompendiumMarkdown source={p.note_md} onLink={onLink} bookLinks />}
                  {p.book_section && (
                    <Button variant="secondary" size="sm" onClick={() => onOpenInBook(p.book_section as string)}>
                      Open in Book
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </details>
  );
}
