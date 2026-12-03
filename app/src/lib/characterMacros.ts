// Pure helpers for saved Roll20 macros: input checks and a roll plan built only from the translator.
import { parseDiceExpression, type Term } from './dice';
import { translateMacro, type MacroResult } from './roll20Macro';

export const MACRO_LIMITS = { name: 80, body: 2000 } as const;

export type MacroInput = { name: string; body: string };

export function validateMacroInput(name: string, body: string): { ok: true; value: MacroInput } | { ok: false; error: string } {
  const n = name.trim();
  const b = body.trim();
  if (n === '') return { ok: false, error: 'Give the macro a name.' };
  if (n.length > MACRO_LIMITS.name) return { ok: false, error: `The name is too long (max ${MACRO_LIMITS.name} characters).` };
  if (b === '') return { ok: false, error: 'Paste a macro first.' };
  if (b.length > MACRO_LIMITS.body) return { ok: false, error: `The macro is too long (max ${MACRO_LIMITS.body} characters).` };
  return { ok: true, value: { name: n, body: b } };
}

export type MacroPlan = {
  result: MacroResult;
  /** One entry per translated roll, ready for the roller. */
  rolls: { label: string; terms: Term[] }[];
  /** True only when nothing was refused and there is at least one roll. */
  runnable: boolean;
};

export function planMacro(body: string, attrs: Record<string, number>): MacroPlan {
  const result = translateMacro(body, attrs);
  const rolls: MacroPlan['rolls'] = [];
  const warnings = [...result.warnings];
  for (const r of result.rolls) {
    const parsed = parseDiceExpression(r.expression);
    if (parsed.ok) rolls.push({ label: r.label, terms: parsed.terms });
    else warnings.push(`Cannot roll "${r.expression}": ${parsed.error}`);
  }
  if (result.rolls.length === 0 && warnings.length === 0) warnings.push('No rolls found in this macro.');
  return { result: { ...result, warnings }, rolls, runnable: warnings.length === 0 && rolls.length > 0 };
}
