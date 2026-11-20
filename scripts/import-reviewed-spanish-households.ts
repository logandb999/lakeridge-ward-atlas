import fs from 'node:fs/promises';
import { neon } from '@neondatabase/serverless';
import { prepareReviewedHouseholdImport } from '../src/lib/reviewedHouseholdImport';
import { planPropertyImport } from '../src/lib/propertyImport';
import { importProperties } from '../src/server/propertyImport';
import { LOCATION_REVIEWER_EMAIL } from '../src/lib/locationReview';

async function main() {
  if (!process.env.DATABASE_URL || process.env.ATLAS_APP_URL?.trim() !== 'https://lakeridge-ward-atlas.vercel.app' ||
    process.env.ATLAS_ALLOWED_EMAIL?.trim().toLowerCase() !== LOCATION_REVIEWER_EMAIL) throw new Error('Production target did not match.');
  const apply = process.argv.includes('--apply');
  const batchId = 'spanish-member-tools-initial';
  const sql = neon(process.env.DATABASE_URL);
  const rows = await sql`SELECT id, revision, data FROM atlas_household_review WHERE data->>'batchId' = ${batchId} ORDER BY id`;
  const records = rows.map(row => ({ ...row.data, id: row.id, revision: row.revision }));
  const prepared = prepareReviewedHouseholdImport(records, batchId);
  const [loaded] = await sql`SELECT revision, data FROM atlas_state WHERE id = 1`;
  if (!loaded) throw new Error('Production atlas is not initialized.');
  const plan = planPropertyImport(loaded.data, prepared.properties);
  console.log(JSON.stringify({ apply, approvedInside: prepared.properties.length, outsideExcluded: prepared.outside.length,
    uncertainNotImported: prepared.unresolved.length, additions: plan.additions.length, alreadyPresent: plan.skipped.length,
    conflicts: plan.conflicts.length, currentPins: prepared.properties.filter(p => p.coordinates).length,
    approximatePinsFlagged: prepared.properties.filter(p => p.householdFlags?.includes('verify_address')).length }));
  if (plan.conflicts.length) throw new Error('Household identity conflicts prevent import.');
  if (!apply) return;
  // Preserve the source, all corrections, and prior decision audit before any bulk changes.
  // Like other exports, this snapshot omits cached Google response fields.
  const folder = '.private/spanish-ward-review';
  await fs.mkdir(folder, { recursive: true, mode: 0o700 });
  const audit = records.map(({ geocode, ...row }) => ({ ...row, ...(geocode ? { geocodePlaceIds: geocode.placeIds } : {}) }));
  await fs.writeFile(`${folder}/pre-import-reviews-${Date.now()}.json`, JSON.stringify(audit, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
  const changed = await sql`UPDATE atlas_household_review r
    SET data = r.data || jsonb_build_object('decision', 'exclude',
      'reviewedBy', ${LOCATION_REVIEWER_EMAIL}::text, 'reviewedAt', ${new Date().toISOString()}::text,
      'reviewNote', concat_ws(E'\n', NULLIF(r.data->>'reviewNote', ''), 'Bulk excluded at reviewer request: Appears Outside households must not be imported.')),
      revision = r.revision + 1
    FROM jsonb_array_elements(${JSON.stringify(prepared.outside.map(row => ({ id: row.id, revision: row.revision })))}::jsonb) item
    WHERE r.id = item->>'id' AND r.revision = (item->>'revision')::integer AND r.data->>'decision' <> 'exclude'
    RETURNING r.id`;
  const fresh = await sql`SELECT id, revision, data FROM atlas_household_review WHERE data->>'batchId' = ${batchId} ORDER BY id`;
  const freshRecords = fresh.map(row => ({ ...row.data, id: row.id, revision: row.revision }));
  const refreshed = prepareReviewedHouseholdImport(freshRecords, batchId);
  if (refreshed.outside.some(row => row.decision !== 'exclude') ||
    JSON.stringify(refreshed.properties) !== JSON.stringify(prepareReviewedHouseholdImport(records, batchId, Date.parse(refreshed.properties[0].updatedAt)).properties)) {
    throw new Error('Reviews changed while preparing the import. Rerun to load current decisions.');
  }
  const result = await importProperties(sql, { revision: loaded.revision, properties: refreshed.properties });
  const [saved] = await sql`SELECT revision, data FROM atlas_state WHERE id = 1`;
  if (refreshed.properties.some(p => !saved.data.some(s => s.id === p.id && s.occupantSummary === p.occupantSummary && s.wardMembership?.wardName === p.wardMembership?.wardName)) ||
    refreshed.outside.some(r => saved.data.some(p => p.importIdentity?.recordId === r.id)) ||
    loaded.data.some(p => JSON.stringify(p) !== JSON.stringify(saved.data.find(s => s.id === p.id)))) throw new Error('Post-import verification failed. Inspect production before retrying.');
  console.log(JSON.stringify({ productionImportComplete: true, added: result.added, alreadyPresent: result.skipped,
    excludedReviewsUpdated: changed.length, uncertainNotImported: refreshed.unresolved.length,
    previousHouseholdsPreserved: loaded.data.length, backupCreated: !!result.backupId, revision: saved.revision }));
}
main().catch(error => { console.error(JSON.stringify({ productionImportComplete: false, errorType: error.name,
  message: error.name === 'Error' || error.name === 'ImportError' ? error.message : 'Database request failed. No credentials or private query payloads are logged.' })); process.exitCode = 1; });
