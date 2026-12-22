import type { VercelRequest,VercelResponse } from '@vercel/node';
import { neon } from '@neondatabase/serverless';
import { randomUUID } from 'node:crypto';
import { requireAdmin } from '../src/server/auth.js';
import { addressParts, groupDirectoryRows, planDirectoryRefresh, validateDirectoryRows } from '../src/lib/directoryRefresh.js';
import { stripCachedLocations } from '../src/lib/propertyLocations.js';
import type { Property } from '../src/types/index';

export default async function handler(req: VercelRequest,res: VercelResponse){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
  if(!await requireAdmin(req,res))return;
  const {rows:input,date,complete,action,revision,addNew}=req.body??{};
  if(complete!==true || !['preview','apply'].includes(action) || typeof date!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10)!==date || Date.parse(date)>Date.now()+86400000)
    return res.status(400).json({error:'Confirm a complete, dated directory export.'});
  let rows;
  try{rows=validateDirectoryRows(input);}catch(e){return res.status(400).json({error:(e as Error).message});}
  try{
    if(!process.env.DATABASE_URL)throw Error('Unavailable');
    const sql=neon(process.env.DATABASE_URL);
    const loaded=await sql`SELECT revision,data FROM atlas_state WHERE id=1`;
    if(!loaded.length)throw Error('Unavailable');
    const existing=loaded[0].data as Property[];
    const last=existing.reduce((max,p)=>p.directoryEvidence?.date && p.directoryEvidence.date>max?p.directoryEvidence.date:max,'');
    if(last && date<last)return res.status(409).json({error:'This export is older than the last directory refresh.'});
    const known=new Set(existing.filter(p=>p.wardMembership?.status==='our_ward'||p.directoryEvidence?.status==='listed').map(p=>addressParts(p.address,p.unit).key));
    if(known.size>=10 && groupDirectoryRows(rows).size<Math.ceil(known.size*0.60))return res.status(400).json({error:'This file covers far fewer addresses than the existing ward directory. Check that it is the complete unfiltered ward export before applying.'});
    const plan=planDirectoryRefresh(existing,rows,date);
    const preview={revision:loaded[0].revision,memberCount:rows.length,changes:plan.changes,newListings:plan.newListings};
    if(action==='preview')return res.status(200).json(preview);
    if(revision!==loaded[0].revision)return res.status(409).json({error:'The atlas changed. Refresh and preview again before applying.'});
    const additions: Property[]=addNew===true?plan.newListings.filter(g=>!g.ambiguous).map(g=>({
      id:randomUUID(),address:g.address,unit:g.unit||undefined,zone:'Unassigned',parcelNumber:'',
      occupantSummary:g.members.join(' / '),occupantState:'unknown',tags:[],
      householdFlags:['verify_address','verify_residency','verify_boundary'],
      wardMembership:{status:'our_ward'},directoryEvidence:{date,status:'listed',members:g.members,reason:'Current directory lists members at this new address. Verify the location and actual occupants.'},
      followUps:[],visitLogs:[],updatedAt:new Date().toISOString()
    })): [];
    const properties=stripCachedLocations([...plan.properties,...additions]);
    const backupId=randomUUID();
    const saved=await sql`WITH backup AS (
      INSERT INTO atlas_import_backups (id,revision,data)
      SELECT ${backupId},revision,${JSON.stringify(stripCachedLocations(existing,true))}::jsonb FROM atlas_state WHERE id=1 AND revision=${revision} RETURNING id
    ) UPDATE atlas_state SET data=${JSON.stringify(properties)}::jsonb, revision=revision+1 WHERE id=1 AND revision=${revision} AND EXISTS(SELECT 1 FROM backup) RETURNING revision`;
    if(!saved.length)return res.status(409).json({error:'The atlas changed; nothing applied. Preview again.'});
    return res.status(200).json({revision:saved[0].revision,added:additions.length,changed:plan.changes.length,backupId});
  }catch{return res.status(503).json({error:'Directory refresh unavailable. No further changes were attempted; reload the atlas to verify.'});}
}
