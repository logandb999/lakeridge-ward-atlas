import type { HouseholdFlag, Property } from '../types/index';
import { hasUnverifiedMembers } from './unknownMemberStatus.js';

export const HOUSEHOLD_FLAGS: Record<HouseholdFlag, string> = {
  do_not_contact: 'Do not contact',
  outside_ward: 'Outside ward boundaries',
  verify_residency: 'Residency verification needed',
  apartment_needed: 'Apartment number needed',
  verify_address: 'Address verification needed',
  verify_boundary: 'Ward boundary needs review',
  shared_address: 'Verify current occupants at shared address',
  reported_moved: 'Reported moved — verify occupancy',
};

export function householdLabels(property: Property): string[] {
  const labels = Object.entries(HOUSEHOLD_FLAGS)
    .filter(([flag]) => property.householdFlags?.includes(flag as HouseholdFlag)).map(([, label]) => label);
  const evidence = property.directoryEvidence;
  if(evidence?.status === 'not_listed') labels.push('No member listed — check current occupants');
  if(evidence?.status === 'review') labels.push('Directory change — verify household');
  if(evidence?.status === 'listed') labels.push(`Listed in directory (${evidence.date})`);
  if (hasUnverifiedMembers(property)) labels.push('Unknown members');
  if (property.location && (!property.coordinates || Date.parse(property.location.expiresAt) <= Date.now())) labels.push('Map location needs refresh');
  if (property.wardMembership?.status === 'other_ward') {
    labels.push(`Member of another ward${property.wardMembership.wardName ? `: ${property.wardMembership.wardName}` : ''}`);
  }
  if (property.wardMembership?.status === 'our_ward' && evidence?.status !== 'not_listed' && evidence?.status !== 'review' && !property.householdFlags?.includes('reported_moved')) labels.push('Member of our ward');
  if (property.wardMembership?.status === 'non_member') labels.push('Non-member (confirmed)');
  if (!property.wardMembership || property.wardMembership.status === 'unknown') labels.push('Affiliation unknown');
  return labels;
}
