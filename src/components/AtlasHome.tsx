import { ArrowRight, CalendarClock, MapPin, Search, ClipboardList, CheckCircle2 } from 'lucide-react';
import type { Property } from '../types';
import { isMyAssignment } from '../lib/assignmentFilters';
import { getDaysDiffFromToday, formatDueDateLabel } from '../services/storageService';
import { getRoleLabel } from '../data/roles';

interface Props {properties:Property[];name:string;onFind:()=>void;onMap:()=>void;onFollowUps:(mine:boolean)=>void;onAddress:(id:string)=>void;}
export function AtlasHome({properties,name,onFind,onMap,onFollowUps,onAddress}:Props) {
  const tasks = properties.flatMap(property=>property.followUps.filter(item=>item.status==='pending' && isMyAssignment(item,name)).map(item=>({property,item}))).sort((a,b)=>a.item.dueDate.localeCompare(b.item.dueDate));
  const overdue=tasks.filter(({item})=>getDaysDiffFromToday(item.dueDate)<0).length;
  const dueSoon=tasks.filter(({item})=>{const days=getDaysDiffFromToday(item.dueDate);return days>=0&&days<=7;}).length;
  return <div className="flex-1 min-h-0 overflow-y-auto bg-slate-50 dark:bg-slate-950 p-4 sm:p-6">
    <div className="max-w-3xl mx-auto space-y-4 sm:space-y-6">
      <header><h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Welcome{name.trim()?', '+name.trim().split(/\s+/)[0]:''}</h1><p className="mt-1 text-sm text-slate-500">Find an address or see what needs your attention.</p></header>
      <button onClick={onFind} className="w-full min-h-16 bg-blue-600 hover:bg-blue-700 text-left rounded-2xl px-4 py-3 text-white flex items-center gap-3 shadow-sm"><Search className="h-6 w-6 shrink-0"/><span className="flex-1"><strong className="block text-base">Find an address</strong><span className="block text-xs text-blue-100 mt-1">Search by street or household</span></span><ArrowRight className="w-5 h-5 shrink-0"/></button>
      <section className="space-y-3">
        <div className="flex items-center justify-between"><h2 className="font-bold text-lg">My follow-ups</h2><button onClick={()=>onFollowUps(true)} className="min-h-11 px-2 text-sm font-semibold text-blue-700 dark:text-blue-300">View all →</button></div>
        <div className="grid grid-cols-3 gap-2">
          {[{label:'Pending',count:tasks.length,color:'text-slate-800 dark:text-slate-100'},{label:'Overdue',count:overdue,color:'text-rose-700 dark:text-rose-300'},{label:'Due soon',count:dueSoon,color:'text-amber-700 dark:text-amber-300'}].map(s=><div key={s.label} className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"><p className={'text-2xl font-bold '+s.color}>{s.count}</p><p className="text-xs text-slate-500 mt-1">{s.label}</p></div>)}
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
          {tasks.length===0?<div className="p-4 flex items-start gap-3"><CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0"/><div><p className="font-semibold text-sm">No open assignments under your name.</p><p className="text-xs text-slate-500 mt-1">You can still check all ward follow-ups or filter by organization.</p></div></div>:tasks.slice(0,4).map(({item,property})=><button key={item.id} onClick={()=>onAddress(property.id)} className="w-full min-h-16 text-left p-3 flex items-center gap-3"><CalendarClock className="w-5 h-5 text-slate-400 shrink-0"/><span className="flex-1 min-w-0"><strong className="block text-sm">{item.title}</strong><span className="block text-xs text-slate-500 mt-1">{property.address}{property.unit?' · '+property.unit:''} · {getRoleLabel(item.assignedRole)}</span></span><span className={`text-xs font-semibold text-right max-w-24 ${getDaysDiffFromToday(item.dueDate)<0?'text-rose-700 dark:text-rose-300':'text-slate-600 dark:text-slate-300'}`}>{formatDueDateLabel(item.dueDate)}</span><ArrowRight className="w-4 h-4 shrink-0 text-slate-400"/></button>)}
        </div>
      </section>
      <div className="grid grid-cols-2 gap-2">
        <button onClick={onMap} className="min-h-16 flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 text-left dark:border-slate-800 dark:bg-slate-900"><MapPin className="h-5 w-5 shrink-0 text-blue-600 dark:text-blue-300"/><span className="text-sm font-semibold">Open map</span></button>
        <button onClick={()=>onFollowUps(false)} className="min-h-16 flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 text-left dark:border-slate-800 dark:bg-slate-900"><ClipboardList className="h-5 w-5 shrink-0 text-blue-600 dark:text-blue-300"/><span className="text-sm font-semibold">All follow-ups</span></button>
      </div>
      <p className="text-xs text-slate-500/90">My follow-ups uses the assignee name entered on a task. Use the organization filter for tasks without a named assignee.</p>
    </div>
  </div>
}
