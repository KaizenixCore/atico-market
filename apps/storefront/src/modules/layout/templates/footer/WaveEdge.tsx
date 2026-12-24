// Wavy/zigzag edge SVG component for feature strip ends
const WaveEdge = ({ mirror = false }: { mirror?: boolean }) => (
  <svg
    viewBox="0 0 24 48"
    className={`w-6 h-12 md:w-7 md:h-14 shrink-0`}
    fill="none"
    preserveAspectRatio="none"
    style={{ transform: mirror ? 'scaleX(-1)' : undefined }}
  >
    <path
      d="M0 0 Q6 12 12 24 Q6 36 0 48"
      fill="#151b30"
    />
  </svg>
)

export default WaveEdge
