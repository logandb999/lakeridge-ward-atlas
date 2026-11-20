import type { HouseholdReviewRecord } from './householdReview';
import { hasReviewGeocode } from './householdReview';
import { parsePropertyImport } from './propertyImport';
import { isSpanishWardName } from './wardPins';
import type { Property } from '../types';

// This policy is an explicit bulk instruction from the reviewer, not a boundary inference.
export function prepareReviewedHouseholdImport(records: HouseholdReviewRecord[], batchId: string, now = Date.now()) {
  const batch = records.filter(row => row.batchId === batchId);
  if (!batch.length || batch.some(row => !isSpanishWardName(row.sourceWard))) throw new Error('Expected a Spanish ward review batch.');
  const included = batch.filter(row => row.assessment === 'inside' && row.decision === 'include');
  if (batch.some(row => row.assessment === 'inside' && row.decision !== 'include')) throw new Error('An inside household has not been approved.');
  if (!included.length) throw new Error('No approved inside households.');
  const properties: Property[] = included.map(row => {
    const address = row.reviewedAddress ?? row.address;
    const unit = row.reviewedUnit ?? row.unit;
    // A corrected street cannot reuse a geocode for the old street.
    if (address !== row.address || unit !== row.unit) throw new Error('A corrected address needs a fresh location lookup.');
    if (!hasReviewGeocode(row, now)) throw new Error('An approved household needs a current map location.');
    const geocode = row.geocode!;
    const needsVerification = geocode.status !== 'matched_building';
    const notes = [
      `Source: ${row.sourceWard}; review batch ${row.batchId}; card ${row.id}.`,
      'Included following household boundary review. Building coordinates reused from the address lookup; no individual pin placement was performed.',
      ...row.displayedGroups.map(group => `Names on source card: ${group.join(' · ')}`),
      ...row.sourceNotes, row.reviewNote,
    ].filter(Boolean);
    return {
      id: `reviewed-${row.id}`, address: `${address}, ${row.city}, ${row.state}${row.postalCode ? ` ${row.postalCode}` : ''}`,
      ...(unit ? { unit } : {}), zone: 'Unassigned', parcelNumber: '',
      occupantSummary: row.reviewedHouseholdLabel ?? row.householdLabel, occupantState: 'occupied',
      coordinates: { ...geocode.coordinates!, x: 500, y: 400 },
      location: { source: 'google_geocoding', expiresAt: geocode.expiresAt!,
        status: needsVerification ? 'needs_contact' : 'matched_building', placeId: geocode.placeIds[0] },
      generalNotes: notes.join('\n'), tags: [], householdFlags: needsVerification ? ['verify_address'] : [],
      wardMembership: { status: 'other_ward', wardName: row.sourceWard },
      importIdentity: { source: `member-tools-${batchId}`, recordId: row.id },
      followUps: [], visitLogs: [], updatedAt: new Date(now).toISOString(),
    };
  });
  parsePropertyImport(JSON.stringify(properties));
  return { properties, outside: batch.filter(row => row.assessment === 'outside'),
    unresolved: batch.filter(row => row.assessment === 'uncertain') };
}
