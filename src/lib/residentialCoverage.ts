import { normalizeStreet, parseAddressQuery } from './addressMatching';
import type { Property } from '../types';

export type Coordinate = readonly [number, number];
export interface ResidentialAddress {
  id: string;
  sourceId: string;
  address: string;
  unit: string;
  lat: number;
  lng: number;
  boundaryReview: boolean;
}
export const PUBLIC_ADDRESS_SOURCE = 'utah-sgid-address-points';

// The reference polygon is traced from a screenshot, so proximity to any edge
// always needs review. Never interpret this as an official boundary decision.
export function assessBoundary(point: Coordinate, ring: readonly Coordinate[], marginMeters = 15) {
  if (ring.length < 4 || !ring.every(p => p.length === 2 && p.every(Number.isFinite)) ||
      ring[0][0] !== ring.at(-1)![0] || ring[0][1] !== ring.at(-1)![1] ||
      !point.every(Number.isFinite) || marginMeters < 0 || !Number.isFinite(marginMeters)) throw new Error('Invalid boundary reference.');
  const [lng, lat] = point;
  const xScale = 111320 * Math.cos(lat * Math.PI / 180);
  const yScale = 111320;
  let inside = false;
  let edgeDistanceMeters = Infinity;
  for (let i = 1; i < ring.length; i++) {
    const [x1, y1] = ring[i - 1], [x2, y2] = ring[i];
    if ((y1 > lat) !== (y2 > lat) && lng < (x2 - x1) * (lat - y1) / (y2 - y1) + x1) inside = !inside;
    const ax = (x1 - lng) * xScale, ay = (y1 - lat) * yScale;
    const dx = (x2 - x1) * xScale, dy = (y2 - y1) * yScale;
    const t = dx || dy ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy))) : 0;
    edgeDistanceMeters = Math.min(edgeDistanceMeters, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return { inside, boundaryReview: edgeDistanceMeters <= marginMeters, edgeDistanceMeters };
}

function addressKey(address: string, unit = '') {
  const parsed = parseAddressQuery(address);
  if (!parsed) return null;
  return { building: `${parsed.street}|${parsed.city}`, unit: normalizeStreet(unit || parsed.unit).replace(/^(?:APT|APARTMENT|UNIT)\s*|^#\s*/, '') };
}

// Address inventory fills gaps; it never edits a recorded household or guesses
// affiliation. Unitless existing records suppress placeholders for that building
// until its apartments can be reconciled, avoiding a second pin for a known home.
export function missingResidentialHomes(existing: Property[], inventory: readonly ResidentialAddress[], updatedAt: string): Property[] {
  const identities = new Set(existing.filter(p => p.importIdentity?.source === PUBLIC_ADDRESS_SOURCE).map(p => p.importIdentity!.recordId));
  const buildings = new Map<string, Set<string>>();
  for (const p of existing) {
    const key = addressKey(p.address, p.unit);
    if (!key) continue;
    const units = buildings.get(key.building) ?? new Set<string>();
    units.add(key.unit); buildings.set(key.building, units);
  }
  // Preserve the source address reservation when a leader corrects its address,
  // including duplicate source points for that same unit.
  for (const point of inventory) {
    if (!identities.has(point.sourceId)) continue;
    const key = addressKey(point.address, point.unit);
    if (!key) continue;
    const units = buildings.get(key.building) ?? new Set<string>();
    units.add(key.unit); buildings.set(key.building, units);
  }
  const sourceUnits = new Set(inventory.filter(p => p.unit).map(p => addressKey(p.address)?.building));
  const result: Property[] = [];
  for (const point of inventory) {
    const key = addressKey(point.address, point.unit);
    if (!key || identities.has(point.sourceId) || !Number.isFinite(point.lat) || !Number.isFinite(point.lng)) continue;
    const units = buildings.get(key.building);
    if (units?.has('') || units?.has(key.unit)) continue;
    // A base address with recorded apartments already has a building pin.
    if (!point.unit && (units?.size || sourceUnits.has(key.building))) continue;
    result.push({ id: point.id, address: point.address, unit: point.unit || undefined, zone: 'Unassigned', parcelNumber: '',
      coordinates: { lat: point.lat, lng: point.lng, x: 500, y: 400 }, occupantSummary: '', occupantState: 'unknown',
      tags: [], householdFlags: point.boundaryReview ? ['verify_boundary'] : [], wardMembership: { status: 'unknown' },
      importIdentity: { source: PUBLIC_ADDRESS_SOURCE, recordId: point.sourceId }, followUps: [], visitLogs: [], updatedAt });
    identities.add(point.sourceId);
    const seen = buildings.get(key.building) ?? new Set<string>();
    seen.add(key.unit); buildings.set(key.building, seen);
  }
  return result;
}

export function isPublicAddressProperty(property: Property): boolean {
  return property.importIdentity?.source === PUBLIC_ADDRESS_SOURCE;
}
