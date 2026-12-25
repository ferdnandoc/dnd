/** The looks a person can choose for their 3D dice. Only data: the drawing is in `faceTextures.ts`. */
export const DICE_GROUPS = ['Standard', 'Colors', 'Metals', 'Stones', 'Magic', 'Shiny'] as const;
export type DiceGroup = (typeof DICE_GROUPS)[number];

export type DicePattern = 'plain' | 'rainbow' | 'brushed' | 'speckle' | 'marble' | 'swirl' | 'cracks' | 'stars' | 'glitter';

export type DiceStyle = {
  id: string;
  name: string;
  group: DiceGroup;
  pattern: DicePattern;
  /** From the main color to the accent of the pattern. */
  colors: [string, string, string];
  /** The numbers. */
  ink: string;
  /** Numbers (and cracks or stars) that give off light. */
  glow?: string;
  /** A different color for the edges. */
  edge?: string;
  metalness: number;
  roughness: number;
  /** A thin film that changes color with the angle, like a pearl. */
  iridescence?: number;
  /** Below 1 the die lets the map show through. */
  alpha?: number;
};

const resin = { metalness: 0, roughness: 0.35 };
const metal = { metalness: 1, roughness: 0.28 };
const stone = { metalness: 0, roughness: 0.3 };

export const DICE_STYLES: DiceStyle[] = [
  { id: 'ivory', name: 'Ivory', group: 'Standard', pattern: 'plain', colors: ['#EFE6D2', '#EFE6D2', '#EFE6D2'], ink: '#1B1A18', ...resin },
  { id: 'black', name: 'Black', group: 'Standard', pattern: 'plain', colors: ['#17181C', '#17181C', '#17181C'], ink: '#F4F1EA', ...resin },
  { id: 'teal', name: 'Teal', group: 'Standard', pattern: 'plain', colors: ['#1F8478', '#1F8478', '#1F8478'], ink: '#F2FFFC', ...resin },

  { id: 'red', name: 'Red', group: 'Colors', pattern: 'plain', colors: ['#B3161F', '#B3161F', '#B3161F'], ink: '#FFFFFF', ...resin },
  { id: 'orange', name: 'Orange', group: 'Colors', pattern: 'plain', colors: ['#E8650F', '#E8650F', '#E8650F'], ink: '#1C0D02', ...resin },
  { id: 'yellow', name: 'Yellow', group: 'Colors', pattern: 'plain', colors: ['#F2C21A', '#F2C21A', '#F2C21A'], ink: '#231A00', ...resin },
  { id: 'green', name: 'Green', group: 'Colors', pattern: 'plain', colors: ['#1C7A35', '#1C7A35', '#1C7A35'], ink: '#FFFFFF', ...resin },
  { id: 'blue', name: 'Blue', group: 'Colors', pattern: 'plain', colors: ['#1B4FC4', '#1B4FC4', '#1B4FC4'], ink: '#FFFFFF', ...resin },
  { id: 'purple', name: 'Purple', group: 'Colors', pattern: 'plain', colors: ['#6A25B0', '#6A25B0', '#6A25B0'], ink: '#FFFFFF', ...resin },
  { id: 'pink', name: 'Pink', group: 'Colors', pattern: 'plain', colors: ['#EC5FA0', '#EC5FA0', '#EC5FA0'], ink: '#2C0416', ...resin },
  { id: 'rainbow', name: 'Rainbow', group: 'Colors', pattern: 'rainbow', colors: ['#FF0000', '#00FF00', '#0000FF'], ink: '#FFFFFF', ...resin },

  { id: 'gold', name: 'Gold', group: 'Metals', pattern: 'brushed', colors: ['#F0B63C', '#C98A1B', '#FFE08A'], ink: '#2B1700', ...metal },
  { id: 'silver', name: 'Silver', group: 'Metals', pattern: 'brushed', colors: ['#D5DAE0', '#A9B0B8', '#FFFFFF'], ink: '#14171B', ...metal },
  { id: 'copper', name: 'Copper', group: 'Metals', pattern: 'brushed', colors: ['#D07A4A', '#A4532B', '#F4AE86'], ink: '#240C02', ...metal },
  { id: 'iron', name: 'Black iron', group: 'Metals', pattern: 'brushed', colors: ['#4B5058', '#33373D', '#6D737C'], ink: '#F3D08A', edge: '#C99A3F', ...metal, roughness: 0.42 },

  { id: 'marble', name: 'Marble', group: 'Stones', pattern: 'marble', colors: ['#F1EFEB', '#CFCBC6', '#6E6B70'], ink: '#5A3C05', ...stone },
  { id: 'granite', name: 'Granite', group: 'Stones', pattern: 'speckle', colors: ['#7D7E82', '#3A3B40', '#D9D6D2'], ink: '#FFFFFF', ...stone, roughness: 0.6 },
  { id: 'obsidian', name: 'Obsidian', group: 'Stones', pattern: 'marble', colors: ['#0B0A10', '#17131F', '#4A3B63'], ink: '#E9DFFF', ...stone, roughness: 0.08 },
  { id: 'jade', name: 'Jade', group: 'Stones', pattern: 'marble', colors: ['#2F8F62', '#1C6A46', '#9ED8B4'], ink: '#FFF3C4', ...stone },
  { id: 'lapis', name: 'Lapis lazuli', group: 'Stones', pattern: 'marble', colors: ['#17348F', '#0D1F62', '#D8A93A'], ink: '#FFE6A3', ...stone },
  { id: 'amethyst', name: 'Amethyst', group: 'Stones', pattern: 'marble', colors: ['#7E3FB8', '#4C1D80', '#D9B5F5'], ink: '#FFFFFF', ...stone, roughness: 0.1, alpha: 0.88 },

  { id: 'arcane', name: 'Arcane', group: 'Magic', pattern: 'swirl', colors: ['#1A0B3B', '#4A1D9E', '#8C4BFF'], ink: '#E7D6FF', glow: '#B78BFF', ...resin, roughness: 0.2 },
  { id: 'infernal', name: 'Infernal', group: 'Magic', pattern: 'cracks', colors: ['#160706', '#2E0D08', '#FF5A14'], ink: '#FFD08A', glow: '#FF6A1F', ...resin, roughness: 0.6 },
  { id: 'frost', name: 'Frost', group: 'Magic', pattern: 'cracks', colors: ['#2A78B0', '#124A7C', '#D6F5FF'], ink: '#FFFFFF', glow: '#4FB4E8', ...resin, roughness: 0.12 },
  { id: 'fey', name: 'Fey', group: 'Magic', pattern: 'swirl', colors: ['#0B3B2A', '#1C7F4F', '#E777C9'], ink: '#F4FFD0', glow: '#A6FF7A', ...resin, roughness: 0.2 },
  { id: 'necrotic', name: 'Necrotic', group: 'Magic', pattern: 'swirl', colors: ['#0A0D0A', '#17251A', '#3C5A2A'], ink: '#CFFF9E', glow: '#7CFF3A', ...resin, roughness: 0.4 },
  { id: 'galaxy', name: 'Galaxy', group: 'Magic', pattern: 'stars', colors: ['#080A24', '#2B1457', '#19558C'], ink: '#FFFFFF', glow: '#9FC6FF', ...resin, roughness: 0.15 },

  { id: 'glitter-silver', name: 'Silver glitter', group: 'Shiny', pattern: 'glitter', colors: ['#8C95A3', '#5E6673', '#FFFFFF'], ink: '#10131A', metalness: 0.6, roughness: 0.22 },
  { id: 'glitter-pink', name: 'Pink glitter', group: 'Shiny', pattern: 'glitter', colors: ['#D63C8C', '#9A1F63', '#FFD3EC'], ink: '#FFFFFF', metalness: 0.5, roughness: 0.22 },
  { id: 'glitter-blue', name: 'Blue glitter', group: 'Shiny', pattern: 'glitter', colors: ['#1E57C9', '#123582', '#BFE4FF'], ink: '#FFFFFF', metalness: 0.5, roughness: 0.22 },
  { id: 'pearl', name: 'Pearl', group: 'Shiny', pattern: 'swirl', colors: ['#F6EFF2', '#E7E3F2', '#FFFDF8'], ink: '#4B3A5E', metalness: 0.15, roughness: 0.15, iridescence: 1 },
  { id: 'opal', name: 'Opal', group: 'Shiny', pattern: 'swirl', colors: ['#BFE9E4', '#F0B9D8', '#B9C6FF'], ink: '#2A2350', metalness: 0.2, roughness: 0.1, iridescence: 1 },
  { id: 'crystal', name: 'Crystal', group: 'Shiny', pattern: 'plain', colors: ['#CFEFFF', '#CFEFFF', '#CFEFFF'], ink: '#FFFFFF', metalness: 0, roughness: 0.03, alpha: 0.55 },
];

export const DEFAULT_DICE_STYLE = 'ivory';

const BY_ID = new Map(DICE_STYLES.map((s) => [s.id, s]));

/** The style of an id that came from storage or from another person's device; anything unknown is the default. */
export function diceStyle(id: unknown): DiceStyle {
  return (typeof id === 'string' ? BY_ID.get(id) : undefined) ?? BY_ID.get(DEFAULT_DICE_STYLE)!;
}
