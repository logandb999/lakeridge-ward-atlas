import type { Property } from '../types';
import { buildingKey } from './mapLabels';
import { normalizeStreet, parseAddressQuery } from './addressMatching';

const unitLabel = (p: Property) => normalizeStreet(p.unit || parseAddressQuery(p.address)?.unit || '')
  .replace(/^(?:APT|APARTMENT|UNIT)\s*|^#\s*/, '');

// Use the same building identity as the map's "Multiple households" label.
// Include every household at the building, even when a map filter hides its pin.
export function householdsAtAddress(properties: Property[], selected: Property): Property[] {
  // A shared placeholder such as "Address not provided" is not a shared home.
  if (!/^\d+\b/.test(selected.address.trim())) return [selected];
  const key = buildingKey(selected.address);
  const unique = new Map<string, Property>();
  for (const p of properties) if (buildingKey(p.address) === key) unique.set(p.id, p);
  if (!unique.has(selected.id)) unique.set(selected.id, selected);
  return [...unique.values()].sort((a, b) => unitLabel(a).localeCompare(unitLabel(b), 'en', { numeric: true }) ||
    a.occupantSummary.localeCompare(b.occupantSummary, 'en', { numeric: true }) || a.id.localeCompare(b.id));
}

export function householdSwipeDirection(dx: number, dy: number, elapsedMs: number): -1 | 0 | 1 {
  if (![dx, dy, elapsedMs].every(Number.isFinite) || elapsedMs < 0 || elapsedMs > 700 || Math.abs(dx) < 60 || Math.abs(dx) <= Math.abs(dy) * 1.5) return 0;
  return dx < 0 ? 1 : -1;
}
