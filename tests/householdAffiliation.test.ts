import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_FICTIONAL_PROPERTIES } from '../src/data/mockProperties';
import { householdAffiliation, matchesAffiliation } from '../src/lib/householdAffiliation';
import { hasMapLocation } from '../src/lib/propertyLocations';
import { parsePropertyImport, planPropertyImport } from '../src/lib/propertyImport';
import { householdLabels } from '../src/lib/householdFlags';
import type { FilterState, Property } from '../src/types';

const filters: FilterState = { searchQuery: '', status: 'all', role: 'all', category: 'all' };
const home = (): Property => ({ ...structuredClone(SAMPLE_FICTIONAL_PROPERTIES[0]), occupantSummary: '',
  wardMembership: undefined, unknownMembers: undefined, followUps: [], visitLogs: [] });

test('unnamed homes retain pins and address-based records without inferring membership', () => {
  const p = home();
  p.generalNotes = 'Prefers visits on Saturday';
  p.tags = ['Garden help'];
  p.householdFlags = ['do_not_contact'];
  const [restored] = parsePropertyImport(JSON.stringify([p]));
  assert.equal(hasMapLocation(restored), true);
  assert.equal(restored.occupantSummary, '');
  assert.equal(restored.generalNotes, p.generalNotes);
  assert.deepEqual(restored.tags, p.tags);
  assert.equal(householdAffiliation(restored), 'unknown');
  assert.ok(householdLabels(restored).includes('Do not contact'));
  assert.equal(matchesAffiliation(restored, filters), true);
  assert.equal(matchesAffiliation(restored, { ...filters, affiliation: 'unknown' }), true);
  assert.equal(matchesAffiliation(restored, { ...filters, affiliation: 'non_member' }), false);
  restored.occupantSummary = 'Spanish-speaking residents';
  restored.tags = ['Non-member'];
  assert.equal(householdAffiliation(restored), 'unknown');
});

test('explicit affiliations survive import and filter independently of household names', () => {
  for (const [membership, expected] of [
    [{ status: 'unknown' }, 'unknown'],
    [{ status: 'our_ward' }, 'our_ward'],
    [{ status: 'other_ward', wardName: ' Lakeridge 1st Ward (Spanish) ' }, 'spanish_ward'],
    [{ status: 'other_ward', wardName: 'Another ward' }, 'other_ward'],
    [{ status: 'non_member' }, 'non_member'],
  ] as const) {
    const [p] = parsePropertyImport(JSON.stringify([{ ...home(), wardMembership: membership }]));
    assert.equal(householdAffiliation(p), expected);
    assert.equal(matchesAffiliation(p, { ...filters, affiliation: expected }), true);
    assert.equal(matchesAffiliation(p, { ...filters, affiliation: 'all' }), true);
    if (expected !== 'unknown') assert.equal(matchesAffiliation(p, { ...filters, affiliation: 'unknown' }), false);
  }
});

test('imports flag affiliation changes instead of silently skipping or overwriting them', () => {
  const p = home();
  const incoming = { ...p, wardMembership: { status: 'non_member' as const } };
  assert.equal(planPropertyImport([p], [incoming]).conflicts.length, 1);
  assert.equal(p.wardMembership, undefined);
  assert.equal(planPropertyImport([incoming], [incoming]).skipped.length, 1);
  assert.equal(planPropertyImport([p], [p]).skipped.length, 1);
});
