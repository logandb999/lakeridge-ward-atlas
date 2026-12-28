import test from 'node:test';
import assert from 'node:assert/strict';
import { isMyAssignment } from '../src/lib/assignmentFilters';
import type { FollowUpItem } from '../src/types';
const task = (assignedToName?: string) => ({ assignedToName } as FollowUpItem);
test('matches only explicitly named assignees regardless of case or spacing', () => {
  assert.equal(isMyAssignment(task('  Test   Leader '), 'test leader'), true);
  assert.equal(isMyAssignment(task('Other Leader'), 'Test Leader'), false);
  assert.equal(isMyAssignment(task('Test'), 'Test Leader'), false);
  assert.equal(isMyAssignment(task(), 'Test Leader'), false);
  assert.equal(isMyAssignment(task(''), ''), false);
});
