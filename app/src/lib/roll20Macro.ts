// Reads a Roll20 chat macro and turns it into rolls our dice parser understands.
// Supported: /roll, /r, /gmroll, /w gm, [[inline rolls]], {{label=[[roll]]}} templates and
// @{selected|attr} / @{attr} references to the usual ability and proficiency attributes.
// Not supported (reported, never guessed): API commands (!script), ?{prompts}, %{macro} calls,
// math functions such as floor() and repeating sections. Pure, so it is easy to test.
import { parseDiceExpression } from './dice';

export type MacroRoll = { label: string; expression: string };
export type MacroResult = {
  whisper: 'gm' | null;
  /** Text outside the rolls, with the template wrapper removed. */
  text: string;
  rolls: MacroRoll[];
  /** What could not be translated; non-empty means the macro needs a human look. */
  warnings: string[];
};

const ABILITY_NAMES: Record<string, string> = {
  strength: 'str', dexterity: 'dex', constitution: 'con', intelligence: 'int', wisdom: 'wis', charisma: 'cha',
};

/** Attribute names (Roll20 5e sheet style) from the numbers our sheet computes. */
export function attributesFromSheet(s: {
  abilities: Record<string, { score: number; modifier: number }>;
  proficiencyBonus: number;
  level?: number;
  spellSaveDc?: number | null;
  spellAttack?: number | null;
}): Record<string, number> {
  const out: Record<string, number> = { pb: s.proficiencyBonus, level: s.level ?? 0 };
  for (const [name, key] of Object.entries(ABILITY_NAMES)) {
    const a = s.abilities[key];
    if (!a) continue;
    out[name] = a.score;
    out[`${name}_mod`] = a.modifier;
    out[`${key}_mod`] = a.modifier;
  }
  if (s.spellSaveDc != null) out.spell_save_dc = s.spellSaveDc;
  if (s.spellAttack != null) out.spell_attack_bonus = s.spellAttack;
  return out;
}

const REF = /@\{(?:[^|}]*\|)?([A-Za-z0-9_]+)(?:\|max)?\}/g;

function substitute(text: string, attrs: Record<string, number>, warnings: string[]): string {
  return text.replace(REF, (whole, name: string) => {
    const v = attrs[name.toLowerCase()];
    if (v === undefined) {
      warnings.push(`Unknown attribute ${whole}`);
      return '0';
    }
    return v < 0 ? `(${v})` : String(v);
  });
}

/** "1d20+(-1)" becomes "1d20-1"; our parser takes only plain signs. */
function tidy(expr: string): string {
  return expr
    .replace(/\(\s*-\s*(\d+)\s*\)/g, '-$1')
    .replace(/\+\s*-/g, '-')
    .replace(/-\s*-/g, '+')
    .replace(/\s+/g, '')
    .replace(/^\+/, '');
}

function toRoll(label: string, raw: string, attrs: Record<string, number>, warnings: string[]): MacroRoll | null {
  const expression = tidy(substitute(raw, attrs, warnings));
  if (/floor|ceil|round|abs|\*|\/|\?\{|%\{|\bt\b/i.test(expression)) {
    warnings.push(`Cannot translate the roll "${raw.trim()}"`);
    return null;
  }
  const parsed = parseDiceExpression(expression);
  if (!parsed.ok) {
    warnings.push(`Cannot translate the roll "${raw.trim()}": ${parsed.error}`);
    return null;
  }
  return { label, expression };
}

export function translateMacro(input: string, attrs: Record<string, number>): MacroResult {
  const warnings: string[] = [];
  let text = input.trim();
  let whisper: 'gm' | null = null;

  if (text.startsWith('!')) {
    return { whisper, text, rolls: [], warnings: ['API commands (!script) are not supported'] };
  }
  const cmd = /^\/(w\s+gm|gmroll|roll|r)\b\s*/i.exec(text);
  if (cmd) {
    if (/^\/(w\s+gm|gmroll)/i.test(cmd[0])) whisper = 'gm';
    text = text.slice(cmd[0].length);
  }
  if (/\?\{/.test(text)) warnings.push('Prompts (?{...}) are not supported');
  if (/%\{/.test(text)) warnings.push('Calling other macros (%{...}) is not supported');
  if (/&\{template:/i.test(text)) text = text.replace(/&\{template:[^}]*\}/gi, '').trim();

  const rolls: MacroRoll[] = [];
  const rest: string[] = [];

  // {{label=value}} fields: a value with an inline roll becomes a labelled roll.
  const fields = [...text.matchAll(/\{\{\s*([^=}]+?)\s*=\s*((?:[^{}]|\{[^{}]*\})*?)\s*\}\}/g)];
  if (fields.length > 0) {
    for (const f of fields) {
      const label = f[1].trim();
      const value = f[2];
      const inline = [...value.matchAll(/\[\[([^\]]+)\]\]/g)];
      if (inline.length === 0) {
        if (label.toLowerCase() === 'name') rest.push(substitute(value, attrs, warnings));
        continue;
      }
      for (const m of inline) {
        const r = toRoll(label, m[1], attrs, warnings);
        if (r) rolls.push(r);
      }
    }
  } else {
    // Plain text: every [[ ]] is a roll, a bare dice expression after /roll is one roll.
    const inline = [...text.matchAll(/\[\[([^\]]+)\]\]/g)];
    for (const m of inline) {
      const r = toRoll('Roll', m[1], attrs, warnings);
      if (r) rolls.push(r);
    }
    if (inline.length === 0 && cmd && text) {
      const r = toRoll('Roll', text, attrs, warnings);
      if (r) rolls.push(r);
    } else {
      rest.push(substitute(text.replace(/\[\[[^\]]+\]\]/g, '').trim(), attrs, warnings));
    }
  }

  return { whisper, text: rest.filter(Boolean).join(' ').trim(), rolls, warnings: [...new Set(warnings)] };
}
