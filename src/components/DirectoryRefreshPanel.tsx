import { useState,useRef } from 'react';
import { directoryRowsFromTable,type DirectoryRow } from '../lib/directoryRefresh';
import { storageService } from '../services/storageService';

type Preview={revision:number;memberCount:number;changes:{id:string;address:string;unit?:string;status:string;names:string[];reason:string;kind?:'detail_correction'|'directory_move'}[];
newListings:{key:string;address:string;unit:string;members:string[];ambiguous:boolean}[]};
const today=()=>{ const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Denver',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()); return ['year','month','day'].map(k=>parts.find(p=>p.type===k)?.value).join('-'); };
export function DirectoryRefreshPanel(){
  const [rows,setRows]=useState<DirectoryRow[]>([]);
  const [date,setDate]=useState(today);
  const [complete,setComplete]=useState(false);
  const [addNew,setAddNew]=useState(true);
  const [preview,setPreview]=useState<Preview|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const requestId=useRef(0);
  async function read(file?:File){
    const token=++requestId.current;setRows([]);setPreview(null);setComplete(false);setMessage('');
    if(!file)return;
    setBusy(true);
    try{
      if(file.size>5_000_000)throw Error('Choose a directory file under 5 MB.');
      let table:unknown[][];
      if(/\.xlsx$/i.test(file.name)) {
        const {readSheet}=await import('read-excel-file/browser');
        table=await readSheet(file,1);
      } else if(/\.csv$/i.test(file.name)){
        const Papa=(await import('papaparse')).default;
        const parsed=Papa.parse<unknown[]>(await file.text(),{skipEmptyLines:'greedy'});
        if(parsed.errors.length)throw Error('The CSV could not be parsed. Export it again.');
        table=parsed.data;
      }else throw Error('Choose an XLSX or CSV member directory.');
      const minimal=directoryRowsFromTable(table);
      if(token===requestId.current){setRows(minimal);setMessage(`${minimal.length} directory rows ready. Only names and addresses will be sent to Atlas.`);}
    }catch(e){if(token===requestId.current)setMessage((e as Error).message);}
    finally{if(token===requestId.current)setBusy(false);}
  }
  async function submit(action:'preview'|'apply'){
    if(!rows.length||!complete||!date)return;
    setBusy(true);setMessage('');
    try{
      if(storageService.hasUnsavedChanges())throw Error('Wait for Atlas changes to finish saving.');
      const response=await fetch('/api/directory-refresh',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({rows,date,complete,action,revision:preview?.revision,addNew}),signal:AbortSignal.timeout(30000)});
      const result=await response.json();
      if(!response.ok)throw Error(result.error??'Directory refresh failed.');
      if(action==='preview')setPreview(result);
      else{setPreview(null);setRows([]);setComplete(false);setMessage(`Saved directory evidence for ${result.changed} existing records; ${result.added} new address records. A backup was saved. Check flagged addresses.`);await storageService.reload();}
    }catch(e){setMessage((e as Error).message);}
    finally{setBusy(false);}
  }
  const absent=preview?.changes.filter(x=>x.status==='not_listed')??[];
  const review=preview?.changes.filter(x=>x.status==='review')??[];
  const listed=preview?.changes.filter(x=>x.status==='listed').length??0;
  const corrections=preview?.changes.filter(x=>x.kind==='detail_correction')??[];
  const moves=preview?.changes.filter(x=>x.kind==='directory_move')??[];
  return <section aria-label="Refresh from full ward directory" className="space-y-3 rounded-xl border border-blue-200 p-4 dark:border-blue-900">
    <h3 className="text-base font-bold">Refresh from full ward directory</h3>
    <p className="text-xs text-slate-600 dark:text-slate-300">Upload the full current member directory (XLSX or CSV with Name and Address columns). The preview uses only names and addresses, including units. Existing visits, notes, move flags and follow-ups stay intact.</p>
    <label className="block text-sm font-medium">Directory file<input className="mt-1 block w-full text-sm" type="file" accept=".xlsx,.csv" disabled={busy} onChange={e=>{void read(e.target.files?.[0]);e.target.value='';}} /></label>
    <label className="block text-sm">Export date <input className="ml-1 rounded border p-1" type="date" value={date} max={today()} disabled={busy} onChange={e=>{setDate(e.target.value);setPreview(null);}} /></label>
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={complete} disabled={busy} onChange={e=>{setComplete(e.target.checked);setPreview(null);}} />I confirm this is the complete, unfiltered current directory for our ward, not a partial list.</label>
    <button disabled={busy||!rows.length||!complete||!date} onClick={()=>void submit('preview')} className="min-h-11 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white disabled:opacity-50">Preview directory changes</button>
    {preview && <div className="space-y-3 text-sm">
      <p className="font-semibold">{preview.memberCount} members · {listed} existing records matched · {corrections.length} missing apartment corrections · {moves.length} directory address changes · {absent.length} no member listed · {review.length} to review · {preview.newListings.length} new address listings</p>
      <div className="max-h-72 space-y-2 overflow-y-auto rounded border p-3">
        {[...corrections,...absent,...review].map(c=><div key={c.id} className="border-b pb-2"><strong>{c.address} {c.unit}</strong><p>{c.kind==='detail_correction'?'Address detail correction (no move or pin change): ':c.kind==='directory_move'?'Directory address change — review: ':''}{c.reason}</p>{c.names.length>0&&<p>{c.names.join('; ')}</p>}</div>)}
        {preview.newListings.map(g=><div key={g.key} className="border-b pb-2"><strong>{g.address} {g.unit}</strong><p>{g.members.join('; ')}</p><p>{g.ambiguous?'Apartment overlap: add or correct manually after review.':'New listing — no map pin will be assumed.'}</p></div>)}
        {!corrections.length&&!absent.length&&!review.length&&!preview.newListings.length&&<p>No address changes need review.</p>}
      </div>
      <label className="flex gap-2"><input type="checkbox" checked={addNew} onChange={e=>setAddNew(e.target.checked)} disabled={busy}/>Add new unambiguous address listings without map pins; verify their location and occupants.</label>
      <p className="text-xs text-slate-600 dark:text-slate-300">“No member listed” is not proof that no member lives there. Manual move reports and other affiliation notes remain. Existing records are never deleted or replaced.</p>
      <button disabled={busy} onClick={()=>void submit('apply')} className="min-h-11 rounded-lg bg-emerald-700 px-4 text-white font-semibold disabled:opacity-50">Back up &amp; apply directory evidence</button>
    </div>}
    {message&&<p role="status" className="text-sm break-words">{message}</p>}
  </section>;
}
