import { HEALTH_BAND_FILL, HEALTH_BAND_LABEL, type HealthBand } from '@/lib/combat';

// Fill color per band. Never zinc; ember is reserved for what only the game master sees.
const BAND_FILL: Record<HealthBand, string> = {
  healthy: 'bg-teal',
  injured: 'bg-bone',
  bloodied: 'bg-danger-soft',
  near_death: 'bg-danger',
  dead: 'bg-line-strong',
  unconscious: 'bg-line-strong',
};

const BAND_TEXT: Record<HealthBand, string> = {
  healthy: 'text-teal',
  injured: 'text-bone',
  bloodied: 'text-danger-soft',
  near_death: 'text-danger-soft',
  dead: 'text-mist',
  unconscious: 'text-mist',
};

/**
 * Health band shown to everyone: a text label plus a bar. The bar fill depends only on the
 * band (never on exact hit points), and the label carries the meaning so color is not the
 * only signal.
 */
export function HealthBandBar({ band, className = '' }: { band: HealthBand; className?: string }) {
  const label = HEALTH_BAND_LABEL[band];
  return (
    <span role="img" aria-label={`Health: ${label}`} className={`inline-flex items-center gap-2 align-middle ${className}`}>
      <span aria-hidden className="relative block h-2 w-16 overflow-hidden rounded bg-ink ring-1 ring-line-strong">
        <span className={`block h-full ${BAND_FILL[band]}`} style={{ width: `${HEALTH_BAND_FILL[band] * 100}%` }} />
      </span>
      <span aria-hidden className={BAND_TEXT[band]}>
        {label}
      </span>
    </span>
  );
}
