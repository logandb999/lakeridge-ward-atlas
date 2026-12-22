import type { MapCategory, Property } from '../types';
import { computePropertyStatus, getStatusTheme } from '../services/storageService';
import { hasUnverifiedMembers } from './unknownMemberStatus';

export const MAP_CATEGORIES: { id: MapCategory; label: string; color: string }[] = [
  { id: 'no_current_member', label: 'No member listed — check occupants', color: '#0e7490' },
  { id: 'unknown_members', label: 'Unknown members', color: '#9333ea' },
  { id: 'verify_address', label: 'Address verification needed', color: '#db2777' },
  { id: 'overdue', label: 'Overdue Follow-Up', color: '#e11d48' },
  { id: 'due_soon', label: 'Due This Week (Next 7 days)', color: '#d97706' },
  { id: 'scheduled', label: 'Scheduled Future Visit', color: '#0284c7' },
  { id: 'completed', label: 'All Tasks Completed', color: '#059669' },
  { id: 'no_action', label: 'No Follow-Up Scheduled', color: '#64748b' },
];

// One category determines the pin color and legend filter. Follow-up status stays independent.
export function mapCategory(property: Property): MapCategory {
  if (property.directoryEvidence?.status === 'not_listed') return 'no_current_member';
  if (hasUnverifiedMembers(property)) return 'unknown_members';
  if (property.householdFlags?.includes('verify_address')) return 'verify_address';
  return computePropertyStatus(property);
}

export function mapCategoryTheme(property: Property) {
  const category = MAP_CATEGORIES.find(item => item.id === mapCategory(property))!;
  const theme = getStatusTheme(computePropertyStatus(property));
  if (category.id === 'no_current_member') return { ...theme, markerBg: category.color, markerRing: '#cffafe', label: category.label, badgeBg: 'bg-cyan-50 text-cyan-900 border-cyan-200 dark:bg-cyan-950 dark:text-cyan-200' };
  if (category.id === 'unknown_members') return { ...theme, markerBg: category.color, markerRing: '#f3e8ff', label: category.label,
    badgeBg: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-900' };
  if (category.id === 'verify_address') return { ...theme, markerBg: category.color, markerRing: '#fce7f3', label: category.label,
    badgeBg: 'bg-pink-50 text-pink-700 border-pink-200 dark:bg-pink-950/40 dark:text-pink-300 dark:border-pink-900' };
  return { ...theme, markerBg: category.color, label: category.label };
}
