import { GlassLayer } from './liquid-glass/glass-layer'

// Tinted glass keeps the live 3D canvas off the glass engine's snapshot path.
export default function HallButton({ children, ...props }) {
  return (
    <button data-glass-host="" {...props}>
      <GlassLayer
        key={String(props['aria-pressed'] ?? props['aria-selected'])}
        material="tinted"
        swell={false}
        flash={0.85}
        pull={false}
      />
      {children}
    </button>
  )
}
