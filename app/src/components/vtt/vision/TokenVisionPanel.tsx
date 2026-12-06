'use client';

import { FOV_PRESETS } from '@/lib/fieldOfView';
import { LIGHT_CONES, NIGHT_TINT_PRESETS, SHARPNESS_PRESETS, isValidNightTint } from '@/lib/visionLook';
import { useId, useState, type Dispatch, type SetStateAction } from 'react';
import type { createClient } from '@/lib/supabase/client';
import type { TokenRow } from '@/lib/types';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { checkBoxClasses, checkRowClasses, inputClasses, selectClasses } from '@/components/ui/styles';
import { TOKEN_LIGHT_PRESETS, presetOfToken } from './lightPresets';
import { IntInput } from '@/components/character/edit/IntInput';
import {
  NO_SENSES,
  SENSE_KEYS,
  SENSE_LABEL,
  formatSenses,
  isValidSenseValue,
  parseSenses,
  sensesToJson,
  type SenseKey,
  type Senses,
} from '@/lib/senses';

const SAVE_ERROR = 'Could not save. Try again.';
const RANGE_ERROR = 'Senses must be between 0 and 1000 ft.';
const INPUT_MAX = 99999;

type Source = 'sheet' | 'compendium' | 'custom';

function sourceOf(token: TokenRow): Source {
  if (token.character_id) return 'sheet';
  if (token.monster_slug) return 'compendium';
  return 'custom';
}

const SOURCE_LABEL: Record<Source, string> = {
  sheet: 'From sheet',
  compendium: 'From compendium',
  custom: 'Custom senses',
};

/**
 * Vision of the selected token: the linked sheet and the senses the board will use (copied by the
 * database from the sheet or the compendium). The game master edits; the owner only reads; anyone
 * else gets nothing, so a monster's senses never show in a player's interface.
 */
export function TokenVisionPanel({
  supabase,
  token,
  isDm,
  userId,
  characterOptions,
  setTokens,
}: {
  supabase: ReturnType<typeof createClient>;
  token: TokenRow;
  isDm: boolean;
  userId: string;
  characterOptions: { id: string; name: string; owner_user_id: string }[];
  setTokens: Dispatch<SetStateAction<TokenRow[]>>;
}) {
  const headingId = useId();
  const isOwner = token.owner_user_id === userId;
  if (!isDm && !isOwner) return null;

  const senses = parseSenses(token.senses);
  const source = sourceOf(token);
  const text = formatSenses(senses);

  return (
    <section aria-labelledby={headingId} className="panel space-y-3 p-4">
      <h3 id={headingId} className="text-section">
        Vision
      </h3>
      {isDm && (
        <CharacterLink
          key={`link-${token.id}`}
          supabase={supabase}
          token={token}
          characterOptions={characterOptions}
          setTokens={setTokens}
        />
      )}
      <p className="text-aux">
        <span className="text-mist">{SOURCE_LABEL[source]}</span>{' '}
        <span className="num font-semibold">{text || 'None'}</span>
      </p>
      <TokenMarks key={`marks-${token.id}`} supabase={supabase} token={token} isDm={isDm} setTokens={setTokens} />
      {isDm && source === 'custom' && (
        <CustomSenses
          key={`senses-${token.id}`}
          supabase={supabase}
          token={token}
          senses={senses}
          setTokens={setTokens}
        />
      )}
    </section>
  );
}

/**
 * Light and flying: the game master and the owner of an unlocked token (the database guard allows
 * exactly these columns). Invisible and Ethereal: game master only, in the ember block.
 */
function TokenMarks({
  supabase,
  token,
  isDm,
  setTokens,
}: {
  supabase: ReturnType<typeof createClient>;
  token: TokenRow;
  isDm: boolean;
  setTokens: Dispatch<SetStateAction<TokenRow[]>>;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canEdit = isDm || !token.locked;
  const current = presetOfToken(token.light_bright_ft, token.light_dim_ft);

  const save = async (patch: Partial<Pick<TokenRow, 'light_bright_ft' | 'light_dim_ft' | 'flying' | 'invisible' | 'ethereal' | 'vision_angle' | 'light_angle' | 'night_tint' | 'vision_sharpness'>>) => {
    setError(null);
    setPending(true);
    const before = token;
    setTokens((prev) => prev.map((t) => (t.id === token.id ? { ...t, ...patch } : t)));
    const { data, error: failure } = await supabase.from('tokens').update(patch).eq('id', token.id).select('*').single();
    setPending(false);
    if (failure || !data) {
      setTokens((prev) => prev.map((t) => (t.id === before.id ? before : t)));
      setError(SAVE_ERROR);
      return;
    }
    const row = data as unknown as TokenRow;
    setTokens((prev) => prev.map((t) => (t.id === row.id ? { ...t, ...row } : t)));
  };

  const setLight = (key: string) => {
    if (key === 'off') return void save({ light_bright_ft: 0, light_dim_ft: 0 });
    const p = TOKEN_LIGHT_PRESETS.find((x) => x.key === key);
    if (p) void save({ light_bright_ft: p.bright_ft, light_dim_ft: p.dim_ft });
  };

  return (
    <div className="space-y-2">
      <Field label="Light">
        {(p) => (
          <select {...p} value={current} disabled={!canEdit || pending} onChange={(e) => setLight(e.target.value)} className={selectClasses}>
            <option value="off">Off</option>
            {TOKEN_LIGHT_PRESETS.map((x) => (
              <option key={x.key} value={x.key}>
                {x.label}
              </option>
            ))}
            {current === 'custom' && (
              <option value="custom" disabled>
                Custom ({token.light_bright_ft}/{token.light_dim_ft} ft)
              </option>
            )}
          </select>
        )}
      </Field>
      {isDm && token.light_bright_ft + token.light_dim_ft > 0 && (
        <Field label="Light cone" hint="The beam points the way the token faces.">
          {(p) => (
            <select
              {...p}
              value={LIGHT_CONES.includes(token.light_angle) ? String(token.light_angle) : 'custom'}
              disabled={pending}
              onChange={(e) => void save({ light_angle: Number(e.target.value) })}
              className={selectClasses}
            >
              {LIGHT_CONES.map((deg) => (
                <option key={deg} value={deg}>
                  {deg === 360 ? 'All around (360)' : `${deg} degrees`}
                </option>
              ))}
              {!LIGHT_CONES.includes(token.light_angle) && (
                <option value="custom" disabled>
                  Custom ({token.light_angle})
                </option>
              )}
            </select>
          )}
        </Field>
      )}
      {isDm && (
        <Field label="Night vision tint" hint="Color of what the token sees in the dark.">
          {(p) => (
            <select
              {...p}
              value={token.night_tint ?? ''}
              disabled={pending}
              onChange={(e) => void save({ night_tint: e.target.value === '' ? null : e.target.value })}
              className={selectClasses}
            >
              <option value="">None</option>
              {NIGHT_TINT_PRESETS.map((x) => (
                <option key={x.value} value={x.value}>
                  {x.label}
                </option>
              ))}
              {token.night_tint && !NIGHT_TINT_PRESETS.some((x) => x.value === token.night_tint) && (
                <option value={token.night_tint} disabled>
                  Custom ({token.night_tint})
                </option>
              )}
            </select>
          )}
        </Field>
      )}
      {isDm && (
        <label className={checkRowClasses}>
          <input
            type="color"
            aria-label="Custom night vision tint"
            value={isValidNightTint(token.night_tint) ? token.night_tint.toLowerCase() : '#3b82f6'}
            disabled={pending}
            onChange={(e) => {
              if (isValidNightTint(e.target.value)) void save({ night_tint: e.target.value });
            }}
            className="h-11 w-11 cursor-pointer rounded border border-line bg-transparent"
          />
          Pick any tint color
        </label>
      )}
      {isDm && (
        <Field label="Edge sharpness" hint="How crisp the border of light and vision looks to this token's player.">
          {(p) => (
            <select
              {...p}
              value={SHARPNESS_PRESETS.some((x) => x.value === token.vision_sharpness) ? String(token.vision_sharpness) : 'custom'}
              disabled={pending}
              onChange={(e) => void save({ vision_sharpness: Number(e.target.value) })}
              className={selectClasses}
            >
              {SHARPNESS_PRESETS.map((x) => (
                <option key={x.value} value={x.value}>
                  {x.label}
                </option>
              ))}
              {!SHARPNESS_PRESETS.some((x) => x.value === token.vision_sharpness) && (
                <option value="custom" disabled>
                  Custom ({token.vision_sharpness})
                </option>
              )}
            </select>
          )}
        </Field>
      )}
      {isDm && (
        <Field label="Field of view" hint="The cone points the way the token faces. Hold E and turn the wheel to rotate it.">
          {(p) => (
            <select
              {...p}
              value={FOV_PRESETS.some((x) => x.deg === token.vision_angle) ? String(token.vision_angle) : 'custom'}
              disabled={pending}
              onChange={(e) => void save({ vision_angle: Number(e.target.value) })}
              className={selectClasses}
            >
              {FOV_PRESETS.map((x) => (
                <option key={x.deg} value={x.deg}>
                  {x.label}
                </option>
              ))}
              {!FOV_PRESETS.some((x) => x.deg === token.vision_angle) && (
                <option value="custom" disabled>
                  Custom ({token.vision_angle})
                </option>
              )}
            </select>
          )}
        </Field>
      )}
      <label className={checkRowClasses}>
        <input
          type="checkbox"
          className={checkBoxClasses}
          checked={token.flying}
          disabled={!canEdit || pending}
          onChange={(e) => void save({ flying: e.target.checked })}
        />
        Flying
      </label>
      {isDm && (
        <div className="space-y-1 rounded-md border border-ember/60 p-3">
          <label className={checkRowClasses}>
            <input
              type="checkbox"
              className={checkBoxClasses}
              checked={token.invisible}
              disabled={pending}
              onChange={(e) => void save({ invisible: e.target.checked })}
            />
            Invisible
          </label>
          <label className={checkRowClasses}>
            <input
              type="checkbox"
              className={checkBoxClasses}
              checked={token.ethereal}
              disabled={pending}
              onChange={(e) => void save({ ethereal: e.target.checked })}
            />
            Ethereal
          </label>
          {token.invisible && token.visible_to_players && (
            <p className="text-aux text-ember" data-testid="invisible-leak-hint">
              Players&apos; browsers still receive this token. Hide it from players to keep it secret.
            </p>
          )}
        </div>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}

function CharacterLink({
  supabase,
  token,
  characterOptions,
  setTokens,
}: {
  supabase: ReturnType<typeof createClient>;
  token: TokenRow;
  characterOptions: { id: string; name: string; owner_user_id: string }[];
  setTokens: Dispatch<SetStateAction<TokenRow[]>>;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const change = async (characterId: string) => {
    setError(null);
    setPending(true);
    const patch: { character_id: string | null; owner_user_id?: string } = {
      character_id: characterId === '' ? null : characterId,
    };
    const chosen = characterOptions.find((c) => c.id === characterId);
    if (chosen) patch.owner_user_id = chosen.owner_user_id;
    const { data, error: failure } = await supabase
      .from('tokens')
      .update(patch)
      .eq('id', token.id)
      .select('*')
      .single();
    setPending(false);
    if (failure || !data) {
      setError(SAVE_ERROR);
      return;
    }
    // The trigger already copied the senses of the sheet into the row that came back.
    const row = data as unknown as TokenRow;
    setTokens((prev) => prev.map((t) => (t.id === row.id ? { ...t, ...row } : t)));
  };

  return (
    <div className="space-y-2">
      <Field label="Character">
        {(p) => (
          <select
            {...p}
            value={token.character_id ?? ''}
            disabled={pending}
            onChange={(e) => change(e.target.value)}
            className={selectClasses}
          >
            <option value="">No character</option>
            {characterOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
      </Field>
      {token.kind === 'player' && !token.character_id && (
        <p className="text-aux font-semibold text-ember">No character linked</p>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}

function CustomSenses({
  supabase,
  token,
  senses,
  setTokens,
}: {
  supabase: ReturnType<typeof createClient>;
  token: TokenRow;
  senses: Senses;
  setTokens: Dispatch<SetStateAction<TokenRow[]>>;
}) {
  const [draft, setDraft] = useState<Senses>({ ...NO_SENSES, ...senses });
  const [invalid, setInvalid] = useState<Partial<Record<SenseKey, true>>>({});
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const commit = (key: SenseKey, n: number | null) => {
    const value = n ?? 0;
    setSaved(false);
    if (!isValidSenseValue(value)) {
      setInvalid((s) => ({ ...s, [key]: true }));
      return;
    }
    setInvalid((s) => {
      const { [key]: _removed, ...rest } = s;
      return rest;
    });
    setDraft((d) => ({ ...d, [key]: value }));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (Object.keys(invalid).length > 0) return;
    setError(null);
    setPending(true);
    const { data, error: failure } = await supabase
      .from('tokens')
      .update({ senses: sensesToJson(draft) as never })
      .eq('id', token.id)
      .select('*')
      .single();
    setPending(false);
    if (failure || !data) {
      setError(SAVE_ERROR);
      return;
    }
    const row = data as unknown as TokenRow;
    setTokens((prev) => prev.map((t) => (t.id === row.id ? { ...t, ...row } : t)));
    setSaved(true);
  };

  return (
    <form onSubmit={save} noValidate className="space-y-3 rounded-md border border-ember/60 p-3">
      <div className="grid grid-cols-2 gap-3">
        {SENSE_KEYS.map((key) => (
          <Field key={key} label={`${SENSE_LABEL[key]} (ft)`} error={invalid[key] ? RANGE_ERROR : null}>
            {(p) => (
              <IntInput
                {...p}
                value={draft[key]}
                min={0}
                max={INPUT_MAX}
                fallback={0}
                onCommit={(n) => commit(key, n)}
                className={`${inputClasses} num`}
              />
            )}
          </Field>
        ))}
      </div>
      <Button type="submit" variant="secondary" loading={pending} disabled={saved || Object.keys(invalid).length > 0}>
        {saved ? 'Saved' : 'Set senses'}
      </Button>
      {error && <Notice tone="error">{error}</Notice>}
    </form>
  );
}
