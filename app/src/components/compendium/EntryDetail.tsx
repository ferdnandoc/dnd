'use client';

import type { ReactNode, Ref } from 'react';
import '@/lib/compendium/schemas/all';
import type {
  CompendiumItemRow,
  CompendiumMonsterRow,
  CompendiumPackRow,
  CompendiumSpellRow,
} from '@/lib/compendium';
import {
  EDITION_LABEL,
  KIND_LABEL,
  SRD_ATTRIBUTION,
  SRD_PACK_ID,
  type CompendiumKind,
  type Edition,
  type EntryCategory,
} from '@/lib/compendium/kinds';
import { entryImageUrl } from '@/lib/compendium/entryImage';
import { SCHEMAS, parseEntryData } from '@/lib/compendium/registry';
import { ClassDetail } from './details/ClassDetail';
import { DeckDetail } from './details/DeckDetail';
import { GenericDetail } from './details/GenericDetail';
import { ItemDetail } from './details/ItemDetail';
import { MonsterDetail } from './details/MonsterDetail';
import { SpellDetail } from './details/SpellDetail';
import { TableDetail } from './details/TableDetail';
import type { DetailProps } from './details/shared';

type Row = Record<string, unknown>;

function text(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

export function EntryDetail({
  kind,
  row,
  pack,
  isAdmin,
  compact = false,
  actions,
  headingRef,
  onLink,
  onOpen,
}: {
  kind: CompendiumKind;
  row: Row;
  pack?: Pick<CompendiumPackRow, 'id' | 'name'> | null;
  isAdmin: boolean;
  /** Smaller type for the side panel of the map. */
  compact?: boolean;
  actions?: ReactNode;
  headingRef?: Ref<HTMLHeadingElement>;
} & DetailProps) {
  const typed = kind === 'monster' || kind === 'spell' || kind === 'item';
  // A generic entry whose category has a schema must pass it; one without a schema yet is shown as it is.
  const invalid = !typed && SCHEMAS[kind] !== undefined && parseEntryData(kind as EntryCategory, row.data) === null;
  const edition = text(row.edition) as Edition;
  const packId = text(row.pack_id);
  const isSrd = (pack?.id ?? packId) === SRD_PACK_ID;
  const namePt = text(row.name_pt);
  const summary = text(row.summary);
  const img = entryImageUrl(kind, text(row.slug));
  const imgSize = compact ? 80 : 112;

  let body: ReactNode;
  if (invalid) {
    body = (
      <div role="alert" className="space-y-2 text-sm">
        <p className="text-amber-300">This entry has invalid data.</p>
        {isAdmin && (
          <pre className="max-h-80 overflow-auto rounded-md border border-zinc-800 bg-zinc-900 p-2 text-xs text-zinc-300">
            {JSON.stringify(row.data, null, 2)}
          </pre>
        )}
      </div>
    );
  } else if (kind === 'monster') {
    body = <MonsterDetail monster={row as unknown as CompendiumMonsterRow} onLink={onLink} onOpen={onOpen} />;
  } else if (kind === 'spell') {
    body = <SpellDetail spell={row as unknown as CompendiumSpellRow} onLink={onLink} onOpen={onOpen} />;
  } else if (kind === 'item') {
    body = <ItemDetail item={row as unknown as CompendiumItemRow} onLink={onLink} onOpen={onOpen} />;
  } else if (kind === 'class') {
    body = (
      <ClassDetail slug={text(row.slug)} data={row.data} descriptionMd={text(row.description_md)} onLink={onLink} onOpen={onOpen} />
    );
  } else if (kind === 'table') {
    body = <TableDetail data={row.data} descriptionMd={text(row.description_md)} onLink={onLink} onOpen={onOpen} />;
  } else if (kind === 'deck') {
    body = <DeckDetail data={row.data} descriptionMd={text(row.description_md)} onLink={onLink} onOpen={onOpen} />;
  } else {
    body = (
      <GenericDetail
        category={kind as EntryCategory}
        data={row.data}
        descriptionMd={text(row.description_md)}
        onLink={onLink}
        onOpen={onOpen}
      />
    );
  }

  return (
    <article className="min-w-0" aria-labelledby="entry-title">
      <header className="mb-3 border-b border-zinc-800 pb-3">
        <div className="flex flex-wrap items-start gap-3">
          {img && (
            <img
              src={img}
              alt={`Token of ${text(row.name)}`}
              width={imgSize}
              height={imgSize}
              loading="lazy"
              className="shrink-0 rounded-full bg-zinc-900 object-cover"
              style={{ width: imgSize, height: imgSize }}
            />
          )}
          <div className="min-w-0 flex-1">
            <h2
              id="entry-title"
              ref={headingRef}
              tabIndex={-1}
              className={`break-words font-semibold text-zinc-50 ${compact ? 'text-base' : 'text-xl'}`}
            >
              {text(row.name)}
            </h2>
            {namePt && <p className="text-sm italic text-zinc-400">{namePt}</p>}
          </div>
          {actions && <div className="ml-auto flex shrink-0 flex-wrap gap-2">{actions}</div>}
        </div>
        <p className="mt-1 text-xs text-zinc-400">
          {[KIND_LABEL[kind], EDITION_LABEL[edition] ?? null, pack?.name ?? null].filter(Boolean).join(' - ')}
        </p>
        {summary && <p className="mt-2 text-sm text-zinc-300">{summary}</p>}
      </header>
      {body}
      {isSrd && <p className="mt-4 break-words border-t border-zinc-800 pt-2 text-[11px] leading-snug text-zinc-400">{SRD_ATTRIBUTION}</p>}
    </article>
  );
}
