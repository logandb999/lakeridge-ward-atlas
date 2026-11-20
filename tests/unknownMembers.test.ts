import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseUnknownMembers, planUnknownMembers } from '../src/lib/unknownMembers';
import { mapCategory, mapCategoryTheme, MAP_CATEGORIES } from '../src/lib/mapCategories';
import { isPropertyRecord } from '../src/lib/propertyImport';
import { SAMPLE_FICTIONAL_PROPERTIES } from '../src/data/mockProperties';
import { residencyStatus, hasUnverifiedMembers, updateUnknownMember } from '../src/lib/unknownMemberStatus';
import type { Property, UnknownMember } from '../src/types';

const member = (changes: Partial<UnknownMember> = {}): UnknownMember => ({ sourceRow: 2, name: 'Test Person', address: '',
  email: 'test@example.invalid', phone: '', confirmed: false, notes: '', assignedTo: '', ...changes });
const household = (changes: Partial<Property> = {}): Property => ({ ...structuredClone(SAMPLE_FICTIONAL_PROPERTIES[0]),
  occupantSummary: 'Person, Test Middle', followUps: [], ...changes });

test('source parsing preserves checkbox, blank address, contact details and source row', () => {
  const rows = [['Name', '', 'Email', 'Phone Number', 'Confirmed?'], ['Test Person', null, 'test@example.invalid', null, 'TRUE', 'Moved out', 'Reviewer']];
  assert.deepEqual(parseUnknownMembers(rows), [member({ confirmed: true, notes: 'Moved out', assignedTo: 'Reviewer' })]);
  assert.throws(() => parseUnknownMembers([rows[0], ['Name', '', '', '', 'maybe']]));
});

test('member links preserve household history and repeated imports do not duplicate people', () => {
  const p = household({ generalNotes: 'Keep my notes', householdFlags: ['shared_address'] });
  const original = structuredClone(p);
  const first = planUnknownMembers([p], [member({ notes: 'Do not contact. Moved out?' })]);
  assert.equal(first.properties.length, 1);
  assert.equal(first.linked, 1);
  assert.equal(first.properties[0].generalNotes, 'Keep my notes');
  assert.ok(first.properties[0].householdFlags?.includes('do_not_contact'));
  assert.ok(first.properties[0].householdFlags?.includes('reported_moved'));
  assert.deepEqual(p, original);
  assert.deepEqual(planUnknownMembers(first.properties, [member({ notes: 'Do not contact. Moved out?' })]).properties, first.properties);
});

test('missing locations stay unplaced and ambiguous names do not attach to an unrelated household', () => {
  const plan = planUnknownMembers([household(), household({ id: 'second' })], [member()]);
  assert.equal(plan.added, 1);
  const added = plan.properties[2];
  assert.equal(added.coordinates, undefined);
  assert.equal(added.address, 'Address needed');
  assert.ok(isPropertyRecord(added));
  assert.equal(isPropertyRecord({ ...added, unknownMembers: [{ name: 'broken' }] }), false);
});

test('unknown category takes precedence while follow-up status and legend colors remain consistent', () => {
  const p = household({ unknownMembers: [member()], householdFlags: ['verify_address'] });
  assert.equal(mapCategory(p), 'unknown_members');
  assert.equal(mapCategoryTheme(p).markerBg, MAP_CATEGORIES.find(c => c.id === 'unknown_members')!.color);
  assert.equal(mapCategory({ ...p, unknownMembers: [] }), 'verify_address');
  assert.equal(mapCategory({ ...p, unknownMembers: [], householdFlags: [] }), 'no_action');
});

test('legacy checkbox never establishes residency and resolved people remain in the list', () => {
  assert.equal(residencyStatus(member({ confirmed: true })), 'needs_verification');
  const p = household({ unknownMembers: [member(), member({ sourceRow: 3, name: 'Another Person' })], householdFlags: ['do_not_contact', 'verify_address', 'verify_residency'] });
  const before = structuredClone(p);
  const edits = { residencyStatus: 'confirmed_here' as const, email: ' new@example.invalid ', phone: '555-0101', notes: 'Confirmed in person', assignedTo: 'Leader' };
  const updated = updateUnknownMember(p, 2, edits, 'Reviewer');
  assert.deepEqual(p, before);
  assert.deepEqual(updated.unknownMembers![1], p.unknownMembers![1]);
  assert.equal(updated.unknownMembers![0].email, 'new@example.invalid');
  assert.equal(updated.unknownMembers![0].updatedBy, 'Reviewer');
  assert.equal(hasUnverifiedMembers(updated), true);
  assert.equal(mapCategory(updated), 'unknown_members');
  const resolved = updateUnknownMember(updated, 3, { ...edits, residencyStatus: 'moved' }, 'Reviewer');
  assert.equal(resolved.unknownMembers!.length, 2);
  assert.equal(mapCategory(resolved), 'verify_address');
  assert.ok(!resolved.householdFlags!.includes('verify_residency'));
  for (const flag of ['do_not_contact', 'verify_address', 'reported_moved']) assert.ok(resolved.householdFlags!.includes(flag as any));
  for (const key of ['coordinates', 'wardMembership', 'visitLogs', 'followUps', 'generalNotes']) assert.deepEqual(resolved[key], p[key]);
  assert.ok(isPropertyRecord(resolved));
});

test('member status validation rejects invalid outcomes and re-imports preserve app edits', () => {
  const p = household({ unknownMembers: [member()] });
  const updated = updateUnknownMember(p, 2, { residencyStatus: 'moved', email: '', phone: '', notes: 'Current app notes', assignedTo: 'New leader' }, 'Reviewer');
  assert.deepEqual(planUnknownMembers([updated], [member()]).properties, [updated]);
  assert.equal(isPropertyRecord({ ...updated, unknownMembers: [{ ...updated.unknownMembers![0], residencyStatus: 'guess' }] }), false);
  assert.equal(isPropertyRecord({ ...updated, unknownMembers: [{ ...updated.unknownMembers![0], updatedAt: 'invalid' }] }), false);
  assert.throws(() => updateUnknownMember(p, 99, { residencyStatus: 'moved', email: '', phone: '', notes: '', assignedTo: '' }, 'Reviewer'), /Reload/);
});
