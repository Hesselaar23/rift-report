/** Rift Report mark: a gold-rimmed hexagon with an R whose leg is a teal rift. Same drawing as public/favicon.svg. */
export function Logo({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className={className}>
      <polygon points="32,3 57,17.5 57,46.5 32,61 7,46.5 7,17.5" fill="#141008" stroke="#e8b454" strokeWidth="4" strokeLinejoin="round" />
      <path d="M24 46V18h9c6 0 9 3.5 9 7.5S39 33 33 33h-9" fill="none" stroke="#f4d58a" strokeWidth="6" strokeLinejoin="round" />
      <path d="M33 33l9 13" fill="none" stroke="#3fd6c6" strokeWidth="6" />
    </svg>
  );
}
