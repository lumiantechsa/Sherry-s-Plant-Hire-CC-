export function SignatureImage({ strokes, width, height, className }: { strokes: string; width: number; height: number; className?: string }) {
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={className} role="img" aria-label="Signature" preserveAspectRatio="xMidYMid meet">
      <path d={strokes} fill="none" stroke="#1b1f23" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
