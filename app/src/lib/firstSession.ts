/**
 * "Next step" rail for the game master: pure derivation from counts the campaign page reads.
 * Order is a real sequence, so the numbers are honest. Step 0 (username) disappears once set.
 */

export type StepId = 'username' | 'invite' | 'map' | 'grid' | 'characters' | 'tokens' | 'reveal' | 'encounter' | 'combat';

export type FirstSessionInput = {
  usernameSet: boolean;
  /** Site invites other than the game master's own email; null when the viewer cannot read them (not admin). */
  invitedOthers: number | null;
  players: number;
  maps: number;
  /** The most recent map (null when there is none). */
  map: {
    id: string;
    gridCellSizePx: number;
    gridOffsetXPx: number;
    gridOffsetYPx: number;
    fogEnabled: boolean;
    revealedCells: number;
    tokens: number;
    /** Installed from an adventure package: the grid comes calibrated in the package. */
    installed?: boolean;
  } | null;
  ownedCharacters: number;
  unownedCharacters: number;
  /** The active encounter on that map, if any. */
  encounter: { round: number; combatants: number } | null;
};

export type StepAction = { label: string; href: string };

export type Step = {
  id: StepId;
  number: number;
  title: string;
  help: string;
  done: boolean;
  optional: boolean;
  /** Short status shown beside a finished or partly finished step. */
  note?: string;
  action: StepAction | null;
  /** A second, quieter way to finish the same step ("Install an adventure"). */
  secondaryAction?: StepAction;
};

export type FirstSession = {
  steps: Step[];
  /** First pending required step; null when every required step is done. */
  next: Step | null;
  /** Map, character sheet, token and reveal are all done: the table can start. */
  ready: boolean;
  openMap: StepAction | null;
};

const DEFAULT_CELL_PX = 64;

export function deriveFirstSession(campaignId: string, s: FirstSessionInput): FirstSession {
  const base = `/campaigns/${campaignId}`;
  const mapHref = s.map ? `${base}/maps/${s.map.id}` : null;
  const openMap = mapHref ? { label: 'Open the map', href: mapHref } : null;
  const mapAction = (label: string): StepAction | null => (mapHref ? { label, href: mapHref } : null);

  const inviteDone = s.players >= 1 && (s.invitedOthers === null || s.invitedOthers >= 1);
  const calibrated =
    !!s.map &&
    (!!s.map.installed ||
      s.map.gridCellSizePx !== DEFAULT_CELL_PX ||
      s.map.gridOffsetXPx !== 0 ||
      s.map.gridOffsetYPx !== 0);
  const revealed = !!s.map && (!s.map.fogEnabled || s.map.revealedCells > 0);
  const round = s.encounter?.round ?? 0;
  const encounterReady = !!s.encounter && (round >= 1 || s.encounter.combatants > 0);

  const defs: Omit<Step, 'number'>[] = [
    {
      id: 'username',
      title: 'Choose your username',
      help: 'Your players see this name in chat and on the map.',
      done: s.usernameSet,
      optional: false,
      action: { label: 'Choose username', href: `/welcome?next=${encodeURIComponent(base)}` },
    },
    {
      id: 'invite',
      title: 'Invite your players',
      help: 'Add their Google email, then send them the invite code.',
      done: inviteDone,
      optional: false,
      note: s.players > 0 ? `${s.players} joined` : undefined,
      action: { label: 'Share the invite code', href: '#invite-heading' },
    },
    {
      id: 'map',
      title: 'Upload your first map',
      help: 'Upload an image of your scene. PNG or JPG works.',
      done: s.maps >= 1,
      optional: false,
      action: { label: 'Upload a map', href: '#add-map' },
      secondaryAction: { label: 'Install an adventure', href: `${base}/adventures/install` },
    },
    {
      id: 'grid',
      title: 'Check the grid',
      help: 'We guess a 64 px grid. If it does not match your map, calibrate it on the map.',
      done: calibrated,
      optional: true,
      note: s.map && !calibrated ? 'Check that it matches' : undefined,
      action: mapAction('Open the map'),
    },
    {
      id: 'characters',
      title: 'Create character sheets',
      help: 'Make a sheet for each player and assign it to them.',
      done: s.ownedCharacters >= 1,
      optional: false,
      note: s.unownedCharacters > 0 ? `${s.unownedCharacters} without an owner` : undefined,
      action: { label: 'Create character', href: '#create-character' },
    },
    {
      id: 'tokens',
      title: 'Add tokens to the map',
      help: 'Put a token on the map for each character and monster.',
      done: !!s.map && s.map.tokens >= 1,
      optional: false,
      action: mapAction('Add tokens'),
    },
    {
      id: 'reveal',
      title: 'Reveal the map to players',
      help: 'Players see nothing until you reveal an area.',
      done: revealed,
      optional: false,
      action: mapAction('Reveal an area'),
    },
    {
      id: 'encounter',
      title: 'Prepare an encounter',
      help: 'Pick monsters and place them on the map.',
      done: encounterReady,
      optional: true,
      action: mapAction('Build an encounter'),
    },
    {
      id: 'combat',
      title: 'Run combat',
      help: 'Roll initiative and start round 1.',
      done: round >= 1,
      optional: true,
      note: round >= 1 ? `Round ${round}` : undefined,
      action: mapAction('Open the map'),
    },
  ];

  const visible = defs.filter((d) => !(d.id === 'username' && d.done));
  // Numbering starts at 0 only while the username step is shown.
  const start = visible[0]?.id === 'username' ? 0 : 1;
  const steps: Step[] = visible.map((d, i) => ({ ...d, number: start + i }));

  const required = steps.filter((x) => !x.optional);
  const byId = (id: StepId) => steps.find((x) => x.id === id);
  const ready = (['map', 'characters', 'tokens', 'reveal'] as const).every((id) => byId(id)?.done);

  return {
    steps,
    next: required.find((x) => !x.done) ?? null,
    ready,
    openMap,
  };
}

export function dismissKey(campaignId: string): string {
  return `vtt:first-session-dismissed:${campaignId}`;
}

export type MapBannerInput = {
  isDm: boolean;
  tokens: number;
  fogEnabled: boolean;
  revealedCells: number;
};

/** What the map page says on top of the board, from the same conditions as the rail's steps. */
export function mapBanners(i: MapBannerInput): { playerBlank: boolean; dmFogWarning: boolean; dmHints: boolean } {
  const nothingRevealed = i.fogEnabled && i.revealedCells === 0;
  return {
    playerBlank: !i.isDm && nothingRevealed,
    dmFogWarning: i.isDm && nothingRevealed,
    dmHints: i.isDm && i.tokens === 0,
  };
}

export function mapHintsKey(mapId: string): string {
  return `vtt:map-hints-dismissed:${mapId}`;
}
