'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ConfirmInline } from '@/components/ui/ConfirmInline';
import type { TokenRow } from '@/lib/types';
import { describeMove, moveShortcut, currentRequest, type MoveRequestRow } from '@/lib/moveRequests';

/**
 * Game master only. The right half of the single map bar (MapControlBar owns the box and the anchor of the
 * dropdown list). The bar never changes height, so the map does not jump when a
 * request arrives): the setting for this map, the request that A and D act on, and a list for the rest.
 * Keyboard: A approves, D declines, Shift+A approves all; they do nothing while typing in a field.
 */
export function MoveApprovalBar({
  required,
  saving,
  onSetRequired,
  requests,
  tokens,
  busy,
  chosenId,
  onChoose,
  onApprove,
  onDecline,
  onApproveAll,
  error,
}: {
  required: boolean;
  saving: boolean;
  onSetRequired: (next: boolean) => void;
  /** Requests the game master can act on, oldest first (the numbers on the ghosts). */
  requests: readonly MoveRequestRow[];
  tokens: readonly TokenRow[];
  busy: ReadonlySet<string>;
  chosenId: string | null;
  onChoose: (id: string | null) => void;
  onApprove: (id: string) => void;
  onDecline: (id: string) => void;
  onApproveAll: (ids: string[]) => void;
  error: string | null;
}) {
  const [listOpen, setListOpen] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);
  const label = (r: MoveRequestRow) => tokens.find((t) => t.id === r.token_id)?.label ?? 'A token';
  const current = currentRequest(requests, chosenId);
  const handlers = useRef({ current, requests, onApprove, onDecline, onApproveAll });
  handlers.current = { current, requests, onApprove, onDecline, onApproveAll };
  const hasRequests = requests.length > 0;

  useEffect(() => {
    if (!hasRequests) return;
    const onKey = (e: KeyboardEvent) => {
      const action = moveShortcut({
        key: e.key,
        shiftKey: e.shiftKey,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
        target: e.target as HTMLElement | null,
      });
      if (!action) return;
      const h = handlers.current;
      if (action === 'approveAll') {
        e.preventDefault();
        h.onApproveAll(h.requests.map((r) => r.id));
      } else if (h.current) {
        e.preventDefault();
        if (action === 'approve') h.onApprove(h.current.id);
        else h.onDecline(h.current.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hasRequests]);

  useEffect(() => {
    if (!hasRequests) setListOpen(false);
  }, [hasRequests]);

  const index = current ? requests.findIndex((r) => r.id === current.id) + 1 : 0;

  return (
    <div className="contents" data-testid="move-approval-bar">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
        {confirmOff ? (
          <ConfirmInline
            className="basis-full"
            message={`Turn off approval? ${requests.length} pending ${requests.length === 1 ? 'request is' : 'requests are'} dropped and players move freely.`}
            confirmLabel="Turn off approval"
            confirmVariant="secondary"
            onConfirm={() => {
              setConfirmOff(false);
              onSetRequired(false);
            }}
            onCancel={() => setConfirmOff(false)}
          />
        ) : (
          <>
            <p className="min-w-0 basis-40 text-aux text-mist" role="status" data-testid="move-approval-status">
              {required ? 'Moves need approval.' : 'Players move freely.'}
            </p>
            {required && current && (
              <div className="flex min-w-0 flex-1 basis-72 flex-wrap items-center gap-2">
                <p className="min-w-0 text-aux text-bone" data-testid="move-current">
                  <span className="num font-semibold">{index}</span>{' '}
                  <span className="font-semibold">{label(current)}</span> {describeMove(current)}
                  
                </p>
                <Button size="sm" loading={busy.has(current.id)} onClick={() => onApprove(current.id)} aria-keyshortcuts="A" title="Approve (A)">
                  Approve
                </Button>
                <Button size="sm" variant="secondary" disabled={busy.has(current.id)} onClick={() => onDecline(current.id)} aria-keyshortcuts="D" title="Decline (D)">
                  Decline
                </Button>
                {requests.length > 1 && (
                  <Button size="sm" variant="secondary" aria-expanded={listOpen} onClick={() => setListOpen((o) => !o)}>
                    {listOpen ? 'Hide list' : `All ${requests.length}`}
                  </Button>
                )}
              </div>
            )}
            <Button
              variant="secondary"
              size="sm"
              loading={saving}
              aria-pressed={required}
              onClick={() => (required && hasRequests ? setConfirmOff(true) : onSetRequired(!required))}
              className="ml-auto"
            >
              {saving ? 'Saving...' : required ? 'Turn off approval' : 'Require approval'}
            </Button>
          </>
        )}
        {error && (
          <p role="alert" className="basis-full text-aux text-danger-soft">
            {error}
          </p>
        )}
      </div>
      {listOpen && hasRequests && (
        <ul
          className="absolute inset-x-0 top-full z-30 mt-1 max-h-64 space-y-1 overflow-y-auto panel p-2 shadow-lg"
          aria-label="Move requests"
          data-testid="move-list"
        >
          <li className="flex items-center gap-2 px-2 pb-1">
            <span className="min-w-0 flex-1 text-aux text-mist">A approves, D declines the highlighted one. Shift+A approves all.</span>
            <Button size="sm" variant="secondary" onClick={() => onApproveAll(requests.map((r) => r.id))} aria-keyshortcuts="Shift+A">
              Approve all ({requests.length})
            </Button>
          </li>
          {requests.map((r, i) => (
            <li
              key={r.id}
              onMouseEnter={() => onChoose(r.id)}
              onMouseLeave={() => onChoose(null)}
              className={`flex flex-wrap items-center gap-2 rounded px-2 py-1 ${r.id === current?.id ? 'bg-slate-hover ring-1 ring-inset ring-teal/40' : ''}`}
            >
              <span className="num w-5 text-aux font-semibold text-teal">{i + 1}</span>
              <span className="min-w-0 flex-1 text-aux text-bone">
                <span className="font-semibold">{label(r)}</span> {describeMove(r)}
              </span>
              <Button size="sm" loading={busy.has(r.id)} onClick={() => onApprove(r.id)}>
                Approve
              </Button>
              <Button size="sm" variant="secondary" disabled={busy.has(r.id)} onClick={() => onDecline(r.id)}>
                Decline
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
