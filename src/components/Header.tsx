import { Compass, Home, MapPin, Clock, BookOpen, Settings } from 'lucide-react';

export type MainView = 'home' | 'map' | 'follow_ups' | 'directory' | 'settings';
export const navigationItems = [
  {id:'home', label:'Home', icon:Home},
  {id:'map', label:'Map', icon:MapPin},
  {id:'follow_ups', label:'Follow-ups', icon:Clock},
  {id:'directory', label:'Addresses', icon:BookOpen},
  {id:'settings', label:'Settings', icon:Settings},
] as const;

export function Navigation({currentView,onViewChange,overdueCount,mobile=false}:{currentView:MainView;onViewChange:(v:MainView)=>void;overdueCount:number;mobile?:boolean}) {
  return <nav aria-label={mobile?'Main navigation':'Desktop navigation'} data-map-chrome className={mobile?'mobile-navigation lg:hidden shrink-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 px-1':'hidden lg:flex items-center gap-1'}>
    {navigationItems.map(({id,label,icon:Icon})=><button key={id} aria-current={currentView===id?'page':undefined} aria-label={label} onClick={()=>onViewChange(id)}
      className={`relative min-h-11 min-w-0 flex items-center justify-center gap-1 rounded-lg px-1 py-2 transition-colors ${mobile?'flex-col text-[10px] sm:text-xs':'px-3 text-sm'} ${currentView===id?'text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950 font-semibold':'text-slate-600 dark:text-slate-300'}`}>
      <span className="relative"><Icon className="h-5 w-5" aria-hidden="true"/>{id==='follow_ups'&&overdueCount>0&&<span className="absolute -top-1 -right-2 rounded-full bg-rose-600 px-1 text-[9px] font-bold text-white">{overdueCount}</span>}</span><span>{label}</span>
    </button>)}
  </nav>
}
export function Header({currentView,onViewChange,overdueCount,saved,statusText,userName}:{currentView:MainView;onViewChange:(v:MainView)=>void;overdueCount:number;saved:boolean;statusText:string;userName:string}) {
  return <header data-map-chrome className="h-14 px-3 sm:px-5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex shrink-0 items-center justify-between gap-2 z-30">
    <button onClick={()=>onViewChange('home')} aria-label="Ward Atlas home" className="min-h-11 flex min-w-0 items-center gap-2 text-left">
      <span className="w-9 h-9 shrink-0 grid place-items-center rounded-xl bg-blue-600 text-white"><Compass className="h-5 w-5"/></span>
      <span className="min-w-0 text-sm sm:text-base font-bold truncate">Lakeridge Ward Atlas</span>
    </button>
    <Navigation currentView={currentView} onViewChange={onViewChange} overdueCount={overdueCount}/>
    <div role="status" title={statusText} className="flex shrink-0 items-center gap-1 text-xs text-slate-500 dark:text-slate-400"><span className={`h-2 w-2 rounded-full ${saved?'bg-emerald-500':'bg-amber-500'}`}/><span>{saved?'Saved':statusText}</span><span className="sr-only">{saved?' to shared database':''}</span></div>
  </header>
}
