'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { CharacterRow } from '@/lib/types';
import {
  ABILITIES,
  SKILLS,
  abilityModifier,
  abilityScoreOf,
  formatModifier,
  initiativeBonus,
  passivePerception,
  savingThrowBonus,
  skillBonus,
  type AbilityKey,
  type Attack,
  type SkillProficiencyLevel,
} from '@/lib/dnd';

type FormState = {
  name: string;
  race: string;
  class: string;
  level: number;
  background: string;
  alignment: string;
  str_score: number;
  dex_score: number;
  con_score: number;
  int_score: number;
  wis_score: number;
  cha_score: number;
  armor_class: number | null;
  initiative_bonus: number;
  speed: number;
  proficiency_bonus: number;
  hit_points_max: number;
  hit_points_current: number;
  hit_points_temp: number;
  hit_dice: string;
  death_save_successes: number;
  death_save_failures: number;
  saving_throw_proficiencies: AbilityKey[];
  skill_proficiencies: Record<string, SkillProficiencyLevel>;
  proficiencies_languages: string;
  attacks: Attack[];
  spellcasting_ability: string;
  spell_save_dc: number | null;
  spell_attack_bonus: number | null;
  spells: string;
  equipment: string;
  features_traits: string;
  personality_traits: string;
  ideals: string;
  bonds: string;
  flaws: string;
};

function toFormState(character: CharacterRow): FormState {
  return {
    name: character.name,
    race: character.race ?? '',
    class: character.class ?? '',
    level: character.level,
    background: character.background ?? '',
    alignment: character.alignment ?? '',
    str_score: character.str_score,
    dex_score: character.dex_score,
    con_score: character.con_score,
    int_score: character.int_score,
    wis_score: character.wis_score,
    cha_score: character.cha_score,
    armor_class: character.armor_class,
    initiative_bonus: character.initiative_bonus,
    speed: character.speed,
    proficiency_bonus: character.proficiency_bonus,
    hit_points_max: character.hit_points_max,
    hit_points_current: character.hit_points_current,
    hit_points_temp: character.hit_points_temp,
    hit_dice: character.hit_dice,
    death_save_successes: character.death_save_successes,
    death_save_failures: character.death_save_failures,
    saving_throw_proficiencies: ((character.saving_throw_proficiencies as unknown as AbilityKey[] | null) ?? []),
    skill_proficiencies: ((character.skill_proficiencies as unknown as Record<string, SkillProficiencyLevel> | null) ?? {}),
    proficiencies_languages: character.proficiencies_languages,
    attacks: ((character.attacks as unknown as Attack[] | null) ?? []),
    spellcasting_ability: character.spellcasting_ability ?? '',
    spell_save_dc: character.spell_save_dc,
    spell_attack_bonus: character.spell_attack_bonus,
    spells: character.spells,
    equipment: character.equipment,
    features_traits: character.features_traits,
    personality_traits: character.personality_traits,
    ideals: character.ideals,
    bonds: character.bonds,
    flaws: character.flaws,
  };
}

const inputClass = 'w-full rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-sm';
const labelClass = 'flex flex-col gap-1 text-xs text-zinc-400';

export function CharacterSheetForm({
  character,
  canDelete,
  isDm,
  players,
}: {
  character: CharacterRow;
  canDelete: boolean;
  isDm: boolean;
  players: { user_id: string; display_name: string }[];
}) {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(() => toFormState(character));
  const [ownerId, setOwnerId] = useState(character.owner_user_id ?? '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  // Fake a CharacterRow-shaped object so the shared dnd.ts helpers (which
  // read straight off the DB row shape) work against live, unsaved edits.
  const preview = {
    ...character,
    ...form,
    saving_throw_proficiencies: form.saving_throw_proficiencies,
    skill_proficiencies: form.skill_proficiencies,
  } as unknown as CharacterRow;

  const toggleSavingThrow = (ability: AbilityKey) => {
    setForm((prev) => {
      const has = prev.saving_throw_proficiencies.includes(ability);
      return {
        ...prev,
        saving_throw_proficiencies: has
          ? prev.saving_throw_proficiencies.filter((a) => a !== ability)
          : [...prev.saving_throw_proficiencies, ability],
      };
    });
  };

  const cycleSkillProficiency = (skillKey: string) => {
    setForm((prev) => {
      const current = prev.skill_proficiencies[skillKey];
      const next = current === undefined ? 'proficient' : current === 'proficient' ? 'expertise' : undefined;
      const map = { ...prev.skill_proficiencies };
      if (next === undefined) delete map[skillKey];
      else map[skillKey] = next;
      return { ...prev, skill_proficiencies: map };
    });
  };

  const updateAttack = (index: number, field: keyof Attack, value: string) => {
    setForm((prev) => ({
      ...prev,
      attacks: prev.attacks.map((a, i) => (i === index ? { ...a, [field]: value } : a)),
    }));
  };
  const addAttack = () => setForm((prev) => ({ ...prev, attacks: [...prev.attacks, { name: '', bonus: '', damage: '' }] }));
  const removeAttack = (index: number) =>
    setForm((prev) => ({ ...prev, attacks: prev.attacks.filter((_, i) => i !== index) }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.name.trim()) {
      setError('Dê um nome ao personagem.');
      return;
    }

    setPending(true);
    const supabase = createClient();
    const { error } = await supabase
      .from('characters')
      .update({
        ...form,
        name: form.name.trim(),
        race: form.race || null,
        class: form.class || null,
        background: form.background || null,
        alignment: form.alignment || null,
        spellcasting_ability: form.spellcasting_ability || null,
        owner_user_id: isDm ? ownerId || null : undefined,
      })
      .eq('id', character.id);
    setPending(false);
    if (error) {
      setError(error.message);
      return;
    }
    router.refresh();
  };

  const handleDelete = async () => {
    if (!confirm(`Apagar a ficha de ${form.name}? Essa ação não pode ser desfeita.`)) return;
    const supabase = createClient();
    await supabase.from('characters').delete().eq('id', character.id);
    router.push(`/campaigns/${character.campaign_id}`);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Header */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <label className={`${labelClass} col-span-2 sm:col-span-1`}>
          Nome
          <input value={form.name} onChange={(e) => set('name', e.target.value)} className={inputClass} />
        </label>
        <label className={labelClass}>
          Raça
          <input value={form.race} onChange={(e) => set('race', e.target.value)} className={inputClass} />
        </label>
        <label className={labelClass}>
          Classe
          <input value={form.class} onChange={(e) => set('class', e.target.value)} className={inputClass} />
        </label>
        <label className={labelClass}>
          Nível
          <input
            type="number"
            min={1}
            max={20}
            value={form.level}
            onChange={(e) => set('level', Number(e.target.value))}
            className={inputClass}
          />
        </label>
        <label className={labelClass}>
          Antecedente
          <input value={form.background} onChange={(e) => set('background', e.target.value)} className={inputClass} />
        </label>
        <label className={labelClass}>
          Alinhamento
          <input value={form.alignment} onChange={(e) => set('alignment', e.target.value)} className={inputClass} />
        </label>
        {isDm && (
          <label className={labelClass}>
            Dono
            <select value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className={inputClass}>
              <option value="">Sem dono (só o Mestre vê)</option>
              {players.map((p) => (
                <option key={p.user_id} value={p.user_id}>
                  {p.display_name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {/* Combat stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className={labelClass}>
          CA
          <input
            type="number"
            value={form.armor_class ?? ''}
            onChange={(e) => set('armor_class', e.target.value ? Number(e.target.value) : null)}
            className={inputClass}
          />
        </label>
        <label className={labelClass}>
          Iniciativa (bônus extra)
          <input
            type="number"
            value={form.initiative_bonus}
            onChange={(e) => set('initiative_bonus', Number(e.target.value))}
            className={inputClass}
          />
          <span className="text-zinc-500">Total: {formatModifier(initiativeBonus(preview))}</span>
        </label>
        <label className={labelClass}>
          Deslocamento
          <input type="number" value={form.speed} onChange={(e) => set('speed', Number(e.target.value))} className={inputClass} />
        </label>
        <label className={labelClass}>
          Bônus de Proficiência
          <input
            type="number"
            value={form.proficiency_bonus}
            onChange={(e) => set('proficiency_bonus', Number(e.target.value))}
            className={inputClass}
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className={labelClass}>
          PV máximos
          <input
            type="number"
            value={form.hit_points_max}
            onChange={(e) => set('hit_points_max', Number(e.target.value))}
            className={inputClass}
          />
        </label>
        <label className={labelClass}>
          PV atuais
          <input
            type="number"
            value={form.hit_points_current}
            onChange={(e) => set('hit_points_current', Number(e.target.value))}
            className={inputClass}
          />
        </label>
        <label className={labelClass}>
          PV temporários
          <input
            type="number"
            value={form.hit_points_temp}
            onChange={(e) => set('hit_points_temp', Number(e.target.value))}
            className={inputClass}
          />
        </label>
        <label className={labelClass}>
          Dados de Vida
          <input
            value={form.hit_dice}
            onChange={(e) => set('hit_dice', e.target.value)}
            placeholder="ex: 3d8"
            className={inputClass}
          />
        </label>
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <div className={labelClass}>
          Salvaguardas contra a morte — sucessos
          <div className="flex gap-2 pt-1">
            {[1, 2, 3].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => set('death_save_successes', form.death_save_successes === n ? n - 1 : n)}
                className={`h-5 w-5 rounded-full border ${form.death_save_successes >= n ? 'border-emerald-500 bg-emerald-500' : 'border-zinc-600'}`}
              />
            ))}
          </div>
        </div>
        <div className={labelClass}>
          Falhas
          <div className="flex gap-2 pt-1">
            {[1, 2, 3].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => set('death_save_failures', form.death_save_failures === n ? n - 1 : n)}
                className={`h-5 w-5 rounded-full border ${form.death_save_failures >= n ? 'border-red-500 bg-red-500' : 'border-zinc-600'}`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Ability scores & saving throws */}
      <div>
        <p className="mb-2 text-sm font-medium text-zinc-300">Atributos e Salvaguardas</p>
        <div className="overflow-hidden rounded-md border border-zinc-800">
          <table className="w-full text-sm">
            <thead className="bg-zinc-900 text-xs text-zinc-500">
              <tr>
                <th className="px-3 py-2 text-left">Atributo</th>
                <th className="px-3 py-2">Valor</th>
                <th className="px-3 py-2">Mod.</th>
                <th className="px-3 py-2">Proficiente</th>
                <th className="px-3 py-2">Salvaguarda</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {ABILITIES.map(({ key, label }) => (
                <tr key={key}>
                  <td className="px-3 py-1.5">{label}</td>
                  <td className="px-3 py-1.5">
                    <input
                      type="number"
                      value={form[`${key}_score` as const]}
                      onChange={(e) => set(`${key}_score` as const, Number(e.target.value))}
                      className="w-16 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-center"
                    />
                  </td>
                  <td className="px-3 py-1.5 text-center text-zinc-400">
                    {formatModifier(abilityModifier(abilityScoreOf(preview, key)))}
                  </td>
                  <td className="px-3 py-1.5 text-center">
                    <input
                      type="checkbox"
                      checked={form.saving_throw_proficiencies.includes(key)}
                      onChange={() => toggleSavingThrow(key)}
                    />
                  </td>
                  <td className="px-3 py-1.5 text-center font-medium">{formatModifier(savingThrowBonus(preview, key))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Skills */}
      <div>
        <p className="mb-2 text-sm font-medium text-zinc-300">
          Perícias
          <span className="ml-2 font-normal text-zinc-500">clique para alternar: nenhuma → proficiente → especialista</span>
        </p>
        <div className="overflow-hidden rounded-md border border-zinc-800">
          <table className="w-full text-sm">
            <tbody className="divide-y divide-zinc-800">
              {SKILLS.map((skill) => {
                const level = form.skill_proficiencies[skill.key];
                return (
                  <tr key={skill.key}>
                    <td className="px-3 py-1.5">
                      <button
                        type="button"
                        onClick={() => cycleSkillProficiency(skill.key)}
                        className={`mr-2 inline-block h-3 w-3 rounded-full border align-middle ${
                          level === 'expertise'
                            ? 'border-amber-400 bg-amber-400'
                            : level === 'proficient'
                              ? 'border-emerald-500 bg-emerald-500'
                              : 'border-zinc-600'
                        }`}
                        title={level ?? 'nenhuma'}
                      />
                      {skill.label} <span className="text-xs text-zinc-500">({skill.ability})</span>
                    </td>
                    <td className="px-3 py-1.5 text-right font-medium">{formatModifier(skillBonus(preview, skill.key))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-zinc-500">Percepção Passiva: {passivePerception(preview)}</p>
      </div>

      <label className={labelClass}>
        Proficiências e Idiomas (armas, armaduras, ferramentas, idiomas)
        <textarea
          value={form.proficiencies_languages}
          onChange={(e) => set('proficiencies_languages', e.target.value)}
          rows={2}
          className={inputClass}
        />
      </label>

      {/* Attacks */}
      <div>
        <p className="mb-2 text-sm font-medium text-zinc-300">Ataques</p>
        <div className="space-y-2">
          {form.attacks.map((attack, i) => (
            <div key={i} className="flex gap-2">
              <input
                value={attack.name}
                onChange={(e) => updateAttack(i, 'name', e.target.value)}
                placeholder="Nome"
                className={`${inputClass} flex-[2]`}
              />
              <input
                value={attack.bonus}
                onChange={(e) => updateAttack(i, 'bonus', e.target.value)}
                placeholder="Bônus (+5)"
                className={`${inputClass} flex-1`}
              />
              <input
                value={attack.damage}
                onChange={(e) => updateAttack(i, 'damage', e.target.value)}
                placeholder="Dano/Tipo"
                className={`${inputClass} flex-1`}
              />
              <button
                type="button"
                onClick={() => removeAttack(i)}
                className="rounded-md border border-zinc-700 px-2 text-zinc-400 hover:text-red-400"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={addAttack}
          className="mt-2 rounded-md bg-zinc-800 px-3 py-1.5 text-sm hover:bg-zinc-700"
        >
          + Adicionar ataque
        </button>
      </div>

      {/* Spellcasting */}
      <div>
        <p className="mb-2 text-sm font-medium text-zinc-300">Conjuração</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <label className={labelClass}>
            Atributo de Conjuração
            <select
              value={form.spellcasting_ability}
              onChange={(e) => set('spellcasting_ability', e.target.value)}
              className={inputClass}
            >
              <option value="">—</option>
              {ABILITIES.map(({ key, label }) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className={labelClass}>
            CD de Resistência
            <input
              type="number"
              value={form.spell_save_dc ?? ''}
              onChange={(e) => set('spell_save_dc', e.target.value ? Number(e.target.value) : null)}
              className={inputClass}
            />
          </label>
          <label className={labelClass}>
            Bônus de Ataque
            <input
              type="number"
              value={form.spell_attack_bonus ?? ''}
              onChange={(e) => set('spell_attack_bonus', e.target.value ? Number(e.target.value) : null)}
              className={inputClass}
            />
          </label>
        </div>
        <label className={`${labelClass} mt-2`}>
          Feitiços conhecidos/preparados
          <textarea value={form.spells} onChange={(e) => set('spells', e.target.value)} rows={4} className={inputClass} />
        </label>
      </div>

      <label className={labelClass}>
        Equipamento
        <textarea value={form.equipment} onChange={(e) => set('equipment', e.target.value)} rows={4} className={inputClass} />
      </label>

      <label className={labelClass}>
        Características e Talentos
        <textarea
          value={form.features_traits}
          onChange={(e) => set('features_traits', e.target.value)}
          rows={4}
          className={inputClass}
        />
      </label>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className={labelClass}>
          Traços de Personalidade
          <textarea
            value={form.personality_traits}
            onChange={(e) => set('personality_traits', e.target.value)}
            rows={3}
            className={inputClass}
          />
        </label>
        <label className={labelClass}>
          Ideais
          <textarea value={form.ideals} onChange={(e) => set('ideals', e.target.value)} rows={3} className={inputClass} />
        </label>
        <label className={labelClass}>
          Vínculos
          <textarea value={form.bonds} onChange={(e) => set('bonds', e.target.value)} rows={3} className={inputClass} />
        </label>
        <label className={labelClass}>
          Fraquezas
          <textarea value={form.flaws} onChange={(e) => set('flaws', e.target.value)} rows={3} className={inputClass} />
        </label>
      </div>

      <div className="flex items-center gap-3 border-t border-zinc-800 pt-4">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-500 disabled:opacity-50"
        >
          {pending ? 'Salvando...' : 'Salvar'}
        </button>
        {canDelete && (
          <button type="button" onClick={handleDelete} className="ml-auto text-sm text-red-400 hover:text-red-300">
            Apagar ficha
          </button>
        )}
        {error && <p className="text-sm text-red-400">{error}</p>}
      </div>
    </form>
  );
}
