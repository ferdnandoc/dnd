'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { CharacterRow } from '@/lib/types';

const ABILITIES = [
  { key: 'str_score', label: 'FOR' },
  { key: 'dex_score', label: 'DES' },
  { key: 'con_score', label: 'CON' },
  { key: 'int_score', label: 'INT' },
  { key: 'wis_score', label: 'SAB' },
  { key: 'cha_score', label: 'CAR' },
] as const;

export function CharacterSheetForm({ character, canDelete }: { character: CharacterRow; canDelete: boolean }) {
  const router = useRouter();
  const [form, setForm] = useState(character);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof CharacterRow>(key: K, value: CharacterRow[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPending(true);
    setError(null);
    const supabase = createClient();
    const { error } = await supabase
      .from('characters')
      .update({
        name: form.name,
        race: form.race,
        class: form.class,
        level: form.level,
        background: form.background,
        alignment: form.alignment,
        str_score: form.str_score,
        dex_score: form.dex_score,
        con_score: form.con_score,
        int_score: form.int_score,
        wis_score: form.wis_score,
        cha_score: form.cha_score,
        armor_class: form.armor_class,
        hit_points_max: form.hit_points_max,
        hit_points_current: form.hit_points_current,
        speed: form.speed,
        proficiency_bonus: form.proficiency_bonus,
        notes: form.notes,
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
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className="col-span-2 flex flex-col gap-1 text-sm sm:col-span-1">
          Nome
          <input
            value={form.name}
            onChange={(e) => set('name', e.target.value)}
            className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Raça
          <input
            value={form.race ?? ''}
            onChange={(e) => set('race', e.target.value)}
            className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Classe
          <input
            value={form.class ?? ''}
            onChange={(e) => set('class', e.target.value)}
            className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Nível
          <input
            type="number"
            min={1}
            max={20}
            value={form.level}
            onChange={(e) => set('level', Number(e.target.value))}
            className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Antecedente
          <input
            value={form.background ?? ''}
            onChange={(e) => set('background', e.target.value)}
            className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Alinhamento
          <input
            value={form.alignment ?? ''}
            onChange={(e) => set('alignment', e.target.value)}
            className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Deslocamento
          <input
            type="number"
            value={form.speed}
            onChange={(e) => set('speed', Number(e.target.value))}
            className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2"
          />
        </label>
      </div>

      <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
        {ABILITIES.map(({ key, label }) => (
          <label key={key} className="flex flex-col items-center gap-1 text-sm">
            {label}
            <input
              type="number"
              value={form[key]}
              onChange={(e) => set(key, Number(e.target.value))}
              className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-2 py-2 text-center"
            />
          </label>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className="flex flex-col gap-1 text-sm">
          CA
          <input
            type="number"
            value={form.armor_class ?? ''}
            onChange={(e) => set('armor_class', e.target.value ? Number(e.target.value) : null)}
            className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          PV atuais
          <input
            type="number"
            value={form.hit_points_current}
            onChange={(e) => set('hit_points_current', Number(e.target.value))}
            className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          PV máximos
          <input
            type="number"
            value={form.hit_points_max}
            onChange={(e) => set('hit_points_max', Number(e.target.value))}
            className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Bônus de proficiência
          <input
            type="number"
            value={form.proficiency_bonus}
            onChange={(e) => set('proficiency_bonus', Number(e.target.value))}
            className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2"
          />
        </label>
      </div>

      <label className="flex flex-col gap-1 text-sm">
        Anotações (perícias, talentos, equipamento, feitiços...)
        <textarea
          value={form.notes}
          onChange={(e) => set('notes', e.target.value)}
          rows={10}
          className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 font-mono text-xs"
        />
      </label>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-500 disabled:opacity-50"
        >
          {pending ? 'Salvando...' : 'Salvar'}
        </button>
        {canDelete && (
          <button
            type="button"
            onClick={handleDelete}
            className="ml-auto text-sm text-red-400 hover:text-red-300"
          >
            Apagar ficha
          </button>
        )}
        {error && <p className="text-sm text-red-400">{error}</p>}
      </div>
    </form>
  );
}
