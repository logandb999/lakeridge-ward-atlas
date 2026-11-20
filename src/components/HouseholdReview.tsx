import { useEffect, useMemo, useState } from 'react';
import { BudgetedGoogleMap } from './BudgetedGoogleMap';
import { hasReviewGeocode, type BoundaryAssessment, type HouseholdReviewDecision, type HouseholdReviewRecord } from '../lib/householdReview';
import type { LocationReviewRecord } from '../lib/locationReview';

const assessmentLabels = { inside: 'Appears inside', outside: 'Appears outside', uncertain: 'Boundary uncertain' };
const decisionLabels = { pending: 'Not reviewed', include: 'Include', exclude: 'Exclude', hold: 'On hold' };
const buttonStyle = 'rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50 dark:border-slate-600';

async function request(method: 'GET' | 'POST' | 'PATCH', body?: unknown) {
  const response = await fetch('/api/household-review', { method, credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(25000) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Could not load the household review.');
  return result;
}

export function HouseholdReview({ apiKey, colorScheme, onDirtyChange }: {
  apiKey: string; colorScheme: 'LIGHT' | 'DARK'; onDirtyChange: (dirty: boolean) => void;
}) {
  const [records, setRecords] = useState<HouseholdReviewRecord[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [assessment, setAssessment] = useState<'all' | BoundaryAssessment>('all');
  const [decisionFilter, setDecisionFilter] = useState<'all' | HouseholdReviewDecision>('all');
  const [batch, setBatch] = useState('all');
  const [search, setSearch] = useState('');
  const [decision, setDecision] = useState<HouseholdReviewDecision>('pending');
  const [address, setAddress] = useState('');
  const [unit, setUnit] = useState('');
  const [label, setLabel] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState('');
  const [showMap, setShowMap] = useState(false);
  const selected = records.find(row => row.id === selectedId);
  const dirty = !!selected && (decision !== selected.decision || note !== selected.reviewNote ||
    address !== (selected.reviewedAddress ?? selected.address) || unit !== (selected.reviewedUnit ?? selected.unit) ||
    label !== (selected.reviewedHouseholdLabel ?? selected.householdLabel));
  const counts = records.reduce((total, row) => { total[row.decision]++; return total; }, { pending: 0, include: 0, exclude: 0, hold: 0 });
  const batches = [...new Map(records.map(row => [row.batchId, row.batchLabel])).entries()];
  const visible = records.filter(row => (batch === 'all' || row.batchId === batch) && (assessment === 'all' || row.assessment === assessment) &&
    (decisionFilter === 'all' || row.decision === decisionFilter) &&
    `${row.householdLabel} ${row.displayedGroups.flat().join(' ')} ${row.address} ${row.unit} ${row.reviewedAddress ?? ''} ${row.reviewedHouseholdLabel ?? ''}`.toLowerCase().includes(search.toLowerCase().trim()));
  const mappedLocations = useMemo<LocationReviewRecord[]>(() => visible.filter(row => hasReviewGeocode(row)).map(row => ({
    id: row.id, address: `${row.address}${row.unit ? ` · Unit ${row.unit}` : ''}`, householdIds: [row.id], coordinates: row.geocode!.coordinates,
    expiresAt: row.geocode!.expiresAt!, precision: row.geocode!.precision ?? '', status: 'pending', revision: row.revision, sourceWard: row.sourceWard,
  })), [visible]);

  useEffect(() => {
    let active = true;
    request('GET').then(result => { if (active) setRecords(result.records); }).catch(error => { if (active) setMessage(error.message); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, []);
  useEffect(() => { onDirtyChange(dirty || busy); return () => onDirtyChange(false); }, [dirty, busy, onDirtyChange]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (dirty) { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const canLeave = () => !dirty || window.confirm('Discard the unsaved review changes?');
  function choose(id: string) {
    if (busy || !canLeave()) return;
    const row = records.find(item => item.id === id);
    if (!row) return;
    setSelectedId(id); setDecision(row.decision); setAddress(row.reviewedAddress ?? row.address); setUnit(row.reviewedUnit ?? row.unit);
    setLabel(row.reviewedHouseholdLabel ?? row.householdLabel); setNote(row.reviewNote); setMessage('');
  }
  async function reload() {
    if (!canLeave()) return;
    setBusy(true); setMessage('');
    try { const result = await request('GET'); setRecords(result.records); setSelectedId(''); }
    catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  }
  async function save() {
    if (!selected) return;
    setBusy(true); setMessage('');
    try {
      const result = await request('PATCH', { id: selected.id, revision: selected.revision, decision,
        reviewedAddress: address, reviewedUnit: unit, reviewedHouseholdLabel: label, reviewNote: note });
      setRecords(rows => rows.map(row => row.id === selected.id ? result.record : row));
      setSelectedId(''); setMessage('Review saved. Live map households have not been changed.');
    } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  }
  async function upload(file?: File) {
    if (!file || !canLeave()) return;
    setBusy(true); setMessage('');
    try {
      if (file.size > 2_000_000) throw new Error('Choose a review file smaller than 2 MB.');
      const result = await request('POST', JSON.parse(await file.text()));
      const loaded = await request('GET'); setRecords(loaded.records); setSelectedId('');
      setMessage(`${result.added} cards loaded; ${result.preserved} existing cards and saved decisions preserved. Available geosearch results updated.`);
    } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  }
  function exportReviews() {
    const content = records.map(({ geocode, ...row }) => ({ ...row, geocode: geocode ? { provider: geocode.provider, placeIds: geocode.placeIds } : undefined }));
    const url = URL.createObjectURL(new Blob([JSON.stringify({ format: 'atlas-household-review-decisions-v1', records: content }, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = 'household-review-decisions.json'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <div className="flex h-full min-h-0 flex-col overflow-y-auto bg-slate-50 dark:bg-slate-950">
    <header className="space-y-3 border-b border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="text-xl font-bold">Review Spanish ward households</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-300">Review the captured names and addresses against the official Lakeridge 3rd Ward outline. Suggestions are visual assessments. Your decisions start as not reviewed.</p></div>
        <div className="flex flex-wrap gap-2"><button disabled={busy} className={buttonStyle} onClick={() => void reload()}>Reload review</button>
          <button disabled={busy || !records.length} className={buttonStyle} onClick={exportReviews}>Download decisions</button></div>
      </div>
      <p className="text-sm font-medium">{records.length} captured cards · {counts.pending} not reviewed · {counts.include} included · {counts.exclude} excluded · {counts.hold} on hold</p>
      <p className="text-sm text-slate-600 dark:text-slate-300">Saving a decision does not import a household. This map capture may miss hidden or unloaded pins, and missing apartment numbers still need verification.</p>
      <div className="flex flex-wrap gap-3">
        <label className="min-w-44 flex-1 text-xs font-semibold">Search names or addresses<input className="mt-1 block w-full rounded-lg border p-2 text-sm dark:bg-slate-800" value={search} onChange={event => setSearch(event.target.value)} /></label>
        <label className="text-xs font-semibold">Boundary suggestion<select value={assessment} onChange={event => setAssessment(event.target.value as typeof assessment)} className="mt-1 block rounded-lg border p-2 text-sm dark:bg-slate-800"><option value="all">All suggestions</option>{Object.entries(assessmentLabels).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
        <label className="text-xs font-semibold">Your decision<select value={decisionFilter} onChange={event => setDecisionFilter(event.target.value as typeof decisionFilter)} className="mt-1 block rounded-lg border p-2 text-sm dark:bg-slate-800"><option value="all">All decisions</option>{Object.entries(decisionLabels).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
        {batches.length > 1 && <label className="text-xs font-semibold">Capture batch<select value={batch} onChange={event => setBatch(event.target.value)} className="mt-1 block rounded-lg border p-2 text-sm dark:bg-slate-800"><option value="all">All batches</option>{batches.map(([id, text]) => <option value={id} key={id}>{text}</option>)}</select></label>}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-xs"><details><summary className="cursor-pointer font-semibold">Load a prepared capture</summary><input aria-label="Load prepared household review" type="file" accept=".json,application/json" disabled={busy} className="mt-2 max-w-full" onChange={event => { void upload(event.target.files?.[0]); event.target.value = ''; }} /></details>
        <button aria-pressed={showMap} disabled={!apiKey} className="font-semibold text-blue-700 dark:text-blue-300" onClick={() => setShowMap(value => !value)}>{showMap ? 'Hide address map' : 'Show address map'}</button>
        <span>{mappedLocations.length} of {visible.length} visible cards have a current pin. The official boundary has not been added to this map.</span></div>
      {message && <p role="status" className="rounded-lg bg-slate-100 p-3 text-sm dark:bg-slate-800">{message}</p>}
    </header>
    {showMap && <div className="relative h-80 shrink-0 border-b border-slate-200 dark:border-slate-800">
      <BudgetedGoogleMap apiKey={apiKey} colorScheme={colorScheme} properties={[]} selectedPropertyId={null} onSelectProperty={() => {}}
        filter={{ searchQuery: '', status: 'all', role: 'all', category: 'all' }}
        locationReview={{ locations: mappedLocations, selectedId, draft: selected && hasReviewGeocode(selected) ? selected.geocode!.coordinates! : null,
          onSelect: choose, onMove: () => {}, readOnly: true, markerTitle: row => `${row.address} — address lookup; boundary not verified` }} />
    </div>}
    {showMap && <p className="border-b border-slate-200 px-4 py-2 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">Purple diamonds identify Spanish ward households. On this review map, the small dot shows location-review status, not a follow-up task. Boundary inclusion still requires review.</p>}
    <div className="grid min-h-0 flex-1 md:grid-cols-[minmax(250px,36%)_1fr]">
      <section className="max-h-80 overflow-y-auto border-b border-slate-200 p-3 dark:border-slate-800 md:max-h-none md:border-r" aria-label="Captured household cards">
        <p className="mb-2 text-xs text-slate-500">{busy ? 'Loading or saving…' : `${visible.length} cards shown`}</p>
        <ul className="space-y-2">{visible.map(row => <li key={row.id}><button disabled={busy} aria-pressed={selectedId === row.id} onClick={() => choose(row.id)} className={`w-full rounded-xl border bg-white p-3 text-left text-sm dark:bg-slate-900 ${selectedId === row.id ? 'border-blue-600 ring-1 ring-blue-600' : 'border-slate-200 dark:border-slate-700'}`}>
          <strong className="block break-words">{row.reviewedHouseholdLabel ?? row.householdLabel}</strong>
          <span className="block">{row.reviewedAddress ?? row.address}{(row.reviewedUnit ?? row.unit) ? ` · Unit ${row.reviewedUnit ?? row.unit}` : ''}</span>
          <span className="mt-2 block text-xs text-slate-600 dark:text-slate-300">Suggestion: {assessmentLabels[row.assessment]} · Your decision: {decisionLabels[row.decision]}</span>
        </button></li>)}</ul>
        {!busy && !visible.length && <p className="p-3 text-sm">{records.length ? 'No cards match these filters.' : 'No capture has been loaded yet. Use “Load a prepared capture” to add the review batch.'}</p>}
      </section>
      <section aria-label="Selected household review" className="overflow-y-auto p-4 sm:p-6">
        {!selected ? <p className="text-sm text-slate-500">Select a card to check its source details, correct an address or unit, and save your decision.</p> : <div className="mx-auto max-w-2xl space-y-5">
          <div><h2 className="text-xl font-bold">{selected.householdLabel}</h2><p className="mt-1 text-sm">{selected.address}{selected.unit ? ` · Unit ${selected.unit}` : ''}<br />{selected.city}, {selected.state} {selected.postalCode}</p>
            <p className="mt-2 text-xs text-slate-500">{selected.sourceWard} · {selected.batchLabel}</p></div>
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100"><strong>Suggestion: {assessmentLabels[selected.assessment]}</strong><p className="mt-1">{selected.assessmentReason}</p></div>
          <div className="text-sm"><h3 className="font-semibold">Geosearch</h3><p>{selected.geocode && hasReviewGeocode(selected) ? `${selected.geocode.status === 'matched_building' ? 'Rooftop building match' : 'Location needs review'} · ${selected.geocode.precision || 'Precision not provided'}` : 'Awaiting a current address lookup'}</p>
            {selected.geocode && hasReviewGeocode(selected) && <p className="mt-1 font-mono text-xs">{selected.geocode.coordinates!.lat.toFixed(7)}, {selected.geocode.coordinates!.lng.toFixed(7)}</p>}
            {selected.geocode && <p className="mt-1 text-xs text-slate-500">{selected.geocode.reason}</p>}
            {address !== selected.address && <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">The pin uses the source address. Your corrected address will need a fresh lookup.</p>}</div>
          {!!selected.displayedGroups.length && <div className="text-sm"><h3 className="font-semibold">Names displayed on the source card</h3>{selected.displayedGroups.map((group, index) => <p className="mt-1" key={index}>{group.join(' · ')}</p>)}</div>}
          {!!selected.sourceNotes.length && <div className="text-sm"><h3 className="font-semibold">Source uncertainties</h3><ul className="mt-1 list-disc space-y-1 pl-5">{selected.sourceNotes.map((text, index) => <li key={index}>{text}</li>)}</ul></div>}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
            <h3 className="font-semibold">Your review</h3>
            <label className="block text-sm">Household label<input value={label} maxLength={1500} disabled={busy} onChange={event => setLabel(event.target.value)} className="mt-1 block w-full rounded-lg border p-2 dark:bg-slate-800" /></label>
            <div className="grid gap-3 sm:grid-cols-[1fr_110px]"><label className="block text-sm">Street address<input value={address} maxLength={300} disabled={busy} onChange={event => setAddress(event.target.value)} className="mt-1 block w-full rounded-lg border p-2 dark:bg-slate-800" /></label>
              <label className="block text-sm">Unit<input value={unit} maxLength={100} disabled={busy} onChange={event => setUnit(event.target.value)} className="mt-1 block w-full rounded-lg border p-2 dark:bg-slate-800" /></label></div>
            <label className="block text-sm">Decision<select value={decision} disabled={busy} onChange={event => setDecision(event.target.value as HouseholdReviewDecision)} className="mt-1 block w-full rounded-lg border p-2 dark:bg-slate-800">{Object.entries(decisionLabels).map(([value, text]) => <option value={value} key={value}>{text}</option>)}</select></label>
            <label className="block text-sm">Review note<textarea value={note} maxLength={2000} disabled={busy} onChange={event => setNote(event.target.value)} className="mt-1 block min-h-24 w-full rounded-lg border p-2 dark:bg-slate-800" /></label>
            <button disabled={busy || !dirty || !address.trim() || !label.trim()} onClick={() => void save()} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Saving…' : 'Save review'}</button>
            {selected.reviewedAt && <p className="text-xs text-slate-500">Last saved {new Date(selected.reviewedAt).toLocaleString()}</p>}
          </div>
          <details className="text-xs text-slate-500"><summary className="cursor-pointer">Capture limits and boundary rule</summary><p className="mt-2">{selected.boundaryRule}</p><p className="mt-2">{selected.coverage}</p></details>
        </div>}
      </section>
    </div>
  </div>;
}
