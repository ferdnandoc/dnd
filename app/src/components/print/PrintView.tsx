'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { selectClasses } from '@/components/ui/styles';
import type { PrintSheet } from '@/lib/print/sheetPrint';
import { SheetPaper } from './SheetPaper';

type Paper = 'a4' | 'letter';
const STORAGE_KEY = 'print-paper';

/**
 * The print route: a toolbar (hidden on paper) and the sheet. "Print or save as PDF" opens the
 * browser's own print dialog, where "Save as PDF" is a destination. The paper size is a
 * per-viewer convenience, remembered in localStorage when it is available.
 */
export function PrintView({ sheet, backHref, backLabel }: { sheet: PrintSheet; backHref: string; backLabel: string }) {
  const [paper, setPaper] = useState<Paper>('a4');

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'a4' || saved === 'letter') setPaper(saved);
    } catch {
      // Storage can be blocked (private window): the default stays.
    }
  }, []);

  // The browser names the saved PDF after the page title.
  useEffect(() => {
    const before = document.title;
    document.title = `${sheet.name} - character sheet`;
    return () => {
      document.title = before;
    };
  }, [sheet.name]);

  const choose = (value: string) => {
    const next: Paper = value === 'letter' ? 'letter' : 'a4';
    setPaper(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Not remembered, still works.
    }
  };

  return (
    <div className={`print-root min-h-screen bg-fog px-4 pb-10 ${paper === 'letter' ? 'print-letter' : 'print-a4'}`}>
      <style>{`@page { size: ${paper === 'letter' ? 'letter' : 'A4'}; margin: 10mm; }`}</style>
      <div className="print-toolbar no-print -mx-4 mb-6 border-b border-line bg-ink px-4 py-3">
        <div className="mx-auto flex max-w-5xl flex-wrap items-end gap-x-4 gap-y-2">
          <Link href={backHref} className="inline-flex min-h-11 items-center text-aux text-mist hover:text-bone">
            {backLabel}
          </Link>
          <div className="ml-auto flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="paper-size" className="mb-1 block text-aux font-semibold text-bone">
                Paper size
              </label>
              <select id="paper-size" value={paper} onChange={(e) => choose(e.target.value)} className={`${selectClasses} w-40`}>
                <option value="a4">A4</option>
                <option value="letter">US Letter</option>
              </select>
            </div>
            <Button onClick={() => window.print()}>Print or save as PDF</Button>
          </div>
        </div>
        <p className="mx-auto mt-2 max-w-5xl text-aux text-mist">
          In the print dialog choose &quot;Save as PDF&quot; as the destination to get a file. Turn off headers and footers for a clean page.
        </p>
      </div>
      <SheetPaper sheet={sheet} />
    </div>
  );
}
