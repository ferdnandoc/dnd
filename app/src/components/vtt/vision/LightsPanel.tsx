'use client';

import { useId, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { inputClasses, selectClasses } from '@/components/ui/styles';
import { DEFAULT_SHARPNESS, LIGHT_CONES, LIGHT_DIRECTIONS, SHARPNESS_PRESETS } from '@/lib/visionLook';
import { IntInput } from '@/components/character/edit/IntInput';
import type { useMapLights } from '@/lib/useMapLights';
import { LIGHT_PRESETS } from './lightPresets';

const PLACE_MESSAGE = 'Click a cell to place the light. Esc to cancel.';
const RANGE_ERROR = 'Use a value between 0 and 1000 ft.';

type Choice = (typeof LIGHT_PRESETS)[number]['key'] | 'custom';

/**
 * Lights of the map (game master only, Dynamic maps). Presets or a custom radius, then "Place light"
 * waits for one click on the board. The list below removes lights. Everything here is the game
 * master's, so it uses the ember border.
 */
export function LightsPanel({
  lights,
  setPlacement,
  onClose,
  onChanged,
}: {
  lights: ReturnType<typeof useMapLights>;
  setPlacement: (
    p: {
      onCell: (col: number, row: number) => void;
      onCancel: () => void;
      message?: string;
    } | null,
  ) => void;
  onClose: () => void;
  /** Called after a light was added, moved or removed, so players reload the lights they may see. */
  onChanged: () => void;
}) {
  const headingId = useId();
  const nameOf = (l: { id: string; kind: string }) =>
    lights.labels[l.id] || (l.kind === 'darkness' ? 'Darkness' : 'Light');
  const [choice, setChoice] = useState<Choice>('torch');
  const [bright, setBright] = useState(20);
  const [dim, setDim] = useState(20);
  const [angle, setAngle] = useState(360);
  const [rotation, setRotation] = useState(0);
  const [sharpness, setSharpness] = useState(DEFAULT_SHARPNESS);
  const [invalid, setInvalid] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);

  const preset = LIGHT_PRESETS.find((p) => p.key === choice) ?? null;
  const isDarkness = preset?.kind === 'darkness';

  const pick = (key: Choice) => {
    setChoice(key);
    setInvalid(false);
    const p = LIGHT_PRESETS.find((x) => x.key === key);
    if (p) {
      setBright(p.bright_ft);
      setDim(p.dim_ft);
    }
  };

  const place = () => {
    if (invalid) return;
    setError(null);
    const spec = {
      kind: isDarkness ? ('darkness' as const) : ('light' as const),
      bright_ft: bright,
      dim_ft: isDarkness ? 0 : dim,
      light_angle: angle,
      light_rotation: rotation,
      light_sharpness: sharpness,
      label: preset?.label ?? 'Custom',
    };
    const done = () => {
      setPlacement(null);
      setPlacing(false);
    };
    setPlacing(true);
    setPlacement({
      message: PLACE_MESSAGE,
      onCell: (col, row) => {
        done();
        void lights.add({ col, row, ...spec }).then(afterWrite(setError, onChanged));
      },
      onCancel: done,
    });
  };

  const moveLight = (id: string) => {
    setError(null);
    const done = () => {
      setPlacement(null);
      setPlacing(false);
    };
    setPlacing(true);
    setPlacement({
      message: 'Click a cell to move the light. Esc to cancel.',
      onCell: (col, row) => {
        done();
        void lights.move(id, col, row).then(afterWrite(setError, onChanged));
      },
      onCancel: done,
    });
  };

  return (
    <section aria-labelledby={headingId} className="panel space-y-3 border-ember/60 p-4" data-testid="lights-panel">
      <div className="flex items-center justify-between gap-2">
        <h3 id={headingId} className="text-section">
          Lights
        </h3>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setPlacement(null);
            onClose();
          }}
        >
          Close
        </Button>
      </div>

      <div role="group" aria-label="Light type" className="flex flex-wrap gap-1">
        {[...LIGHT_PRESETS.map((p) => [p.key, p.label] as const), ['custom', 'Custom'] as const].map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={choice === key}
            onClick={() => pick(key)}
            className={`min-h-11 rounded px-2.5 text-aux font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal ${
              choice === key
                ? 'bg-ember text-ink hover:bg-ember-hover'
                : 'border border-line text-bone hover:bg-slate-hover'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3">
        {isDarkness ? (
          <Field label="Radius (ft)" error={invalid ? RANGE_ERROR : null}>
            {(p) => (
              <IntInput
                {...p}
                value={bright}
                min={0}
                max={99999}
                fallback={0}
                onCommit={(n) => commitValue(n, setBright, setInvalid)}
                className={`${inputClasses} num`}
              />
            )}
          </Field>
        ) : (
          <>
            <Field label="Bright (ft)" error={invalid ? RANGE_ERROR : null}>
              {(p) => (
                <IntInput
                  {...p}
                  value={bright}
                  min={0}
                  max={99999}
                  fallback={0}
                  onCommit={(n) => {
                    if (choice !== 'custom') setChoice('custom');
                    commitValue(n, setBright, setInvalid);
                  }}
                  className={`${inputClasses} num`}
                />
              )}
            </Field>
            <Field label="Dim (ft)">
              {(p) => (
                <IntInput
                  {...p}
                  value={dim}
                  min={0}
                  max={99999}
                  fallback={0}
                  onCommit={(n) => {
                    if (choice !== 'custom') setChoice('custom');
                    commitValue(n, setDim, setInvalid);
                  }}
                  className={`${inputClasses} num`}
                />
              )}
            </Field>
          </>
        )}
      </div>

      <LightOptionFields
        angle={angle}
        rotation={rotation}
        sharpness={sharpness}
        onChange={(patch) => {
          if (patch.light_angle !== undefined) setAngle(patch.light_angle);
          if (patch.light_rotation !== undefined) setRotation(patch.light_rotation);
          if (patch.light_sharpness !== undefined) setSharpness(patch.light_sharpness);
        }}
      />

      <Button onClick={place} disabled={invalid || placing} aria-pressed={placing}>
        Place light
      </Button>
      {placing && <p className="text-aux text-mist">{PLACE_MESSAGE}</p>}
      {error && <Notice tone="error">{error}</Notice>}

      <p className="text-aux text-mist">
        For sunlight over the whole map, set Ambient light to Bright in Map settings. A Daylight light is the 60 ft
        spell.
      </p>

      {lights.lights.length > 0 && (
        <ul className="space-y-1" aria-label="Lights on this map">
          {lights.lights.map((l) => (
            <li key={l.id} className="space-y-1 text-aux">
              <div className="flex min-h-11 items-center justify-between gap-2">
              <span className="min-w-0 truncate">
                <span className="font-semibold">{nameOf(l)}</span>{' '}
                <span className="num text-mist">
                  {l.kind === 'darkness' ? `${l.bright_ft} ft` : `${l.bright_ft}/${l.dim_ft} ft`} at {l.col + 1},{' '}
                  {l.row + 1}
                </span>
              </span>
              <span className="flex shrink-0 gap-1">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => moveLight(l.id)}
                  aria-label={`Move ${nameOf(l)} at ${l.col + 1}, ${l.row + 1}`}
                >
                  Move
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void lights.remove(l.id).then(afterWrite(setError, onChanged))}
                  aria-label={`Remove ${nameOf(l)} at ${l.col + 1}, ${l.row + 1}`}
                >
                  Remove
                </Button>
              </span>
              </div>
              <details>
                <summary className="min-h-11 cursor-pointer text-mist">
                  Cone {l.light_angle === 360 ? 'all around' : `${l.light_angle} degrees`}
                </summary>
                <LightOptionFields
                  angle={l.light_angle}
                  rotation={l.light_rotation}
                  sharpness={l.light_sharpness}
                  idPrefix={l.id}
                  onChange={(patch) => void lights.setOptions(l.id, patch).then(afterWrite(setError, onChanged))}
                />
              </details>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** After a write: show the error, or tell the board that players must reload their lights. */
function afterWrite(setError: (e: string | null) => void, onChanged: () => void) {
  return (r: { error: string | null }) => {
    setError(r.error);
    if (!r.error) onChanged();
  };
}

function commitValue(n: number | null, set: (v: number) => void, setInvalid: (b: boolean) => void) {
  const v = n ?? 0;
  if (!Number.isInteger(v) || v < 0 || v > 1000) {
    setInvalid(true);
    return;
  }
  setInvalid(false);
  set(v);
}

/** Cone, direction and edge sharpness of a light. The same three selects place a new light and edit a placed one. */
function LightOptionFields({
  angle,
  rotation,
  sharpness,
  onChange,
  idPrefix,
}: {
  angle: number;
  rotation: number;
  sharpness: number;
  onChange: (patch: { light_angle?: number; light_rotation?: number; light_sharpness?: number }) => void;
  idPrefix?: string;
}) {
  const has = (list: number[], v: number) => list.includes(v);
  const sharpValues = SHARPNESS_PRESETS.map((x) => x.value);
  const dirValues = LIGHT_DIRECTIONS.map((x) => x.deg);
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3" data-testid={idPrefix ? undefined : 'light-options'}>
      <Field label="Cone">
        {(p) => (
          <select {...p} value={angle} onChange={(e) => onChange({ light_angle: Number(e.target.value) })} className={selectClasses}>
            {LIGHT_CONES.map((deg) => (
              <option key={deg} value={deg}>
                {deg === 360 ? 'All around (360)' : `${deg} degrees`}
              </option>
            ))}
            {!has(LIGHT_CONES, angle) && (
              <option value={angle} disabled>
                Custom ({angle})
              </option>
            )}
          </select>
        )}
      </Field>
      <Field label="Direction">
        {(p) => (
          <select
            {...p}
            value={rotation}
            disabled={angle >= 360}
            onChange={(e) => onChange({ light_rotation: Number(e.target.value) })}
            className={selectClasses}
          >
            {LIGHT_DIRECTIONS.map((x) => (
              <option key={x.deg} value={x.deg}>
                {x.label}
              </option>
            ))}
            {!has(dirValues, rotation) && (
              <option value={rotation} disabled>
                Custom ({rotation})
              </option>
            )}
          </select>
        )}
      </Field>
      <Field label="Edge">
        {(p) => (
          <select {...p} value={sharpness} onChange={(e) => onChange({ light_sharpness: Number(e.target.value) })} className={selectClasses}>
            {SHARPNESS_PRESETS.map((x) => (
              <option key={x.value} value={x.value}>
                {x.label}
              </option>
            ))}
            {!has(sharpValues, sharpness) && (
              <option value={sharpness} disabled>
                Custom ({sharpness})
              </option>
            )}
          </select>
        )}
      </Field>
    </div>
  );
}
