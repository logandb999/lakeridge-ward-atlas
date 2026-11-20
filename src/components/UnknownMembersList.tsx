import { residencyStatus, RESIDENCY_STATUSES } from '../lib/unknownMemberStatus';
import { UnknownMemberCard, type UpdateUnknownMember } from './UnknownMemberCard';
import { useMemo, useState } from 'react';
import type { Property } from '../types';
import { hasMapLocation } from '../lib/propertyLocations';

export function UnknownMembersList({ properties, onSelectProperty, onUpdateMember }: { properties: Property[]; onSelectProperty: (id: string) => void; onUpdateMember: UpdateUnknownMember }) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const rows = useMemo(() => properties.flatMap(property => (property.unknownMembers ?? []).map(member => ({ property, member })))
    .sort((a, b) => a.member.sourceRow - b.member.sourceRow), [properties]);
  const filtered = rows.filter(({ member }) => (statusFilter === 'all' || residencyStatus(member) === statusFilter) &&
    [member.name, member.address, member.email, member.phone, member.notes, member.assignedTo, RESIDENCY_STATUSES[residencyStatus(member)]].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="flex-1 overflow-y-auto p-4 sm:p-6" aria-label="Unknown members list">
    <div className="mb-5 flex flex-wrap items-center gap-3">
      <h2 className="text-xl font-bold">Unknown members</h2>
      <span className="text-sm text-slate-500">{filtered.length} of {rows.length} members</span>
      <input aria-label="Search unknown members" placeholder="Search name, address, notes…" value={search} onChange={event => setSearch(event.target.value)} className="rounded-lg border p-2 text-sm dark:bg-slate-800" />
      <label className="text-sm">Residency status: <select value={statusFilter} onChange={event => setStatusFilter(event.target.value)} className="rounded-lg border p-2 dark:bg-slate-800">
        <option value="all">All members</option>{Object.entries(RESIDENCY_STATUSES).map(([value, label]) => <option key={value} value={value}>{label} ({rows.filter(({ member }) => residencyStatus(member) === value).length})</option>)}
      </select></label>
    </div>
    <p className="mb-4 text-sm text-slate-500">Keep residency status, contact details, and notes up to date here. Changes save to the shared app. Confirmed and moved members remain in this list for history.</p>
    {!filtered.length && <p className="py-8 text-sm text-slate-500">No members match these filters.</p>}
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{filtered.map(({ member, property }) => <UnknownMemberCard key={`${property.id}:${member.sourceRow}`} member={member} property={property} onUpdateMember={onUpdateMember}>
      <button onClick={() => onSelectProperty(property.id)} className="mt-4 rounded-lg border px-3 py-2 text-sm font-semibold text-blue-600 dark:text-blue-300">View household{hasMapLocation(property) ? ' on map' : ' · location needed'}</button>
    </UnknownMemberCard>)}</div>
  </section>;
}
