import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { householdSwipeDirection, householdsAtAddress } from '../src/lib/householdNavigation';
import { HouseholdDetailNavigator } from '../src/components/HouseholdDetailNavigator';
import { SAMPLE_FICTIONAL_PROPERTIES } from '../src/data/mockProperties';
import type { Property } from '../src/types';

const home = (id: string, address: string, unit?: string): Property => ({ ...structuredClone(SAMPLE_FICTIONAL_PROPERTIES[0]), id, address, unit, followUps: [], visitLogs: [] });

test('navigation groups formatting variants and apartments without grouping nearby buildings or other cities', () => {
  const a = home('a', '1050 S OREM BLVD, OREM, UT', 'Apt 10');
  const b = home('b', '1050 South Orem Boulevard Unit 2\nOrem UT 84058');
  const c = home('c', '1050 S Orem Blvd, OREM, UT');
  const nextDoor = home('neighbor', '1052 S OREM BLVD, OREM, UT');
  const anotherCity = home('city', '1050 S OREM BLVD, PLEASANT GROVE, UT');
  const before = structuredClone([a, b, c, nextDoor, anotherCity]);
  const result = householdsAtAddress([a, nextDoor, anotherCity, b, c, a], a);
  assert.deepEqual(result.map(p => p.id), ['c', 'b', 'a']);
  assert.deepEqual([a, b, c, nextDoor, anotherCity], before);
  assert.deepEqual(householdsAtAddress([], a).map(p => p.id), ['a']);
  const unplaced = home('unplaced', 'Address not provided');
  assert.deepEqual(householdsAtAddress([unplaced, home('other-unplaced', unplaced.address)], unplaced).map(p => p.id), ['unplaced']);
});

test('swipes switch in either direction while short, slow, vertical and diagonal gestures do not', () => {
  assert.equal(householdSwipeDirection(-90, 5, 220), 1);
  assert.equal(householdSwipeDirection(90, -5, 220), -1);
  for (const gesture of [[20, 0, 100], [100, 0, 1000], [20, 100, 200], [90, 90, 220], [NaN, 0, 100], [90, 0, -1]]) {
    assert.equal(householdSwipeDirection(...gesture as [number, number, number]), 0);
  }
});

test('household cards expose accessible paging only when there are other households at the building', () => {
  const a = home('a', '123 E 900 S, OREM, UT', 'Apt 1');
  const b = home('b', a.address, 'Apt 2');
  const noop = () => {};
  const render = (households: Property[]) => renderToStaticMarkup(<HouseholdDetailNavigator property={b} households={households}
    currentRole="all" currentUserName="Example" onSelectHousehold={noop} onClose={noop} onAddFollowUp={noop}
    onToggleFollowUp={noop} onDeleteFollowUp={noop} onAddVisitLog={noop} onUpdateMember={noop} onUpdateNotes={noop} />);
  const shared = render([a, b]);
  assert.match(shared, /Household 2 of 2/);
  assert.match(shared, /Previous household at this address/);
  assert.match(shared, /Next household at this address/);
  assert.doesNotMatch(render([b]), /Households at this address/);
});
