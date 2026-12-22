import type { FilterState, HouseholdAffiliation, Property } from '../types';
import { hasSpanishWardPin } from './wardPins';

export const HOUSEHOLD_AFFILIATIONS: { id: HouseholdAffiliation; label: string; color: string }[] = [
  { id: 'our_ward', label: 'Our ward', color: '#2563eb' },
  { id: 'spanish_ward', label: 'Spanish ward', color: '#7c3aed' },
  { id: 'other_ward', label: 'Another ward', color: '#0891b2' },
  { id: 'non_member', label: 'Non-member (confirmed)', color: '#c2410c' },
  { id: 'unknown', label: 'Affiliation unknown', color: '#64748b' },
];

// Missing names, language, and absence from a directory never establish affiliation.
export function householdAffiliation(property: Pick<Property, 'wardMembership' | 'directoryEvidence' | 'householdFlags'>): HouseholdAffiliation {
  if (hasSpanishWardPin(property)) return 'spanish_ward';
  if(property.householdFlags?.includes('reported_moved')) return 'unknown';
  if(property.directoryEvidence?.status === 'not_listed' || property.directoryEvidence?.status === 'review') return property.wardMembership?.status === 'other_ward' || property.wardMembership?.status === 'non_member' ? property.wardMembership.status : 'unknown';
  if(property.directoryEvidence?.status === 'listed') return 'our_ward';
  return property.wardMembership?.status ?? 'unknown';
}

export function affiliationTheme(property: Pick<Property, 'wardMembership' | 'directoryEvidence' | 'householdFlags'>) {
  return HOUSEHOLD_AFFILIATIONS.find(item => item.id === householdAffiliation(property))!;
}

export function matchesAffiliation(property: Property, filter: FilterState): boolean {
  return !filter.affiliation || filter.affiliation === 'all' || householdAffiliation(property) === filter.affiliation;
}
