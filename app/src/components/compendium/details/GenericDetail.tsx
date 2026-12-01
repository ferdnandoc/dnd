'use client';

import { useMemo } from 'react';
import { describeEntry } from '@/lib/compendium/detail';
import type { EntryCategory } from '@/lib/compendium/kinds';
import { CompendiumMarkdown } from '../CompendiumMarkdown';
import { FieldList, Sections, type DetailProps } from './shared';

/** Feat, background, species, language and every category without a view of its own. */
export function GenericDetail({
  category,
  data,
  descriptionMd,
  onLink,
  onOpen,
}: {
  category: EntryCategory;
  data: unknown;
  descriptionMd: string;
} & DetailProps) {
  const view = useMemo(() => describeEntry(category, data), [category, data]);
  return (
    <div className="space-y-3">
      {descriptionMd && <CompendiumMarkdown source={descriptionMd} onLink={onLink} />}
      <FieldList fields={view.fields} onLink={onLink} onOpen={onOpen} />
      <Sections sections={view.sections} onLink={onLink} onOpen={onOpen} />
    </div>
  );
}
