import type { Property, ResidencyStatus, UnknownMember, UnknownMemberEdits } from '../types/index';

export const RESIDENCY_STATUSES: Record<ResidencyStatus, string> = {
  needs_verification: 'Needs verification',
  confirmed_here: 'Confirmed here',
  moved: 'Moved',
};

export function residencyStatus(member: UnknownMember): ResidencyStatus {
  return member.residencyStatus ?? 'needs_verification';
}

export function hasUnverifiedMembers(property: Pick<Property, 'unknownMembers'>): boolean {
  return property.unknownMembers?.some(member => residencyStatus(member) === 'needs_verification') ?? false;
}

export function updateUnknownMember(property: Property, sourceRow: number, edits: UnknownMemberEdits, actor: string, now = new Date().toISOString()): Property {
  if (!Object.hasOwn(RESIDENCY_STATUSES, edits.residencyStatus) ||
      !['email', 'phone', 'notes', 'assignedTo'].every(key => typeof edits[key] === 'string' && edits[key].length <= 10000)) {
    throw new Error('Choose a valid residency status and complete the member details.');
  }
  if (!property.unknownMembers?.some(member => member.sourceRow === sourceRow)) throw new Error('This member is no longer on this household. Reload the app.');
  const unknownMembers = property.unknownMembers.map(member => member.sourceRow !== sourceRow ? member : {
    ...member, residencyStatus: edits.residencyStatus, email: edits.email.trim(), phone: edits.phone.trim(),
    notes: edits.notes.trim(), assignedTo: edits.assignedTo.trim(), updatedAt: now, updatedBy: actor,
  });
  const householdFlags = new Set(property.householdFlags ?? []);
  if (hasUnverifiedMembers({ unknownMembers })) householdFlags.add('verify_residency');
  else householdFlags.delete('verify_residency');
  if (edits.residencyStatus === 'moved') householdFlags.add('reported_moved');
  // Residency does not establish ward affiliation, move a shared pin, or remove
  // address-verification and do-not-contact restrictions.
  return { ...property, unknownMembers, householdFlags: [...householdFlags], updatedAt: now };
}
