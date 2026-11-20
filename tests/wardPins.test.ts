import assert from 'node:assert/strict';
import test from 'node:test';
import { hasSpanishWardPin, isSpanishWardName } from '../src/lib/wardPins';

test('Spanish ward pins require explicit matching affiliation', () => {
  assert.equal(hasSpanishWardPin({ wardMembership: { status: 'other_ward', wardName: 'Lakeridge 1st Ward (Spanish)' } }), true);
  assert.equal(isSpanishWardName('  LAKERIDGE  1ST WARD (SPANISH)  '), true);
  assert.equal(hasSpanishWardPin({}), false);
  assert.equal(hasSpanishWardPin({ wardMembership: { status: 'our_ward', wardName: 'Spanish ward' } }), false);
  assert.equal(hasSpanishWardPin({ wardMembership: { status: 'unknown', wardName: 'Spanish ward' } }), false);
  assert.equal(hasSpanishWardPin({ wardMembership: { status: 'other_ward', wardName: 'Another Ward' } }), false);
  assert.equal(isSpanishWardName('Spanish-speaking household'), false);
});
