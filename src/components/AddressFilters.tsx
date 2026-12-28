import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Filter, Search, X, Plus } from 'lucide-react';
import type { FilterState } from '../types';
import { WARD_ROLES } from '../data/roles';
import { HOUSEHOLD_AFFILIATIONS } from '../lib/householdAffiliation';
import { HOUSEHOLD_FLAGS } from '../lib/householdFlags';
import { activeFilterCount, defaultAddressFilters } from '../lib/propertyFilters';
import { MapCategoryOptions } from './MapCategoryOptions';

interface Props {
  filter: FilterState;
  onChange: (updates: Partial<FilterState>) => void;
  userName: string;
  onAdd?: () => void;
  map?: boolean;
}
const input = 'min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-800';
const chip = (selected: boolean) => 'min-h-11 rounded-lg px-2.5 py-2 text-xs font-semibold border transition-colors ' + (selected ? 'border-blue-600 bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200' : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300');

export function AddressFilters({filter,onChange,userName,onAdd,map=false}: Props) {
  const [open,setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const handleEscape = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [open]);
  const count = activeFilterCount(filter);
  const reset = () => onChange({...defaultAddressFilters, searchQuery: filter.searchQuery, pinMode: filter.pinMode});
  const preset = (f: Partial<FilterState>) => onChange({...defaultAddressFilters,searchQuery:filter.searchQuery,pinMode:filter.pinMode,...f});
  return <div className="space-y-2 min-w-0">
    <div className="flex min-w-0 items-center gap-2">
      <div className="relative flex-1 min-w-0">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
        <input type="search" aria-label="Search addresses and households" value={filter.searchQuery} onChange={e => onChange({searchQuery:e.target.value})}
          className="min-h-11 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-2 text-base sm:text-sm dark:border-slate-700 dark:bg-slate-800" placeholder="Find an address…" />
      </div>
      <button type="button" aria-label="Filters" aria-expanded={open} onClick={() => setOpen(true)} className={chip(count>0)}><Filter className="inline h-4 w-4 mr-1" />Filters{count>0 ? ' ('+count+')' : ''}</button>
      {onAdd && <button type="button" aria-label="Add address" onClick={onAdd} className="min-h-11 min-w-11 rounded-xl bg-blue-600 text-white grid place-items-center"><Plus className="h-5 w-5" /></button>}
    </div>
    <div className="grid grid-cols-3 gap-1.5">
      <button type="button" aria-pressed={count===0} className={chip(count===0)} onClick={reset}>All addresses</button>
      <button type="button" aria-pressed={Boolean(filter.assignedTo)} className={chip(Boolean(filter.assignedTo))} onClick={() => preset({assignedTo:userName})} disabled={!userName}>My assignments</button>
      <button type="button" aria-pressed={filter.status==='due_soon'} className={chip(filter.status==='due_soon')} onClick={() => preset({status:'due_soon'})}>Due soon</button>
    </div>
    {count>0 && <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300"><span>{count} active {count===1?'filter':'filters'}</span><button className="min-h-8 underline font-semibold" onClick={reset}>Clear filters</button></div>}
    {open && createPortal(<div className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center bg-slate-950/50 p-2 sm:p-4" onClick={() => setOpen(false)}>
      <section role="dialog" aria-modal="true" aria-label="Address filters" className="w-full max-w-lg max-h-[85dvh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 p-4 shadow-xl space-y-3" onClick={e=>e.stopPropagation()}>
        <div className="flex justify-between items-center"><h2 className="font-bold text-lg">Filters</h2><button type="button" aria-label="Close filters" className="min-h-11 min-w-11 grid place-items-center" onClick={()=>setOpen(false)}><X /></button></div>
        <p className="text-sm text-slate-500">Choose which addresses appear. Map and Addresses use the same filters.</p>
        <label className="block text-sm font-medium">Follow-up status<select className={input} value={filter.status} onChange={e=>onChange({status:e.target.value as FilterState['status']})}>
          <option value="all">All statuses</option><option value="overdue">Overdue</option><option value="due_soon">Due this week</option><option value="scheduled">Scheduled</option><option value="completed">Completed</option><option value="no_action">No follow-up scheduled</option>
        </select></label>
        <label className="block text-sm font-medium">Organization<select className={input} value={filter.role} onChange={e=>onChange({role:e.target.value as FilterState['role']})}>{WARD_ROLES.map(r=><option key={r.id} value={r.id}>{r.label}</option>)}</select></label>
        <label className="block text-sm font-medium">Affiliation<select className={input} value={filter.affiliation??'all'} onChange={e=>onChange({affiliation:e.target.value as FilterState['affiliation']})}><option value="all">All affiliations</option>{HOUSEHOLD_AFFILIATIONS.map(a=><option key={a.id} value={a.id}>{a.label}</option>)}</select></label>
        <details><summary className="min-h-11 flex items-center cursor-pointer text-sm font-semibold text-blue-700 dark:text-blue-300">More address filters</summary>
          <div className="space-y-3 mt-1"><label className="block text-sm font-medium">Household flag<select className={input} value={filter.flag??'all'} onChange={e=>onChange({flag:e.target.value})}><option value="all">All households</option>{Object.entries(HOUSEHOLD_FLAGS).map(([id,label])=><option key={id} value={id}>{label}</option>)}<option value="no_current_member">No current member listed</option><option value="directory_review">Directory change needs review</option><option value="other_ward">Member of another ward</option></select></label>
          <label className="block text-sm font-medium">Address category<select className={input} value={filter.category} onChange={e=>onChange({category:e.target.value as FilterState['category']})}><MapCategoryOptions /></select></label></div>
        </details>
        {map && <details><summary className="min-h-11 flex items-center cursor-pointer text-sm font-semibold">Map appearance (does not filter)</summary><label className="block text-sm font-medium">Pin colors<select className={input} value={filter.pinMode??'affiliation'} onChange={e=>onChange({pinMode:e.target.value as FilterState['pinMode']})}><option value="affiliation">Household affiliation</option><option value="follow_up">Follow-up category</option></select></label></details>}
        <div className="flex justify-between items-center pt-2 border-t border-slate-200 dark:border-slate-700"><button className="min-h-11 px-2 text-sm underline" onClick={()=>onChange({...defaultAddressFilters,pinMode:filter.pinMode})}>Reset all</button><button className="min-h-11 rounded-xl px-5 bg-blue-600 text-white font-semibold" onClick={()=>setOpen(false)}>Done</button></div>
      </section>
    </div>, document.body)}
  </div>
}
