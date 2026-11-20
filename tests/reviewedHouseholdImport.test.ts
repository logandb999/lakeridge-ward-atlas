import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareReviewedHouseholdImport } from '../src/lib/reviewedHouseholdImport';
import type { HouseholdReviewRecord } from '../src/lib/householdReview';

const now = Date.now();
const row: HouseholdReviewRecord = {
  id: 'example:1', batchId: 'example', batchLabel: 'Example batch', sourceWard: 'Lakeridge 1st Ward (Spanish)',
  boundaryRule: 'Official outline', coverage: 'Partial capture', address: '100 S 100 E', unit: '', city: 'Orem', state: 'UT', postalCode: '84058',
  householdLabel: 'Example household', displayedGroups: [['Example person']], assessment: 'inside', assessmentReason: 'Visual review',
  sourceNotes: ['Source note'], revision: 1, decision: 'include', reviewNote: 'Reviewed',
  reviewedHouseholdLabel: 'Example Compound, Given Names',
  geocode: { provider: 'google_geocoding', status: 'matched_building', coordinates: { lat: 40.28, lng: -111.69 },
    expiresAt: new Date(now + 86400000).toISOString(), reason: 'Rooftop', placeIds: ['example-place'] },
};

test('bulk policy imports only approved inside households and preserves corrections and explicit affiliation', () => {
  const result = prepareReviewedHouseholdImport([row,
    { ...row, id: 'example:2', assessment: 'outside', decision: 'pending' },
    { ...row, id: 'example:3', assessment: 'uncertain', decision: 'pending' }], 'example', now);
  assert.equal(result.properties.length, 1);
  assert.equal(result.outside.length, 1);
  assert.equal(result.unresolved.length, 1);
  const property = result.properties[0];
  assert.equal(property.occupantSummary, row.reviewedHouseholdLabel);
  assert.deepEqual(property.wardMembership, { status: 'other_ward', wardName: row.sourceWard });
  assert.equal(property.importIdentity?.recordId, row.id);
  assert.match(property.generalNotes!, /Source note/);
  assert.match(property.generalNotes!, /Reviewed/);
  assert.equal(property.location?.expiresAt, row.geocode!.expiresAt);
  assert.equal(property.location?.status, 'matched_building');
});

test('approximate pins remain usable and explicitly flagged without asserting verified coordinates', () => {
  const result = prepareReviewedHouseholdImport([{ ...row, geocode: { ...row.geocode!, status: 'needs_review' } }], 'example', now);
  assert.deepEqual(result.properties[0].householdFlags, ['verify_address']);
  assert.equal(result.properties[0].location?.status, 'needs_contact');
});

test('imports refuse unapproved inside records, expired pins, corrected addresses and unrelated wards', () => {
  for (const invalid of [
    { ...row, decision: 'pending' as const },
    { ...row, geocode: undefined },
    { ...row, geocode: { ...row.geocode!, expiresAt: new Date(now - 1).toISOString() } },
    { ...row, reviewedAddress: '200 S 100 E' },
    { ...row, sourceWard: 'Another ward' },
  ]) assert.throws(() => prepareReviewedHouseholdImport([invalid], 'example', now));
});
