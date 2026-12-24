'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { inputClasses } from '@/components/ui/styles';
import { describeFailureNow } from '@/lib/formMessages';
import { SAFETY_TEXT_MAX, safetyItems } from '@/lib/safety';
import { useSafety } from './SafetyProvider';

const LINES_HINT = 'Never appears in the game, not even mentioned.';
const VEILS_HINT = 'Can happen in the story, but off screen: the scene cuts away.';

/** What the table agreed to leave out. Everyone reads it; the game master writes it. */
export function SafetyAgreement() {
  const safety = useSafety();
  const [draft, setDraft] = useState<{ lines: string; veils: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!safety) return null;
  const { isDm, lines, veils, save } = safety;

  const handleSave = async () => {
    if (!draft) return;
    setPending(true);
    setError(null);
    const failure = await save(safetyItems(draft.lines).join('\n'), safetyItems(draft.veils).join('\n'));
    setPending(false);
    if (failure) setError(describeFailureNow(failure, 'save the lines and veils'));
    else setDraft(null);
  };

  return (
    <div className="space-y-8">
      <p className="max-w-measure text-body text-mist">
        {isDm
          ? 'Talk with your players before the first session and write here what to leave out. They can all read it.'
          : 'What your table agreed to leave out. To add something, talk to your game master in private.'}
      </p>
      {draft ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSave();
          }}
          className="space-y-4"
        >
          <Field label="Lines" hint={`${LINES_HINT} One per line.`}>
            {(p) => (
              <textarea {...p} rows={6} maxLength={SAFETY_TEXT_MAX} value={draft.lines} onChange={(e) => setDraft({ ...draft, lines: e.target.value })} className={inputClasses} />
            )}
          </Field>
          <Field label="Veils" hint={`${VEILS_HINT} One per line.`}>
            {(p) => (
              <textarea {...p} rows={6} maxLength={SAFETY_TEXT_MAX} value={draft.veils} onChange={(e) => setDraft({ ...draft, veils: e.target.value })} className={inputClasses} />
            )}
          </Field>
          {error && <Notice tone="error">{error}</Notice>}
          <div className="flex gap-3">
            <Button type="submit" loading={pending}>
              {pending ? 'Saving...' : 'Save'}
            </Button>
            <Button variant="secondary" disabled={pending} onClick={() => setDraft(null)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <>
          <ItemList title="Lines" hint={LINES_HINT} items={safetyItems(lines)} />
          <ItemList title="Veils" hint={VEILS_HINT} items={safetyItems(veils)} />
          {isDm && (
            <Button
              onClick={() => {
                setError(null);
                setDraft({ lines, veils });
              }}
            >
              Edit lines and veils
            </Button>
          )}
        </>
      )}
      <section>
        <h2 className="section-rule mb-2 text-section">Pause button</h2>
        <p className="max-w-measure text-body text-mist">
          Anyone can use &quot;Pause game&quot;, on the map and on every page of the campaign. All screens show that the game is paused, and nobody at the table sees who
          asked. The game master changes the scene and resumes.
        </p>
      </section>
    </div>
  );
}

function ItemList({ title, hint, items }: { title: string; hint: string; items: string[] }) {
  return (
    <section>
      <h2 className="section-rule mb-1 text-section">{title}</h2>
      <p className="mb-2 text-aux text-mist">{hint}</p>
      <ul aria-label={title} className="panel divide-y divide-line">
        {items.length > 0 ? (
          items.map((item) => (
            <li key={item} className="break-words px-4 py-3 text-body">
              {item}
            </li>
          ))
        ) : (
          <li className="px-4 py-3 text-aux text-mist">Nothing written yet.</li>
        )}
      </ul>
    </section>
  );
}
