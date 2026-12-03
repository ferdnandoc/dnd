'use client';

import type { TokenRow } from '@/lib/types';
import type { MoveRequestRow } from '@/lib/moveRequests';

/**
 * Pending move requests drawn over the board: a dashed circle on the destination and a dashed arrow from
 * the token. The token itself never leaves its real cell. The game master numbers the ghosts like the list
 * in the bar; the player only sees their own (the database sends nobody else's). Teal: everyone involved sees it.
 */
export function MoveGhosts({
  requests,
  tokens,
  cell,
  width,
  height,
  currentId,
  numbered,
}: {
  requests: readonly MoveRequestRow[];
  tokens: readonly TokenRow[];
  cell: { size: number; offsetX: number; offsetY: number };
  width: number;
  height: number;
  currentId: string | null;
  /** The game master sees 1, 2, 3 on the ghosts so they match the list. */
  numbered: boolean;
}) {
  if (requests.length === 0 || width <= 0) return null;
  const byId = new Map(tokens.map((t) => [t.id, t]));
  const centerOf = (col: number, row: number, sizeCells: number) => ({
    x: cell.offsetX + (col + Math.max(sizeCells, 1) / 2) * cell.size,
    y: cell.offsetY + (row + Math.max(sizeCells, 1) / 2) * cell.size,
  });
  return (
    <svg
      className="pointer-events-none absolute inset-0"
      width={width}
      height={height}
      data-testid="move-ghosts"
      aria-hidden
    >
      <defs>
        <marker id="move-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#3FB6A8" />
        </marker>
      </defs>
      {requests.map((r, i) => {
        const t = byId.get(r.token_id);
        if (!t) return null;
        const from = centerOf(r.from_col, r.from_row, t.size_cells);
        const to = centerOf(r.to_col, r.to_row, t.size_cells);
        const radius = Math.max(t.size_cells, 1) * cell.size * 0.42;
        const current = r.id === currentId;
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const len = Math.hypot(dx, dy) || 1;
        // The arrow stops at the edge of the ghost so the head stays visible.
        const end = { x: to.x - (dx / len) * radius, y: to.y - (dy / len) * radius };
        return (
          <g key={r.id} data-testid="move-ghost" data-request-id={r.id} opacity={current || !numbered ? 1 : 0.75}>
            <line
              x1={from.x}
              y1={from.y}
              x2={end.x}
              y2={end.y}
              stroke="#3FB6A8"
              strokeWidth={current ? 4 : 3}
              strokeDasharray="8 6"
              markerEnd="url(#move-arrow)"
            />
            <circle cx={to.x} cy={to.y} r={radius} fill={t.color} fillOpacity={0.35} stroke="#3FB6A8" strokeWidth={current ? 4 : 3} strokeDasharray="6 5" />
            {numbered && (
              <text x={to.x} y={to.y} textAnchor="middle" dominantBaseline="central" fontSize={Math.max(14, cell.size * 0.4)} fontWeight={700} fill="#fff" stroke="#0B0F14" strokeWidth={3} paintOrder="stroke">
                {i + 1}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
