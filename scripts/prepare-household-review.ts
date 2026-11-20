import fs from 'node:fs/promises';
import path from 'node:path';
import { parseAddressQuery } from '../src/lib/addressMatching.js';
import { buildingQueryKey, expireGoogleCacheEntry } from '../src/lib/googleGeocoding.js';
import { parseHouseholdReviewUpload } from '../src/lib/householdReview.js';

const folder = path.resolve(process.argv.find(arg => arg.startsWith('--folder='))?.slice(9) ?? '.private/spanish-ward-review');
const batchId = process.argv.find(arg => arg.startsWith('--batch='))?.slice(8) ?? 'spanish-member-tools-initial';
const capture = JSON.parse(await fs.readFile(path.join(folder, 'capture.json'), 'utf8'));
const records = capture.records.map((row: any) => {
  const displayedGroups = row.displayedHouseholdGroups ?? (row.displayedMembers.length ? [row.displayedMembers] : []);
  return { sourceId: row.captureId, address: row.address, unit: row.unit ?? '', city: row.city, state: row.state, postalCode: row.postalCode,
    householdLabel: row.householdLabel || row.displayedMembers.join(' / '), displayedGroups,
    assessment: row.finalDecision === 'retain_in_visual_review_draft' ? 'inside' : row.finalDecision === 'exclude_visual_boundary_comparison' ? 'outside' : 'uncertain',
    assessmentReason: row.boundaryReviewReason || row.scopeAssessment, sourceNotes: row.reviewNotes ?? [] };
});
const upload = { format: 'atlas-household-review-v1', batchId, batchLabel: 'Spanish ward · Initial Member Tools capture',
  sourceWard: capture.sourceWard, boundaryRule: capture.scope.finalRule, coverage: capture.coverage, records };
const households = records.map((row: any) => {
  // Reorder an explicitly transcribed street number for lookup only; retain the original address in the review.
  const street = row.address.replace(/^Virginia Circle (\d+)$/i, '$1 Virginia Circle');
  const sourceAddress = `${street}, ${row.city}, ${row.state} ${row.postalCode}`;
  const query = parseAddressQuery(sourceAddress);
  if (!query) throw new Error(`Source ${row.sourceId} needs manual address parsing.`);
  return { previewId: row.sourceId, sourceAddress, query };
});
await fs.writeFile(path.join(folder, 'location-queue.json'), JSON.stringify({ households }, null, 2) + '\n', { mode: 0o600 });
// Reuse unexpired results for exactly matching building queries, without extending their original expiry.
const cachePath = path.join(folder, 'google-geocoding-results.json');
let own: any = { entries: [] };
try { own = JSON.parse(await fs.readFile(cachePath, 'utf8')); } catch (error: any) { if (error.code !== 'ENOENT') throw error; }
const entries = new Map(own.entries.map((entry: any) => [entry.queryKey, expireGoogleCacheEntry(entry)]));
const needed = new Set(households.map((row: any) => buildingQueryKey(row.query)));
try {
  const prior = JSON.parse(await fs.readFile('.private/ward-import-2026-11-08/google-geocoding-results.json', 'utf8'));
  for (const entry of prior.entries) if (needed.has(entry.queryKey) && !entries.has(entry.queryKey)) entries.set(entry.queryKey, expireGoogleCacheEntry(entry));
} catch (error: any) { if (error.code !== 'ENOENT') throw error; }
await fs.writeFile(cachePath, JSON.stringify({ ...own, entries: [...entries.values()] }, null, 2) + '\n', { mode: 0o600 });
for (let index = 0; index < records.length; index++) {
  const entry: any = entries.get(buildingQueryKey(households[index].query));
  if (!entry) continue;
  records[index].geocode = { provider: 'google_geocoding', status: entry.status, coordinates: entry.coordinates,
    expiresAt: entry.expiresAt, reason: entry.reason, precision: entry.diagnostics?.locationType ?? '', placeIds: entry.placeIds ?? [] };
}
parseHouseholdReviewUpload(upload);
await fs.writeFile(path.join(folder, 'household-review-upload.json'), JSON.stringify(upload, null, 2) + '\n', { mode: 0o600 });
console.log(JSON.stringify({ cards: records.length, uniqueBuildingQueries: needed.size, cachedBuildingQueries: entries.size, uploaded: false, geocodingRequests: 0 }));
