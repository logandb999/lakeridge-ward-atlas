import type { Property, UnknownMember } from '../types';
import { normalizeStreet, parseAddressQuery } from './addressMatching.js';
import { hasMapLocation } from './propertyLocations.js';
import { RESIDENCY_STATUSES } from './unknownMemberStatus.js';

export function isUnknownMember(value: unknown): value is UnknownMember {
  if (!value || typeof value !== 'object') return false;
  const row = value as UnknownMember;
  return Number.isSafeInteger(row.sourceRow) && row.sourceRow >= 2 &&
    typeof row.confirmed === 'boolean' && typeof row.name === 'string' && !!row.name.trim() &&
    ['name', 'address', 'email', 'phone', 'notes', 'assignedTo'].every(key => typeof row[key] === 'string' && row[key].length <= 10000) &&
    (row.residencyStatus === undefined || (typeof row.residencyStatus === 'string' && Object.hasOwn(RESIDENCY_STATUSES, row.residencyStatus))) &&
    (row.updatedAt === undefined || (typeof row.updatedAt === 'string' && Number.isFinite(Date.parse(row.updatedAt)))) &&
    (row.updatedBy === undefined || (typeof row.updatedBy === 'string' && row.updatedBy.length <= 300));
}

export function parseUnknownMembers(rows: unknown[][]): UnknownMember[] {
  if (rows[0]?.[0] !== 'Name' || rows[0]?.[4] !== 'Confirmed?') throw new Error('Unexpected Unknown Members headers.');
  return rows.slice(1).flatMap((row, index) => {
    if (!row.some(value => value !== null && value !== '')) return [];
    if (!['TRUE', 'FALSE'].includes(String(row[4]).toUpperCase())) throw new Error('Invalid source confirmation value.');
    const value = (column: number) => String(row[column] ?? '').trim();
    const member: UnknownMember = { sourceRow: index + 2, name: value(0), address: value(1), email: value(2), phone: value(3),
      confirmed: value(4).toUpperCase() === 'TRUE', notes: value(5), assignedTo: value(6) };
    if (!isUnknownMember(member)) throw new Error('Invalid Unknown Members row.');
    return [member];
  });
}

const words = (name: string): string[] => Array.from(name.normalize('NFKC').toLowerCase().replace(/['’]/g, '').match(/[\p{L}\p{N}]+/gu) ?? []);
function sameBuilding(a: string, b: string): boolean {
  const left = parseAddressQuery(a), right = parseAddressQuery(b);
  return !!left && !!right && left.city === right.city && normalizeStreet(left.street) === normalizeStreet(right.street);
}

// Match people by every source name token, never by an address alone. Ambiguous matches stay separate.
export function planUnknownMembers(existing: Property[], members: UnknownMember[], now = new Date().toISOString()) {
  const properties = structuredClone(existing);
  let linked = 0, added = 0;
  for (const member of members) {
    const saved = properties.filter(p => p.unknownMembers?.some(row => row.sourceRow === member.sourceRow));
    if (saved.length > 1) throw new Error('An Unknown Members source row is linked more than once.');
    // The app owns edits after import. Re-importing a sheet must never overwrite them.
    if (saved.length === 1) { linked++; continue; }
    const tokens = words(member.name);
    const matches = existing.filter(p => (tokens.length >= 2 || (tokens.length === 1 && sameBuilding(member.address, p.address))) && tokens.every(token => words(p.occupantSummary).includes(token)));
    let target = saved[0] ?? (matches.length === 1 ? properties.find(p => p.id === matches[0].id) : undefined);
    if (target) linked++;
    else {
      const id = `unknown-members-row-${member.sourceRow}`;
      if (properties.some(p => p.id === id)) throw new Error('Unknown Members record ID is already used.');
      const building = existing.find(p => sameBuilding(member.address, p.address) && hasMapLocation(p));
      const unit = parseAddressQuery(member.address)?.unit;
      target = { id, address: member.address || 'Address needed', ...(unit ? { unit } : {}), zone: 'Unassigned', parcelNumber: '',
        occupantSummary: member.name, occupantState: 'occupied', tags: [], householdFlags: ['verify_address'],
        wardMembership: { status: 'unknown' }, followUps: [], visitLogs: [], updatedAt: now,
        importIdentity: { source: 'unknown-members-sheet', recordId: String(member.sourceRow) },
        ...(building ? { coordinates: { ...building.coordinates! }, ...(building.location ? { location: {
          source: building.location.source, expiresAt: building.location.expiresAt, status: 'matched_building' as const,
          ...(building.location.placeId ? { placeId: building.location.placeId } : {}),
        } } : {}) } : {}),
      };
      properties.push(target); added++;
    }
    target.unknownMembers = [...(target.unknownMembers ?? []).filter(row => row.sourceRow !== member.sourceRow), structuredClone(member)];
    const flags = new Set(target.householdFlags ?? []);
    if (/do(?:es)?n['’]?t want any contact|do not contact/i.test(member.notes)) flags.add('do_not_contact');
    if (/moved (?:out|to)/i.test(member.notes)) flags.add('reported_moved');
    if (!member.confirmed) flags.add('verify_residency');
    target.householdFlags = [...flags];
  }
  return { properties, linked, added, members: members.length };
}
