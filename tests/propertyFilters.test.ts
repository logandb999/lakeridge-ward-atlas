import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultAddressFilters as base, matchesPropertyFilters as matches, activeFilterCount } from '../src/lib/propertyFilters';
import type { Property, FollowUpItem } from '../src/types';
const p = { id:'test', zone:'Unassigned', parcelNumber:'test', occupantState:'occupied', updatedAt:'2026-01-01', address:'100 Test Street', unit:'Apt 4', occupantSummary:'Sample Household', tags:[], householdFlags:['apartment_needed'], wardMembership:{status:'our_ward'}, followUps:[{assignedRole:'bishopric',assignedToName:'Test Leader',status:'pending',dueDate:'2099-12-31'} as FollowUpItem], visitLogs:[] } as Property;
test('map and address list share search and combinations',()=>{
 assert.equal(matches(p,{...base,searchQuery:'test apt 4'}),true);
 assert.equal(matches(p,{...base,searchQuery:'not here'}),false);
 assert.equal(matches(p,{...base,assignedTo:'Test Leader'}),true);
 assert.equal(matches(p,{...base,assignedTo:'Other'}),false);
 assert.equal(matches(p,{...base,assignedTo:'Test Leader',role:'relief_society'}),false);
 assert.equal(matches(p,{...base,flag:'apartment_needed'}),true);
 assert.equal(matches(p,{...base,affiliation:'unknown'}),false);
 assert.equal(activeFilterCount({...base,assignedTo:'Test Leader',flag:'apartment_needed'}),2);
});
