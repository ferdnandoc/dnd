/**
 * Readable text for monster action descriptions. The imported books use a compact format with
 * tags ("{@h}", "{@atk mw}", "{@hit 4}") and short attack lines ("m 4, reach 5 ft."). This turns
 * them into the plain wording the SRD uses, so the same text can be shown to people and parsed.
 */

const ABILITY_WORD: Record<string, string> = {
  str: 'Strength',
  dex: 'Dexterity',
  con: 'Constitution',
  int: 'Intelligence',
  wis: 'Wisdom',
  cha: 'Charisma',
};

const ATTACK_WORD: Record<string, string> = {
  mw: 'Melee Weapon Attack',
  rw: 'Ranged Weapon Attack',
  ms: 'Melee Spell Attack',
  rs: 'Ranged Spell Attack',
  'mw,rw': 'Melee or Ranged Weapon Attack',
  'ms,rs': 'Melee or Ranged Spell Attack',
};

const COMPACT_ATTACK_WORD: Record<string, string> = {
  m: 'Melee Attack Roll',
  r: 'Ranged Attack Roll',
  'm,r': 'Melee or Ranged Attack Roll',
  mr: 'Melee or Ranged Attack Roll',
  mw: 'Melee Weapon Attack',
  rw: 'Ranged Weapon Attack',
  ms: 'Melee Spell Attack Roll',
  rs: 'Ranged Spell Attack Roll',
  'ms,rs': 'Melee or Ranged Spell Attack Roll',
  'mw,rw': 'Melee or Ranged Weapon Attack Roll',
};

const SIMPLE_TAGS: Record<string, string> = {
  h: 'Hit: ',
  hom: 'Hit or Miss: ',
  actsavefail: 'Failure: ',
  actsavesuccess: 'Success: ',
  actsavesuccessorfail: 'Failure or Success: ',
  acttrigger: 'Trigger: ',
  actresponse: 'Response: ',
  hityourspellattack: 'your spell attack modifier',
  dcyourspellsave: 'your spell save DC',
};

function tagText(name: string, arg: string): string {
  const key = name.toLowerCase();
  const first = arg.split('|')[0].trim();
  if (key in SIMPLE_TAGS) return SIMPLE_TAGS[key];
  switch (key) {
    case 'atk':
      return `${ATTACK_WORD[first.toLowerCase().replace(/\s+/g, '')] ?? 'Attack'}:`;
    case 'hit':
      return /^[+-]/.test(first) ? first : `+${first}`;
    case 'dc':
      return `DC ${first}`;
    case 'recharge':
      return first && first !== '6' ? `(Recharge ${first}-6)` : '(Recharge 6)';
    default:
      // {@damage 1d6+2}, {@dice 1d4}, {@creature goblin|MM|goblins}, {@condition poisoned}, ...
      return arg.includes('|') ? (arg.split('|')[2] ?? first) : first;
  }
}

/** Replaces the import tags and compact attack and save lines with plain text. Plain text passes through unchanged. */
export function cleanActionText(text: string): string {
  let out = text.replace(/\{@([A-Za-z]+)([^}]*)\}/g, (_m, name: string, arg: string) => tagText(name, arg.trim()));
  // "m 4, reach 5 ft." / "mw 4 to hit, reach 5 ft." / "ms 4, reach 5 ft." / "ms,rs 7 to hit, reach 5 ft. or range 120 ft."
  out = out.replace(
    /(?<![\w,])(ms,rs|mw,rw|m,r|mr|mw|rw|ms|rs|m|r)\s+([+-]?\d+)(?=\s*,\s*(?:reach|range)\b|\s+to hit\b)/gi,
    (_m, kind: string, n: string) => `${COMPACT_ATTACK_WORD[kind.toLowerCase()]}: ${/^[+-]/.test(n) ? n : `+${n}`}`,
  );
  // "dex 20, each creature ... Failure: ..." - compact save lines start with the ability and DC.
  // The Failure: branch is the usual case, but some saves spell the failure out as numbered
  // outcomes ("1 The target has the Incapacitated condition...") instead, so it is not required.
  out = out.replace(
    /(?<![\w])(str|dex|con|int|wis|cha)\s+(\d+)(?=\s*[,.])/gi,
    (_m, ab: string, dc: string) => `${ABILITY_WORD[ab.toLowerCase()]} Saving Throw: DC ${dc}`,
  );
  return out.replace(/[ \t]{2,}/g, ' ');
}

/** "reach 5 ft." or "range 80/320 ft." taken from the action text, for a short preview. */
export function actionReachText(desc: string): string | null {
  const text = cleanActionText(desc);
  const m = /\b(reach \d+ ft\.?(?: or range \d+(?:\/\d+)? ft\.?)?|range \d+(?:\/\d+)? ft\.?)/i.exec(text);
  return m ? m[1].replace(/\.$/, '') : null;
}
