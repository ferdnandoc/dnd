import type { Database } from '@/lib/database.types';
import type { RollPayload } from '@/lib/dice';
import type { ConditionKey, HealthBand } from '@/lib/combat';

export type TokenKind = 'player' | 'monster' | 'npc' | 'custom';
export type CampaignRole = 'dm' | 'player';
export type CompendiumSourceKind = 'book' | 'adventure' | 'other';

type Tables = Database['public']['Tables'];

/** Narrows a generated `Row`/`Insert` shape's loose `string`/`Json` columns to the literal unions the app actually uses. */
type Refine<T, R> = Omit<T, keyof R> & R;

export type Profile = Tables['profiles']['Row'];
export type Campaign = Tables['campaigns']['Row'];
export type CampaignMember = Refine<Tables['campaign_members']['Row'], { role: CampaignRole }>;
export type AmbientLight = 'bright' | 'dim' | 'dark';
export type VisionMode = 'manual' | 'dynamic';
export type MapRow = Refine<
  Tables['maps']['Row'],
  { fog_revealed_cells: [number, number][]; ambient_light: AmbientLight; vision_mode: VisionMode }
>;
export type TokenRow = Refine<Tables['tokens']['Row'], { kind: TokenKind }>;
export type MapLightRow = Refine<Tables['map_lights']['Row'], { kind: 'light' | 'darkness' }>;
export type MapWallRow = Refine<Tables['map_walls']['Row'], { kind: 'wall' | 'door' | 'window' }>;
export type CharacterRow = Tables['characters']['Row'];
export type CompendiumSourceRow = Refine<Tables['compendium_sources']['Row'], { kind: CompendiumSourceKind }>;
export type ChatMessage = Refine<
  Tables['chat_messages']['Row'],
  { kind: 'message' | 'roll'; visibility: 'public' | 'gm' | 'whisper'; roll: RollPayload | null }
>;
export type EncounterRow = Refine<Tables['encounters']['Row'], { status: 'active' | 'ended' }>;
export type CombatantRow = Refine<
  Tables['encounter_combatants']['Row'],
  { conditions: ConditionKey[]; health_band: HealthBand | null }
>;
export type CombatantStatsRow = Tables['encounter_combatant_stats']['Row'];
