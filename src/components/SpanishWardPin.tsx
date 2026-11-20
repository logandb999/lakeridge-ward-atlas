import { SPANISH_WARD_PIN_COLOR } from '../lib/wardPins';

export function SpanishWardPin({ size = 32, selected = false, statusColor, label = 'Spanish ward household', x, y }: {
  size?: number; selected?: boolean; statusColor?: string; label?: string; x?: number; y?: number;
}) {
  return <svg x={x} y={y} width={size} height={size} viewBox="0 0 40 40" role="img" aria-label={label} className="block overflow-visible drop-shadow-md">
    <title>{label}</title>
    {selected && <path d="M20 3 37 20 20 37 3 20Z" fill="none" stroke="#2563eb" strokeWidth="7" />}
    <path d="M20 3 37 20 20 37 3 20Z" fill={SPANISH_WARD_PIN_COLOR} stroke="#ffffff" strokeWidth="2.5" strokeLinejoin="round" />
    <path d="m12 20 8-7 8 7m-13-2v9h10v-9m-7 9v-6h4v6" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    {statusColor && <circle cx="32" cy="32" r="5.5" fill={statusColor} stroke="#ffffff" strokeWidth="2" />}
  </svg>;
}
