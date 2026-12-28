import type { FollowUpItem } from '../types';

/** Names are the only assignee identifier in existing records. Never guess a role or match a partial name. */
export const normalizeAssignee = (name?: string) => (name ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();

export function isMyAssignment(item: FollowUpItem, name: string) {
  const identity = normalizeAssignee(name);
  return Boolean(identity) && normalizeAssignee(item.assignedToName) === identity;
}
