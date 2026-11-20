import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assessBoundary, missingResidentialHomes, type ResidentialAddress } from '../src/lib/residentialCoverage';
import { WARD_BOUNDARY_REFERENCE, WARD_RESIDENTIAL_ADDRESSES, RESIDENTIAL_INVENTORY_INFO } from '../src/data/wardResidentialAddresses';
import { isPropertyRecord } from '../src/lib/propertyImport';
import { SAMPLE_FICTIONAL_PROPERTIES } from '../src/data/mockProperties';
import type { Property } from '../src/types';

const when = '2026-11-20T00:00:00.000Z';
const point = (id: string, unit = ''): ResidentialAddress => ({ id, sourceId: `public-${id}`, address: '123 E 900 S, OREM, UT', unit,
  lat: 40.2803, lng: -111.691, boundaryReview: false });

test('stepped polygon separates interior, exterior and both sides of edge-review margin', () => {
  const ring = [[0, 0], [0.003, 0], [0.003, 0.003], [0.002, 0.003], [0.002, 0.001], [0, 0.001], [0, 0]] as const;
  assert.equal(assessBoundary([0.001, 0.0005], ring).inside, true);
  assert.equal(assessBoundary([0.001, 0.002], ring).inside, false);
  assert.equal(assessBoundary([0.0025, 0.002], ring).inside, true);
  assert.equal(assessBoundary([0.0021, 0.002], ring).boundaryReview, true);
  assert.equal(assessBoundary([0.0019, 0.002], ring).boundaryReview, true);
  assert.throws(() => assessBoundary([0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]));
});

test('address inventory never duplicates known houses or apartments or changes their histories', () => {
  const known: Property = { ...structuredClone(SAMPLE_FICTIONAL_PROPERTIES[0]), address: '123 East 900 South\nOrem UT 84058',
    unit: 'Apt 1', generalNotes: 'Keep the existing note', householdFlags: ['do_not_contact'] };
  const before = structuredClone(known);
  const points = [point('base'), point('one', 'UNIT 1'), point('two', 'Apt 2'), point('duplicate-two', '#2')];
  const additions = missingResidentialHomes([known], points, when);
  assert.deepEqual(additions.map(p => p.id), ['two']);
  assert.deepEqual(known, before);
  assert.equal(missingResidentialHomes([{ ...known, unit: undefined }], points, when).length, 0);
  const saved = { ...additions[0], occupantSummary: 'Name learned later', address: 'Address corrected later, OREM, UT' };
  assert.equal(missingResidentialHomes([known, saved], points, when).length, 0);
});

test('public homes are valid savable records with unknown residents, occupancy and affiliation', () => {
  const p = missingResidentialHomes([], [{ ...point('edge'), boundaryReview: true }], when)[0];
  assert.ok(isPropertyRecord(p));
  assert.equal(p.occupantSummary, '');
  assert.equal(p.occupantState, 'unknown');
  assert.deepEqual(p.wardMembership, { status: 'unknown' });
  assert.deepEqual(p.householdFlags, ['verify_boundary']);
  assert.deepEqual(p.followUps, []);
  assert.deepEqual(p.visitLogs, []);
});

test('bundled public inventory is unique, inside the traced reference and consistently flags edge points', () => {
  assert.equal(new Set(WARD_RESIDENTIAL_ADDRESSES.map(p => p.sourceId)).size, WARD_RESIDENTIAL_ADDRESSES.length);
  assert.equal(new Set(WARD_RESIDENTIAL_ADDRESSES.map(p => p.id)).size, WARD_RESIDENTIAL_ADDRESSES.length);
  for (const p of WARD_RESIDENTIAL_ADDRESSES) {
    const assessment = assessBoundary([p.lng, p.lat], WARD_BOUNDARY_REFERENCE, RESIDENTIAL_INVENTORY_INFO.edgeReviewMeters);
    assert.equal(assessment.inside, true);
    assert.equal(p.boundaryReview, assessment.boundaryReview);
  }
  const properties = missingResidentialHomes([], WARD_RESIDENTIAL_ADDRESSES, when);
  assert.ok(properties.length > 0);
  assert.ok(properties.every(isPropertyRecord));
});
