import { ArtFrame, FallbackMark } from './Frame';
import { BACKGROUND_ART } from './backgrounds';
import { CLASS_ART } from './classes';
import { SPECIES_ART } from './species';
import { isBackgroundSlug, isClassSlug, isSpeciesSlug } from './artSlugs';

export { ArtFrame } from './Frame';
export { AbilityIcon, ABILITY_KEYS, type AbilityKey } from './abilities';

type Props = { slug: string; label?: string; className?: string };

export function ClassArt({ slug, label, className }: Props) {
  return <ArtFrame label={label} className={className}>{isClassSlug(slug) ? CLASS_ART[slug] : <FallbackMark />}</ArtFrame>;
}
export function SpeciesArt({ slug, label, className }: Props) {
  return <ArtFrame label={label} className={className}>{isSpeciesSlug(slug) ? SPECIES_ART[slug] : <FallbackMark />}</ArtFrame>;
}
export function BackgroundArt({ slug, label, className }: Props) {
  return <ArtFrame label={label} className={className}>{isBackgroundSlug(slug) ? BACKGROUND_ART[slug] : <FallbackMark />}</ArtFrame>;
}
