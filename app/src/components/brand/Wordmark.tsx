/** The d20 mark (same geometry as docs/assets/logo.svg, without the tile) next to the name. */
export function DieMark({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg viewBox="80 60 352 392" className={className} aria-hidden>
      <g strokeLinejoin="round" strokeLinecap="round">
        <polygon points="256,80 408,168 408,344 256,432 104,344 104,168" fill="#1A2029" stroke="#3FB6A8" strokeWidth="14" />
        <polygon points="256,162 408,168 256,80" fill="#3FB6A8" fillOpacity="0.2" />
        <polygon points="256,162 343,312 169,312" fill="#BFEFE7" stroke="#3FB6A8" strokeWidth="14" />
        <g fill="none" stroke="#3FB6A8" strokeWidth="12">
          <line x1="256" y1="162" x2="256" y2="80" />
          <line x1="256" y1="162" x2="104" y2="168" />
          <line x1="256" y1="162" x2="408" y2="168" />
          <line x1="343" y1="312" x2="408" y2="168" />
          <line x1="343" y1="312" x2="408" y2="344" />
          <line x1="343" y1="312" x2="256" y2="432" />
          <line x1="169" y1="312" x2="104" y2="168" />
          <line x1="169" y1="312" x2="104" y2="344" />
          <line x1="169" y1="312" x2="256" y2="432" />
        </g>
      </g>
    </svg>
  );
}

export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 font-display text-section font-bold tracking-tight ${className}`.trim()}>
      <DieMark />
      D&amp;D VTT
    </span>
  );
}
