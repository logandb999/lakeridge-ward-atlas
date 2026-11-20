import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { Property, ResidencyStatus, UnknownMember, UnknownMemberEdits } from '../types';
import { residencyStatus, RESIDENCY_STATUSES } from '../lib/unknownMemberStatus';

export type UpdateUnknownMember = (propertyId: string, sourceRow: number, edits: UnknownMemberEdits) => void;

function MemberEditor({ member, onSave, onClose }: { member: UnknownMember; onSave: (edits: UnknownMemberEdits) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [edits, setEdits] = useState<UnknownMemberEdits>(() => ({ residencyStatus: residencyStatus(member), email: member.email, phone: member.phone, notes: member.notes, assignedTo: member.assignedTo }));
  const [error, setError] = useState('');
  useEffect(() => { dialog.current?.showModal(); }, []);
  const dirty = edits.residencyStatus !== residencyStatus(member) || ['email', 'phone', 'notes', 'assignedTo'].some(key => edits[key] !== member[key]);
  const close = () => { if (!dirty || window.confirm('Discard the unsaved member changes?')) onClose(); };
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const inputClass = 'mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm dark:border-slate-700 dark:bg-slate-800';
  return <dialog ref={dialog} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); close(); }} className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-xl backdrop:bg-slate-900/60 dark:border-slate-700 dark:bg-slate-900 dark:text-white">
    <form onSubmit={event => { event.preventDefault(); try { onSave(edits); onClose(); } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not update the member.'); } }} className="space-y-4">
      <h2 id={titleId} className="text-lg font-bold">Update {member.name}</h2>
      <p className="text-sm text-slate-500">Recorded address: {member.address || 'Address needed'}</p>
      <label className="block text-sm font-semibold">Residency status<select autoFocus value={edits.residencyStatus} onChange={event => setEdits(current => ({ ...current, residencyStatus: event.target.value as ResidencyStatus }))} className={inputClass}>
        {Object.entries(RESIDENCY_STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <p className="text-xs text-slate-500">Confirm whether this person lives at the recorded address. If they moved, add their new address in the notes. Household map locations and contact restrictions are managed separately.</p>
      <label className="block text-sm font-semibold">Phone<input type="tel" maxLength={10000} value={edits.phone} onChange={event => setEdits(current => ({ ...current, phone: event.target.value }))} className={inputClass} /></label>
      <label className="block text-sm font-semibold">Email<input type="email" maxLength={10000} value={edits.email} onChange={event => setEdits(current => ({ ...current, email: event.target.value }))} className={inputClass} /></label>
      <label className="block text-sm font-semibold">Who will reach out<input maxLength={10000} value={edits.assignedTo} onChange={event => setEdits(current => ({ ...current, assignedTo: event.target.value }))} className={inputClass} /></label>
      <label className="block text-sm font-semibold">Notes<textarea rows={4} maxLength={10000} value={edits.notes} onChange={event => setEdits(current => ({ ...current, notes: event.target.value }))} className={inputClass} /></label>
      {error && <p role="alert" className="text-sm text-rose-600 dark:text-rose-300">{error}</p>}
      <div className="flex justify-end gap-2"><button type="button" onClick={close} className="rounded-lg border px-4 py-2 text-sm">Cancel</button><button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">Save changes</button></div>
    </form>
  </dialog>;
}

export function UnknownMemberCard({ member, property, onUpdateMember, children }: { member: UnknownMember; property: Property; onUpdateMember: UpdateUnknownMember; children?: ReactNode }) {
  const [editing, setEditing] = useState<UnknownMember | null>(null);
  const status = residencyStatus(member);
  const badge = status === 'confirmed_here' ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' : status === 'moved' ? 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200' : 'bg-purple-50 text-purple-800 dark:bg-purple-950 dark:text-purple-200';
  return <section aria-label={`Member verification: ${member.name}`} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
    <h3 className="font-bold">{member.name}</h3><p className="mt-1 text-sm text-slate-500">{member.address || 'Address needed'}</p>
    <p className={`my-3 inline-block rounded-lg px-2 py-1 text-xs font-semibold ${badge}`}>{RESIDENCY_STATUSES[status]}</p>
    {property.householdFlags?.includes('do_not_contact') && <p className="mb-3 rounded-lg bg-rose-100 p-2 text-sm font-bold text-rose-900 dark:bg-rose-950 dark:text-rose-100">Do not contact</p>}
    {member.notes && <p className="whitespace-pre-wrap break-words text-sm">{member.notes}</p>}
    <dl className="mt-3 space-y-1 text-sm">
      {member.phone && <div><dt className="inline font-semibold">Phone: </dt><dd className="inline">{member.phone}</dd></div>}
      {member.email && <div className="break-all"><dt className="inline font-semibold">Email: </dt><dd className="inline">{member.email}</dd></div>}
      {member.assignedTo && <div><dt className="inline font-semibold">Who will reach out: </dt><dd className="inline">{member.assignedTo}</dd></div>}
    </dl>
    {member.updatedAt && <p className="mt-3 text-xs text-slate-500">Updated {new Date(member.updatedAt).toLocaleString()}{member.updatedBy ? ` by ${member.updatedBy}` : ''}</p>}
    <div className="mt-4 flex flex-wrap gap-2"><button type="button" onClick={() => setEditing(structuredClone(member))} className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white">Update member</button>{children}</div>
    {editing && <MemberEditor member={editing} onSave={edits => onUpdateMember(property.id, member.sourceRow, edits)} onClose={() => setEditing(null)} />}
  </section>;
}
