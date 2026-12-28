import { Bell, RefreshCw, LogOut, Moon, Sun, Shield, ChevronRight, MapPin, HelpCircle } from 'lucide-react';
import type { ComponentType } from 'react';
interface Props {name:string; email:string; admin:boolean; ownerReview:boolean; darkMode:boolean; busy:boolean; onToggleTheme:()=>void; onNotifications:()=>void; onRefresh:()=>void; onSignOut:()=>void; onAdmin:()=>void; onSetup:()=>void; onLocationReview:()=>void; onHouseholdReview:()=>void;}
function SettingRow({icon:Icon,label,detail,onClick,disabled=false}:{icon:ComponentType<{className?:string}>;label:string;detail?:string;onClick:()=>void;disabled?:boolean}) {
 return <button disabled={disabled} onClick={onClick} className="w-full min-h-14 text-left flex items-center gap-3 py-3 px-4 disabled:opacity-40"><Icon className="h-5 w-5 text-blue-600 dark:text-blue-300 shrink-0"/><span className="flex-1 min-w-0"><strong className="block font-medium text-sm">{label}</strong>{detail&&<span className="block text-xs text-slate-500 dark:text-slate-400 mt-1">{detail}</span>}</span><ChevronRight className="w-4 h-4 text-slate-400 shrink-0"/></button>
}
export function AtlasSettings(p:Props) {
 return <div className="flex-1 min-h-0 overflow-y-auto bg-slate-50 dark:bg-slate-950 p-4 sm:p-6">
 <div className="max-w-2xl mx-auto space-y-4">
  <h1 className="text-2xl font-bold">Settings</h1>
  <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4"><p className="text-xs text-slate-500">Signed in as</p><p className="font-semibold">{p.name}</p><p className="text-sm break-all text-slate-500">{p.email}</p><p className="text-xs mt-2">{p.admin?'Administrator':'Regular user'}</p></section>
  <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
    <SettingRow icon={Bell} label="Notifications" detail="Manage this device’s alerts" onClick={p.onNotifications}/>
    <SettingRow icon={p.darkMode?Sun:Moon} label={p.darkMode?'Switch to light mode':'Switch to dark mode'} onClick={p.onToggleTheme}/>
    <SettingRow icon={RefreshCw} label="Refresh records" detail="Load the latest shared records" onClick={p.onRefresh} disabled={p.busy}/>
    <SettingRow icon={LogOut} label="Sign out" onClick={p.onSignOut} disabled={p.busy}/>
  </section>
  {p.admin&&<section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
    <h2 className="px-4 py-3 text-xs font-bold text-slate-500 uppercase">Administrator tools</h2>
    <SettingRow icon={Shield} label="Manage users" onClick={p.onAdmin}/>
    <SettingRow icon={HelpCircle} label="Data & Setup" detail="Directory refresh, import, and help" onClick={p.onSetup}/>
    {p.ownerReview&&<><SettingRow icon={MapPin} label="Review approximate locations (private)" onClick={p.onLocationReview}/><SettingRow icon={MapPin} label="Review Spanish ward households (private)" onClick={p.onHouseholdReview}/></>}
  </section>}
 </div>
 </div>
}
