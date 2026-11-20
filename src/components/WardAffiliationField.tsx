import type { WardMembership } from '../types';
import { isSpanishWardName } from '../lib/wardPins';

export function WardAffiliationField({ value, onChange }: { value: WardMembership; onChange: (value: WardMembership) => void }) {
  return <div className="space-y-2">
    <label className="block text-sm font-semibold">Household affiliation
      <select value={value.status === 'other_ward' && isSpanishWardName(value.wardName) ? 'spanish_ward' : value.status}
        onChange={e => onChange(e.target.value === 'spanish_ward'
          ? { status: 'other_ward', wardName: 'Spanish ward' }
          : { status: e.target.value as WardMembership['status'] })}
        className="mt-1 block w-full rounded-lg border border-slate-300 p-2 dark:border-slate-700 dark:bg-slate-800">
        <option value="unknown">Affiliation unknown</option>
        <option value="our_ward">Member of our ward</option>
        <option value="spanish_ward">Member of the Spanish ward</option>
        <option value="other_ward">Member of another ward</option>
        <option value="non_member">Non-member (confirmed)</option>
      </select>
    </label>
    {value.status === 'other_ward' && !isSpanishWardName(value.wardName) && <label className="block text-sm font-semibold">Ward name (optional)
      <input value={value.wardName ?? ''} onChange={e => onChange({ ...value, wardName: e.target.value })}
        className="mt-1 block w-full rounded-lg border border-slate-300 p-2 dark:border-slate-700 dark:bg-slate-800" />
    </label>}
    <p className="text-xs text-slate-500">Leave unknown until affiliation is confirmed. A name is optional.</p>
  </div>;
}
