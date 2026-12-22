import {test} from 'node:test';
import assert from 'node:assert/strict';
import {addressParts,directoryRowsFromTable,planDirectoryRefresh} from '../src/lib/directoryRefresh.js';
import {householdAffiliation} from '../src/lib/householdAffiliation.js';
import type {Property} from '../src/types/index';
function home(id:string, address:string,unit:string|undefined,occupantSummary:string, extras:Partial<Property>={}):Property {
  return {id,address,unit,occupantSummary,occupantState:'occupied',wardMembership:{status:'our_ward'},zone:'Unassigned',parcelNumber:'',tags:[],followUps:[],visitLogs:[],updatedAt:'2026-12-01T10:00:00Z',...extras};
}
test('accurate apartment identity across LCR and Atlas address formats',()=>{
  assert.equal(addressParts('1030 S OREM BLVD, OREM, UT','Apt 29').key,addressParts('1030 South Orem Boulevard Apt 29, Orem UT 84058-6981').key);
  assert.notEqual(addressParts('1030 S OREM BLVD, OREM, UT','Apt 29').key,addressParts('1030 South Orem Boulevard Apt 30, Orem UT 84058-6981').key);
  assert.notEqual(addressParts('1030 S Orem Blvd, Provo, UT').key,addressParts('1030 S Orem Blvd, Orem UT').key);
});
test('directory match, absent exact unit, preserved manual flag and ambiguous missing unit',()=>{
  const original=[
    home('still','1030 S Orem Blvd, Orem, UT','29','Example, Taylor'),
    home('old','1030 S Orem Blvd, Orem, UT','31','Example, Riley',{generalNotes:'Preserve this note'}),
    home('manual','1050 S Orem Blvd, Orem, UT','4','Person, Morgan',{householdFlags:['reported_moved','do_not_contact']}),
    home('ambiguous','1070 S Orem Blvd, Orem, UT','6','Person, Alex'),
  ];
  const rows=[
    {name:'Example, Taylor',address:'1030 S Orem Blvd Apt 29, Orem UT'},
    {name:'Person, Morgan',address:'1050 S Orem Blvd Apt 4, Orem UT'},
    {name:'Person, Alex',address:'1070 S Orem Blvd, Orem UT'},
    {name:'Example, Casey',address:'1080 S Orem Blvd Apt 12, Orem UT'},
  ];
  const p=planDirectoryRefresh(original,rows,'2027-01-03');
  assert.deepEqual(p.properties.map(x=>x.directoryEvidence?.status),['listed','not_listed','review','review']);
  assert.equal(p.properties[1].generalNotes,'Preserve this note');
  assert.deepEqual(p.properties[2].householdFlags,['reported_moved','do_not_contact']);
  assert.equal(householdAffiliation(p.properties[1]),'unknown');
  assert.equal(householdAffiliation(p.properties[2]),'unknown');
  assert.equal(p.newListings.find(x=>x.unit==='12')?.ambiguous,false);
  assert.equal(p.newListings.find(x=>!x.unit)?.ambiguous,true);
  assert.equal(original[0].directoryEvidence,undefined);
});
test('read only name/address columns, reject incomplete export rows',()=>{
  const header=['Name (Full Name)','Name (Last, First)','Birth Date','Address','Email'];
  assert.deepEqual(directoryRowsFromTable([['Member List'],header,['Example Taylor','Example, Taylor','private date','123 S 100 E, Orem UT','private email']]),[{name:'Example, Taylor',address:'123 S 100 E, Orem UT'}]);
  assert.throws(()=>directoryRowsFromTable([header,['Example Taylor','Example, Taylor','private date','','private email']]));
});

test('unique current name fills an empty apartment only when no other record claims it',()=>{
  const p=home('missing','1030 S Orem Blvd, Orem, UT',undefined,'Example, Taylor');
  const rows=[{name:'Example, Taylor',address:'1030 S Orem Blvd Apt 29, Orem UT'},{name:'Example, Riley',address:'1030 S Orem Blvd Apt 30, Orem UT'}];
  const plan=planDirectoryRefresh([p],rows,'2027-01-03');
  assert.equal(plan.properties[0].unit,'29');
  assert.equal(plan.properties[0].directoryEvidence?.status,'listed');
  assert.equal(plan.newListings.length,1);
  const conflict=planDirectoryRefresh([p,home('occupied','1030 S Orem Blvd, Orem, UT','29','Example, Taylor')],rows,'2027-01-03');
  assert.equal(conflict.properties[0].unit,undefined);
  assert.equal(conflict.properties[0].directoryEvidence?.status,'review');
});

test('two blank units in the same building fill independently by unique name; keep pins and all visit history',()=>{
  const pin={lat:40.2,lng:-111.6,x:20,y:30};
  const a=home('first','1030 S Orem Blvd, Orem, UT',undefined,'Sample, Morgan & Alex',{coordinates:pin,householdFlags:['apartment_needed','shared_address'],generalNotes:'Existing record'});
  const b=home('second','1030 S Orem Blvd, Orem, UT',undefined,'Other, Casey & Jordan',{householdFlags:['apartment_needed']});
  const rows=[{name:'Sample, Morgan',address:'1030 S Orem Blvd Apt 18, Orem UT'},{name:'Other, Jordan',address:'1030 S Orem Blvd Apt 42, Orem UT'}];
  const result=planDirectoryRefresh([a,b],rows,'2027-01-03');
  assert.deepEqual(result.properties.map(x=>x.unit),['18','42']);
  assert.deepEqual(result.properties[0].householdFlags,['shared_address']);
  assert.deepEqual(result.properties[1].householdFlags,[]);
  assert.equal(result.properties[0].id,'first');
  assert.strictEqual(result.properties[0].coordinates,pin);
  assert.strictEqual(result.properties[0].visitLogs,a.visitLogs);
  assert.equal(result.properties[0].directoryMoves,undefined);
  assert.equal(result.newListings.length,0);
  assert.ok(result.changes.every(c=>c.kind==='detail_correction'));
});
test('blank unit corrections refuse ambiguous candidates including a second blank household claiming same name',()=>{
  const a=home('first','1030 S Orem Blvd, Orem, UT',undefined,'Sample, Morgan');
  const b=home('second','1030 S Orem Blvd, Orem, UT',undefined,'Sample, Morgan');
  const rows=[{name:'Sample, Morgan',address:'1030 S Orem Blvd Apt 18, Orem UT'}];
  const result=planDirectoryRefresh([a,b],rows,'2027-01-03');
  assert.deepEqual(result.properties.map(x=>x.unit),[undefined,undefined]);
  assert.ok(result.properties.every(x=>!x.directoryMoves));
  assert.ok(result.properties.every(x=>x.directoryEvidence?.status==='review'));
});
test('a real known-unit change preserves original record and adds one directory-change history entry',()=>{
  const pin={lat:40.2,lng:-111.6,x:20,y:30};
  const p=home('old','1030 S Orem Blvd, Orem, UT','1','Sample, Morgan',{coordinates:pin});
  const rows=[{name:'Sample, Morgan',address:'1030 S Orem Blvd Apt 25, Orem UT'}];
  const result=planDirectoryRefresh([p],rows,'2027-01-03');
  assert.equal(result.properties[0].unit,'1');
  assert.strictEqual(result.properties[0].coordinates,pin);
  assert.equal(result.changes[0].kind,'directory_move');
  assert.equal(result.properties[0].directoryEvidence?.status,'not_listed');
  assert.equal(result.properties[0].directoryMoves?.[0].toUnit,'25');
  assert.equal(result.newListings[0].unit,'25');
  const repeat=planDirectoryRefresh(result.properties,rows,'2027-02-07');
  assert.equal(repeat.properties[0].directoryMoves?.length,1);
  const normalized=planDirectoryRefresh([p],[{name:'Sample, Morgan',address:'1030 South Orem Boulevard #1, Orem UT 84058'}],'2027-01-03');
  assert.equal(normalized.properties[0].directoryMoves,undefined);
});

test('shared first and middle names without the same surname cannot claim a blank apartment or move',()=>{
  const old=home('old','1070 S Orem Blvd, Orem, UT',undefined,'Sample, Mary Ann');
  const rows=[{name:'Other, Mary Ann',address:'1070 S Orem Blvd Apt 12, Orem UT'}];
  const plan=planDirectoryRefresh([old],rows,'2027-01-03');
  assert.equal(plan.properties[0].unit,undefined);
  assert.equal(plan.properties[0].directoryMoves,undefined);
  const married=home('married','1070 S Orem Blvd, Orem, UT',undefined,'Sample, Morgan K & Abigail');
  const ok=planDirectoryRefresh([married],[{name:'Sample, Abigail',address:'1070 S Orem Blvd Apt 12, Orem UT'}],'2027-01-03');
  assert.equal(ok.properties[0].unit,'12');
});
