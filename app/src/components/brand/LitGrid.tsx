/**
 * The login hero: a battle map in fog with a giant d20 revealed in the middle.
 * Pure SVG, drawn on the server. Lit cells are the cells whose center falls inside the die's
 * silhouette; a looser ring around it is "remembered" (dim). Lit cells fade in from the center
 * outward once on load (`.lit-cell`, off under prefers-reduced-motion).
 */
const CELLS = 20;
const CELL = 32;
const SIZE = CELLS * CELL;
const C = SIZE / 2;

// Hexagon of the logo (radius 176 on a 512 tile) scaled to the grid.
const R = 7.4 * CELL;
const HEX = [
  [0, -1],
  [0.8636, -0.5],
  [0.8636, 0.5],
  [0, 1],
  [-0.8636, 0.5],
  [-0.8636, -0.5],
].map(([x, y]) => [C + x * R, C + y * R] as const);

function inside(px: number, py: number, scale: number): boolean {
  const pts = HEX.map(([x, y]) => [C + (x - C) * scale, C + (y - C) * scale] as const);
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

type Cell = { x: number; y: number; o: number; delay: number };

function buildCells(): Cell[] {
  const cells: Cell[] = [];
  for (let row = 0; row < CELLS; row++) {
    for (let col = 0; col < CELLS; col++) {
      const x = col * CELL;
      const y = row * CELL;
      const cx = x + CELL / 2;
      const cy = y + CELL / 2;
      const dist = Math.hypot(cx - C, cy - C) / (CELL * 10);
      if (inside(cx, cy, 1)) {
        cells.push({ x, y, o: Math.max(0.1, 0.34 - dist * 0.3), delay: Math.round(dist * 700) });
      } else if (inside(cx, cy, 1.32)) {
        cells.push({ x, y, o: 0.05, delay: 450 + Math.round(dist * 500) });
      }
    }
  }
  return cells;
}

const CELL_LIST = buildCells();

// Three tokens standing on the map, so it reads as a table and not as a pattern.
const TOKENS = [
  { cx: 3.5, cy: 14.5, fill: '#6F9BFF', letter: 'K' },
  { cx: 5.5, cy: 16.5, fill: '#A98BF2', letter: 'M' },
  { cx: 15.5, cy: 3.5, fill: '#8FBF7A', letter: 'R' },
];

export function LitGrid({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden
      className={className}
      style={{
        WebkitMaskImage: 'radial-gradient(circle at 50% 50%, #000 38%, transparent 72%)',
        maskImage: 'radial-gradient(circle at 50% 50%, #000 38%, transparent 72%)',
      }}
    >
      <g stroke="#3FB6A8" strokeOpacity="0.14" strokeWidth="1" shapeRendering="crispEdges">
        {Array.from({ length: CELLS + 1 }, (_, i) => (
          <g key={i}>
            <line x1={i * CELL} y1={0} x2={i * CELL} y2={SIZE} />
            <line x1={0} y1={i * CELL} x2={SIZE} y2={i * CELL} />
          </g>
        ))}
      </g>

      <g fill="#3FB6A8">
        {CELL_LIST.map((c) => (
          <rect
            key={`${c.x}-${c.y}`}
            x={c.x + 1}
            y={c.y + 1}
            width={CELL - 2}
            height={CELL - 2}
            className="lit-cell"
            style={{ ['--o' as string]: c.o, animationDelay: `${c.delay}ms` }}
          />
        ))}
      </g>

      <g strokeLinejoin="round" strokeLinecap="round" fill="none" stroke="#3FB6A8" strokeWidth="3" strokeOpacity="0.9">
        <polygon points={HEX.map(([x, y]) => `${x},${y}`).join(' ')} />
        {/* the lit face and the edges around it, same construction as the logo */}
        <polygon
          points={`${C},${C - R * 0.54} ${C + R * 0.49},${C + R * 0.3} ${C - R * 0.49},${C + R * 0.3}`}
          fill="#BFEFE7"
          fillOpacity="0.92"
        />
        <g strokeWidth="2.5" strokeOpacity="0.75">
          <line x1={C} y1={C - R * 0.54} x2={C} y2={C - R} />
          <line x1={C} y1={C - R * 0.54} x2={C - R * 0.8636} y2={C - R * 0.5} />
          <line x1={C} y1={C - R * 0.54} x2={C + R * 0.8636} y2={C - R * 0.5} />
          <line x1={C + R * 0.49} y1={C + R * 0.3} x2={C + R * 0.8636} y2={C - R * 0.5} />
          <line x1={C + R * 0.49} y1={C + R * 0.3} x2={C + R * 0.8636} y2={C + R * 0.5} />
          <line x1={C + R * 0.49} y1={C + R * 0.3} x2={C} y2={C + R} />
          <line x1={C - R * 0.49} y1={C + R * 0.3} x2={C - R * 0.8636} y2={C - R * 0.5} />
          <line x1={C - R * 0.49} y1={C + R * 0.3} x2={C - R * 0.8636} y2={C + R * 0.5} />
          <line x1={C - R * 0.49} y1={C + R * 0.3} x2={C} y2={C + R} />
        </g>
      </g>

      {TOKENS.map((t) => (
        <g key={t.letter}>
          <circle cx={t.cx * CELL} cy={t.cy * CELL} r={CELL * 0.4} fill={t.fill} stroke="#0F1318" strokeWidth="2" />
          <text
            x={t.cx * CELL}
            y={t.cy * CELL + 5}
            textAnchor="middle"
            fontSize="14"
            fontWeight="700"
            fill="#0F1318"
            fontFamily="var(--font-display), sans-serif"
          >
            {t.letter}
          </text>
        </g>
      ))}
    </svg>
  );
}
