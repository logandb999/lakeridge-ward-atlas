import type { Property } from '../types';

export const SPANISH_WARD_PIN_COLOR = '#7c3aed';

// Match an explicitly supplied ward affiliation, never a person's name or language.
export function isSpanishWardName(name?: string): boolean {
  const normalized = name?.trim().toLowerCase().replace(/\s+/g, ' ');
  return normalized === 'lakeridge 1st ward (spanish)' || normalized === 'lakeridge 1st ward spanish' || normalized === 'spanish ward';
}

export function hasSpanishWardPin(property: Pick<Property, 'wardMembership'>): boolean {
  return property.wardMembership?.status === 'other_ward' && isSpanishWardName(property.wardMembership.wardName);
}
