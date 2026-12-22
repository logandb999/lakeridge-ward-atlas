import type { Property, DirectoryEvidence, DirectoryMove } from '../types/index';

export type DirectoryRow = { name: string; address: string };
type Group = { key: string; streetKey: string; address: string; unit: string; members: string[] };
type Change = { id: string; address: string; unit?: string; status: DirectoryEvidence['status']; names: string[]; reason: string; kind?: 'detail_correction' | 'directory_move' };
const normalize = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const units = /(?:\s+|,\s*)(?:apt\.?|apartment|unit|#)\s*#?\s*([a-z0-9-]+)\s*$/i;
export function addressParts(raw: string, separateUnit = '') {
  const clean = raw.trim().replace(/\r?\n/g,', ').replace(/\s+/g,' ');
  // LCR typically includes a comma before city. Preserve city distinction for non-Orem addresses.
  const pieces = clean.split(',').map(s=>s.trim()).filter(Boolean);
  let street = pieces[0] ?? '';
  const second = pieces[1] ?? '';
  if (/^(apt\.?|apartment|unit|#)\s*[a-z0-9-]+$/i.test(second)) street += ' '+second;
  const citySuffix = clean.match(/(?:,\s*|\s+)(pleasant grove|orem|provo|lindon|vineyard)\s+(?:UT|Utah)(?:\s+\d{5}(?:-\d{4})?)?$/i);
  if (pieces.length === 1 && citySuffix && /\b(?:orem|provo|lindon|pleasant grove|vineyard)\b/i.test(citySuffix[1])) {
    street = street.slice(0,street.length-citySuffix[0].length).trim();
  }
  const m = street.match(units);
  if (m) street = street.slice(0,m.index).trim();
  const unit = (separateUnit.replace(/^\s*(?:apt\.?|apartment|unit|#)\s*/i,'') || m?.[1] || '').trim();
  const stateIndex=pieces.findIndex((x,i)=>i>0&&/^(?:UT|Utah)(?:\s+\d{5}(?:-\d{4})?)?$/i.test(x));
  const city = (stateIndex>1 ? pieces[stateIndex-1] : undefined) || pieces.find((x,i)=>i>0 && /\s+(?:UT|Utah)\b/i.test(x))?.replace(/\s+(?:UT|Utah)\b.*$/i,'') || (citySuffix?.[1]?.trim().match(/(orem|provo|lindon|pleasant grove|vineyard)$/i)?.[1]) || 'Orem';
  const streetKey = normalize(street)
    .replace(/\bnorth\b/g,'n').replace(/\bsouth\b/g,'s').replace(/\beast\b/g,'e').replace(/\bwest\b/g,'w')
    .replace(/\bboulevard\b/g,'blvd').replace(/\bstreet\b/g,'st').replace(/\bavenue\b/g,'ave').replace(/\bdrive\b/g,'dr')
    .replace(/\broad\b/g,'rd').replace(/\blane\b/g,'ln').replace(/\bcourt\b/g,'ct')+' | '+normalize(city);
  return { streetKey, key: streetKey+' | '+normalize(unit), address: street+', '+city+', UT', unit };
}
export function groupDirectoryRows(rows: DirectoryRow[]) {
  const groups = new Map<string,Group>();
  for (const row of rows) {
    const p = addressParts(row.address);
    const existing = groups.get(p.key);
    if (existing) { if (!existing.members.some(n=>normalize(n)===normalize(row.name))) existing.members.push(row.name); }
    else groups.set(p.key,{...p,members:[row.name]});
  }
  return groups;
}
export function validateDirectoryRows(value: unknown): DirectoryRow[] {
  if (!Array.isArray(value) || !value.length || value.length > 2500) throw Error('Select the complete directory (1–2,500 rows).');
  return value.map((row,i)=>{
    if(!row || typeof row!=='object' || typeof row.name!=='string' || typeof row.address!=='string' ||
      !row.name.trim() || row.name.length>240 || !row.address.trim() || row.address.length>350 || !/^\s*\d/.test(row.address)) {
      throw Error(`Row ${i+1} is missing a usable name or street address. Resolve it before a complete refresh.`);
    }
    return { name:row.name.trim(),address:row.address.trim() };
  });
}
/** Parse only names and addresses; birthdates, phones, email, IDs, etc. are never submitted. */
export function directoryRowsFromTable(table: unknown[][]): DirectoryRow[] {
  const headerIndex=table.slice(0,25).findIndex(r=>r.some(v=>typeof v==='string'&&/^address$/i.test(v.trim()))&&r.some(v=>typeof v==='string'&&/^name(?:\s*\(|$)/i.test(v.trim())));
  if(headerIndex<0) throw Error('Could not find Name and Address columns. Export the full member directory, not a callings or filtered list.');
  const header=table[headerIndex].map(v=>String(v??'').trim().toLowerCase());
  const addr=header.indexOf('address');
  const name=header.findIndex(v=>v==='name (last, first)')>=0?header.findIndex(v=>v==='name (last, first)'):
    header.findIndex(v=>/^name(?:\s*\(|$)/i.test(v));
  const rows=table.slice(headerIndex+1).filter(r=>r.some(v=>v!==null&&v!==undefined&&String(v).trim()!==''))
    .map(r=>({name:String(r[name]??'').trim(),address:String(r[addr]??'').trim()}));
  return validateDirectoryRows(rows);
}
function knownWard(p: Property) {
  return p.wardMembership?.status==='our_ward' || (p.directoryEvidence?.status==='listed' || !!p.directoryEvidence?.members.length) || /^lcr-lakeridge-3rd-ward/i.test(p.importIdentity?.source??'');
}
function manualConflict(p: Property) {
  return p.householdFlags?.includes('reported_moved') || p.householdFlags?.includes('outside_ward') ||
    p.wardMembership?.status==='other_ward' || p.wardMembership?.status==='non_member';
}
function personParts(raw: string) {
  const parts = raw.split(',');
  // LCR exports Last, First; Atlas household labels often append spouse names with "&".
  const words = normalize(raw).split(' ').filter(Boolean);
  const suffixes = new Set(['jr','sr','ii','iii','iv']);
  const full = suffixes.has(words.at(-1)??'')?words.slice(0,-1):words;
  const surname = parts.length > 1 ? normalize(parts[0]) : full.at(-1)??'';
  const given = (parts.length > 1 ? normalize(parts.slice(1).join(' ')).split(' ') : full.slice(0,-1)).filter(x=>x.length>=2);
  return {surname,given};
}
function possibleNameMatch(p: Property,members: string[]) {
  const prior=personParts(p.occupantSummary);
  if(!prior.surname||!prior.given.length)return false;
  return members.some(name=>{
    const current=personParts(name);
    // A common first/middle name alone must never assign an apartment or a move.
    return current.surname===prior.surname&&!!current.given[0]&&prior.given.includes(current.given[0]);
  });
}
export function planDirectoryRefresh(existing: Property[],rows: DirectoryRow[],date: string) {
  const groups=groupDirectoryRows(rows);
  const changes: Change[]=[];
  const consumed=new Set<string>();
  const byStreet=new Map<string,Group[]>();
  for(const g of groups.values()) byStreet.set(g.streetKey,[...(byStreet.get(g.streetKey)??[]),g]);
  const existingKeys=new Map<string,Property[]>();
  for(const p of existing){ const k=addressParts(p.address,p.unit).key; existingKeys.set(k,[...(existingKeys.get(k)??[]),p]); }
  const allGroups=[...groups.values()];
  const properties=existing.map(p=>{
    const a=addressParts(p.address,p.unit), group=groups.get(a.key), siblings=byStreet.get(a.streetKey)??[];
    let status: DirectoryEvidence['status']|null=null, reason='', names:string[]=[], confirmedUnit:string|undefined;
    let move: DirectoryMove|undefined;
    const matchedGroups=allGroups.filter(g=>possibleNameMatch(p,g.members));
    // Missing data is a detail correction, even when several households share a building
    // and have blank units. Require an exclusive, unclaimed name match in both directions.
    const blankPeers=existingKeys.get(a.key)??[];
    const candidate=!a.unit&&!manualConflict(p)&&knownWard(p)&&matchedGroups.length===1 ? matchedGroups[0] : undefined;
    const fill=candidate&&candidate.streetKey===a.streetKey&&candidate.unit&&!existingKeys.has(candidate.key)&&
      blankPeers.filter(peer=>possibleNameMatch(peer,candidate.members)).length===1 ? candidate : undefined;
    if(fill){
      consumed.add(fill.key);confirmedUnit=fill.unit;names=fill.members;status='listed';
      reason='Existing household matched at the same building; previously missing apartment supplied.';
    } else if(group){
      consumed.add(group.key);
      const occupants=existingKeys.get(a.key)??[];
      names=group.members;
      if(manualConflict(p)){ status='review'; reason='Manual move or affiliation flag kept; directory lists this address.'; }
      else if(occupants.length>1 || !possibleNameMatch(p,names)){ status='review'; reason='Current directory names need to be matched to the household at this address.'; }
      else { status='listed'; reason='Current directory lists this household at the exact address and unit.'; }
    } else if(siblings.length && (!a.unit || siblings.some(g=>!g.unit))) {
      if(knownWard(p)){status='review';reason='Building matched but an apartment is missing or ambiguous.';}
    } else if(knownWard(p) || p.directoryEvidence?.status==='not_listed') {
      status='not_listed';reason='No member is listed at this exact address/unit in the complete directory; verify current occupants.';
    }
    // A different known address or known apartment is not a cosmetic correction.
    // Keep the original address record/pin; log the directory-reported change for review only
    // when the name identifies one distinct current address. Do not log a fill of a blank unit.
    const target=matchedGroups.length===1?matchedGroups[0]:undefined;
    if(!fill && knownWard(p) && !manualConflict(p) && target && target.key!==a.key &&
       (target.streetKey!==a.streetKey || (!!a.unit && !!target.unit)) &&
       (!group || !possibleNameMatch(p,group.members)) &&
       !siblings.some(g=>!g.unit&&possibleNameMatch(p,g.members))) {
      const previouslyListed = p.directoryEvidence?.status==='listed' || !p.directoryEvidence;
      const last=p.directoryMoves?.at(-1);
      const sameTarget=last && addressParts(last.toAddress,last.toUnit).key===target.key;
      if(previouslyListed||!sameTarget) move={date,fromAddress:p.address,fromUnit:a.unit||undefined,toAddress:target.address,toUnit:target.unit||undefined};
      status=status==='not_listed'?'not_listed':'review';
      reason=`Directory lists the matching household at ${target.address}${target.unit?' · Apt '+target.unit:''}. Verify this address change; preserve the original pin and history.`;
    }
    if(!status) return p;
    changes.push({id:p.id,address:p.address,unit:confirmedUnit??p.unit,status,names,reason,...(confirmedUnit?{kind:'detail_correction' as const}:move?{kind:'directory_move' as const}:{})});
    // Directory evidence is distinct from manual membership and flags; never erase manual notes, visits, follow-ups or move reports.
    return {...p,...(confirmedUnit?{unit:confirmedUnit,householdFlags:(p.householdFlags??[]).filter(f=>f!=='apartment_needed')}:{}),...(move?{directoryMoves:[...(p.directoryMoves??[]),move]}:{}),directoryEvidence:{date,status,members:names,reason}};
  });
  const newListings=[...groups.values()].filter(g=>!consumed.has(g.key)).map(g=>{
    const ambiguous=properties.some(p=>{const a=addressParts(p.address,p.unit);return a.streetKey===g.streetKey&&(!a.unit||!g.unit);});
    return {...g,ambiguous};
  });
  return {properties,changes,newListings};
}
