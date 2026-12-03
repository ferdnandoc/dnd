import Link from 'next/link';
import { Notice } from '@/components/ui/Notice';
import { CopyButton } from '@/components/ui/CopyButton';
import { type MissingItem, type MissingReport, describeUses, formatMissingList, groupByKind, kindHeading } from '@/lib/adventures/compendiumRefs';

function Group({ items, idPrefix }: { items: MissingItem[]; idPrefix: string }) {
  return (
    <div className="space-y-4">
      {groupByKind(items).map((g) => {
        const id = `${idPrefix}-${g.kind}`;
        return (
          <div key={g.kind} className="space-y-1">
            <h4 id={id} className="text-aux font-semibold">
              {kindHeading(g.kind)} ({g.items.length})
            </h4>
            <ul aria-labelledby={id} className="divide-y divide-line">
              {g.items.map((i) => (
                <li key={i.slug} className="py-2 first:pt-1 last:pb-0">
                  <code className="num text-bone">{i.slug}</code>
                  <p className="text-aux text-mist">Used in: {describeUses(i.uses)}</p>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Shows every compendium slug the package references that this game master cannot use, grouped by
 * category with where each is used. Installing is never blocked by this: the database only warns.
 */
export function MissingCompendiumReport({ report }: { report: MissingReport }) {
  if (report.total === 0) return null;
  const nothing = report.missing.length === 0 && report.notLinked.length === 0;
  if (nothing) {
    return (
      <Notice tone="success" data-testid="missing-report-ok">
        Everything this adventure uses from the compendium is there ({report.total} {report.total === 1 ? 'entry' : 'entries'} checked:
        monsters, spells, items and other entries).
      </Notice>
    );
  }
  return (
    <section className="space-y-4 panel p-4" aria-labelledby="missing-heading" data-testid="missing-report">
      <div className="space-y-1">
        <h2 id="missing-heading" className="text-section">
          What is missing from the compendium ({report.missing.length + report.notLinked.length} of {report.total})
        </h2>
        <p className="max-w-measure text-aux text-mist">
          The adventure still installs: the database only warns about these and never refuses the package for them. A token whose monster
          is missing keeps its slug and gets its sheet when the monster is imported; Book links to missing entries show as plain text.
          Checked against what you can read in the compendium.
        </p>
      </div>

      {report.missing.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-aux font-semibold">Not in the compendium ({report.missing.length})</h3>
            <CopyButton label="Copy list" copiedLabel="Copied" getText={() => formatMissingList(report.missing)} />
          </div>
          <p className="max-w-measure text-aux text-mist">
            The copied list has one slug per line under each category. Fix these slugs in your file, or import the content, then choose the
            file again.
          </p>
          <Group items={report.missing} idPrefix="missing" />
        </div>
      )}

      {report.notLinked.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-aux font-semibold">In a pack not linked to this campaign ({report.notLinked.length})</h3>
          <p className="max-w-measure text-aux text-mist">
            These exist, but their pack is private or not linked here. A monster token is installed without its sheet. Link the pack in{' '}
            <Link href="/admin/compendium" className="underline underline-offset-2">
              the compendium admin
            </Link>{' '}
            first if you can.
          </p>
          <Group items={report.notLinked} idPrefix="notlinked" />
        </div>
      )}

      {report.unchecked.length > 0 && <p className="text-aux text-mist">Not checked: {report.unchecked.join(', ')}.</p>}
    </section>
  );
}
