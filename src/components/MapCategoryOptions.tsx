import { HOUSEHOLD_AFFILIATIONS } from '../lib/householdAffiliation';
import type { FilterState } from '../types';
import { MAP_CATEGORIES } from '../lib/mapCategories';
import { SpanishWardPin } from './SpanishWardPin';

export function MapCategoryOptions() {
  return <><option value="all">All legend items</option>{MAP_CATEGORIES.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</>;
}

export function MapLegendItems({ review = false, pinMode }: { review?: boolean; pinMode?: FilterState['pinMode'] }) {
  if (!review && pinMode !== 'follow_up') return <div className="space-y-2 text-slate-600 dark:text-slate-300">
    {HOUSEHOLD_AFFILIATIONS.map(item => <div key={item.id} className="flex items-center gap-2">
      {item.id === 'spanish_ward' ? <SpanishWardPin size={22} /> : <span className="mx-1 h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />}
      <span>{item.label}</span>
    </div>)}
    <p className="text-xs">Pins include homes with unknown names. Missing affiliation stays unknown. Pin icons show follow-up status.</p>
  </div>;
  return <div className="space-y-1.5 text-slate-600 dark:text-slate-300">
    <div className="mb-3 space-y-2 border-b border-slate-200 pb-3 dark:border-slate-700">
      <div className="flex items-center gap-2"><SpanishWardPin size={22} /><span>Spanish ward · purple diamond</span></div>
      {!review && <div className="flex items-center gap-2"><span className="mx-1 h-3 w-3 shrink-0 rounded-full bg-slate-500" /><span>Other households · round pin</span></div>}
      <p className="text-xs">{review ? 'The dot shows location review status: amber is approximate, green is confirmed, and red needs address verification.' : 'The small dot on a Spanish ward pin shows its follow-up status. Round pin colors follow the categories below.'}</p>
    </div>
    {!review && MAP_CATEGORIES.map(item => <div key={item.id} className="flex items-center gap-2">
      <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
      <span>{item.label}</span>
    </div>)}
  </div>;
}
