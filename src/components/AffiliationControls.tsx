import type { FilterState } from '../types';
import { HOUSEHOLD_AFFILIATIONS } from '../lib/householdAffiliation';

export function AffiliationControls({ filter, onChange }: { filter: FilterState; onChange: (updates: Partial<FilterState>) => void }) {
  return <div className="grid grid-cols-2 gap-2 text-sm">
    <label className="block font-medium">Pin colors
      <select value={filter.pinMode ?? 'affiliation'} onChange={e => onChange({ pinMode: e.target.value as FilterState['pinMode'] })}
        className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 dark:border-slate-700 dark:bg-slate-800">
        <option value="affiliation">Household affiliation</option>
        <option value="follow_up">Follow-up status</option>
      </select>
    </label>
    <label className="block font-medium">Affiliation
      <select value={filter.affiliation ?? 'all'} onChange={e => onChange({ affiliation: e.target.value as FilterState['affiliation'] })}
        className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 dark:border-slate-700 dark:bg-slate-800">
        <option value="all">All affiliations</option>
        {HOUSEHOLD_AFFILIATIONS.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select>
    </label>
  </div>;
}
