import type { FilterState, Property } from '../types';
import { matchesAffiliation } from './householdAffiliation';
import { householdLabels } from './householdFlags';
import { mapCategory } from './mapCategories';
import { computePropertyStatus } from '../services/storageService';
import { isMyAssignment } from './assignmentFilters';

export const defaultAddressFilters: FilterState = { searchQuery: '', status: 'all', role: 'all', category: 'all', affiliation: 'all', pinMode: 'affiliation', flag: 'all', assignedTo: '' };

export function matchesPropertyFilters(p: Property, f: FilterState) {
  if (!matchesAffiliation(p, f)) return false;
  if (f.status !== 'all' && computePropertyStatus(p) !== f.status) return false;
  if (f.category !== 'all' && mapCategory(p) !== f.category) return false;
  const flag = f.flag ?? 'all';
  if (flag === 'other_ward' && p.wardMembership?.status !== 'other_ward') return false;
  if (flag === 'no_current_member' && p.directoryEvidence?.status !== 'not_listed') return false;
  if (flag === 'directory_review' && p.directoryEvidence?.status !== 'review') return false;
  if (!['all', 'other_ward', 'no_current_member', 'directory_review'].includes(flag) && !p.householdFlags?.some(value => value === flag)) return false;
  if (f.role !== 'all' || f.assignedTo) {
    if (!p.followUps.some(item => item.status === 'pending' && (f.role === 'all' || item.assignedRole === f.role) && (!f.assignedTo || isMyAssignment(item, f.assignedTo)))) return false;
  }
  const terms = f.searchQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const fields = [[p.address, p.unit].filter(Boolean).join(' '), p.occupantSummary, ...p.tags, ...householdLabels(p), ...(p.directoryEvidence?.members ?? []), p.generalNotes, p.accessNotes].filter(Boolean).map(value => value!.toLowerCase());
  return terms.length === 0 || fields.some(field => terms.every(term => field.includes(term)));
}
export function activeFilterCount(f: FilterState) {
  return Number(f.status !== 'all') + Number(f.role !== 'all') + Number(f.category !== 'all') + Number((f.affiliation ?? 'all') !== 'all') + Number((f.flag ?? 'all') !== 'all') + Number(Boolean(f.assignedTo));
}
