import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import dotenv from 'dotenv';
import { neon } from '@neondatabase/serverless';
import { parseHouseholdReviewUpload, hasReviewGeocode } from '../src/lib/householdReview.js';
import { parseAddressQuery } from '../src/lib/addressMatching.js';
import { buildingQueryKey, expireGoogleCacheEntry, needsGeocodingLookup } from '../src/lib/googleGeocoding.js';
import { stageHouseholdReviews } from '../src/server/householdReview.js';
import { canReviewLocations } from '../src/lib/locationReview.js';

const folder = path.resolve(process.argv.find(arg => arg.startsWith('--folder='))?.slice(9) ?? '.private/spanish-ward-review');
const publish = process.argv.includes('--publish');
const root = process.cwd();
const expected = { projectId: 'prj_uH0MEeYDyKA3gVnEGI8wXpF4yA9D', orgId: 'team_kfiLLbxlsTBIW3KbxDysO6Uo', projectName: 'lakeridge-ward-atlas' };
const linked = JSON.parse(await fs.readFile('.vercel/project.json', 'utf8'));
if (Object.entries(expected).some(([key, value]) => linked[key] !== value)) throw new Error('The linked Vercel project does not match the ward atlas.');
const ignored = await fs.readFile('.vercelignore', 'utf8');
if (!ignored.split('\n').includes('.private/') || !ignored.split('\n').includes('.env*')) throw new Error('Private captures and environment files must be excluded from deployment.');
const production = dotenv.parse(await fs.readFile('.env.production.local', 'utf8'));
const canonical = production.ATLAS_APP_URL?.trim();
if (!['https://lakeridge-ward-atlas.vercel.app', 'https://lakeridge-ward-atlas-bullock-os.vercel.app'].includes(canonical) ||
    !canReviewLocations({ email: production.ATLAS_ALLOWED_EMAIL?.trim() }) || !production.DATABASE_URL) {
  throw new Error('Production review configuration does not match the existing ward atlas.');
}
const secrets = Object.entries(production).filter(([key]) => !key.startsWith('VITE_')).map(([, value]) => value).filter(value => value.length > 8);
function sanitize(value: string) {
  for (const secret of secrets) value = value.replaceAll(secret, '[redacted]');
  return value.replace(/AIza[0-9A-Za-z_-]+/g, '[redacted Maps key]');
}
function run(args: string[], childEnv = process.env) {
  const result = spawnSync(process.execPath, args, { cwd: root, env: childEnv, encoding: 'utf8', timeout: 600000, maxBuffer: 8_000_000 });
  const output = sanitize((result.stdout ?? '') + (result.stderr ?? ''));
  if (result.status !== 0) {
    console.error(output);
    throw new Error(`Step failed (${result.status ?? result.error?.name ?? 'unknown'}); completed steps and cached lookups are preserved.`);
  }
  return { stdout: sanitize(result.stdout ?? ''), output };
}
run(['--import', 'tsx', 'scripts/prepare-household-review.ts', `--folder=${folder}`]);
const queue = JSON.parse(await fs.readFile(path.join(folder, 'location-queue.json'), 'utf8'));
const cache = JSON.parse(await fs.readFile(path.join(folder, 'google-geocoding-results.json'), 'utf8'));
const entries = new Map(cache.entries.map((entry: any) => [entry.queryKey, expireGoogleCacheEntry(entry)]));
const buildingKeys = new Set<string>(queue.households.map((row: any) => buildingQueryKey(parseAddressQuery(row.sourceAddress)!)));
const lookupCount = [...buildingKeys].filter(key => needsGeocodingLookup(entries.get(key))).length;
const commit = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' });
console.log(JSON.stringify({ project: expected.projectName, scope: 'bullock-os', environment: 'production', baselineCommit: commit.stdout.trim(),
  source: 'current local workspace (including uncommitted edits)', capturedCards: queue.households.length,
  uniqueBuildings: buildingKeys.size, remainingLookups: lookupCount, publishRequested: publish }));
if (!publish) {
  console.log('Preflight only. No geosearch requests, database changes, or deployment performed. Add --publish to finish lookup, stage the private review, and publish the current workspace.');
  process.exit(0);
}
if (lookupCount > 120) throw new Error('This batch exceeds the existing 120-request geosearch limit.');
const cli = await fs.realpath('node_modules/.bin/vercel');
// This installed CLI predates --non-interactive; an explicit read-only target and closed stdin prevent auto-linking.
const inspection = run([cli, 'project', 'inspect', expected.projectName, '--scope', 'bullock-os'], { ...process.env, CI: '1', NO_COLOR: '1' });
if (!inspection.output.includes(expected.projectId) || !inspection.output.includes(expected.projectName)) throw new Error('Vercel did not confirm the intended project; nothing has been staged.');
console.log('Vercel project target confirmed.');
if (lookupCount) {
  console.log(`Looking up at most ${lookupCount} building addresses. No household names or unit numbers are sent to Google.`);
  console.log(run(['--import', 'tsx', 'scripts/geocode-households.ts', `--folder=${folder}`, `--limit=${lookupCount}`]).output);
}
run(['--import', 'tsx', 'scripts/prepare-household-review.ts', `--folder=${folder}`]);
const records = parseHouseholdReviewUpload(JSON.parse(await fs.readFile(path.join(folder, 'household-review-upload.json'), 'utf8')));
const pinCount = records.filter(row => hasReviewGeocode(row)).length;
console.log(JSON.stringify({ cardsPrepared: records.length, cardsWithCurrentPins: pinCount, cardsWithoutPins: records.length - pinCount }));
if (records.some(row => !row.geocode || row.geocode.status === 'expired')) throw new Error('Some address lookups are still incomplete. Review the private geosearch report before staging; no database changes have been made.');
if (pinCount !== records.length) console.log('Some completed lookups returned no coordinates. Those cards will be available for address review with an explicit missing-pin label.');
const sql = neon(production.DATABASE_URL);
try {
  await sql`CREATE TABLE IF NOT EXISTS atlas_household_review (id text PRIMARY KEY, revision integer NOT NULL DEFAULT 0, data jsonb NOT NULL)`;
  const result = await stageHouseholdReviews(sql, records);
  console.log(JSON.stringify({ reviewCardsAdded: result.added, existingCardsPreserved: result.preserved, liveHouseholdsChanged: 0 }));
} catch { throw new Error('Private review staging failed. Credentials have not been printed; the deployment was not started.'); }
console.log('Publishing the review screen to the existing ward atlas project.');
console.log(run([cli, 'deploy', '--prod', '--yes', '--scope', 'bullock-os'], { ...process.env, CI: '1', NO_COLOR: '1' }).output);
console.log(`Open ${canonical}/?review=households and sign in with the designated reviewer account.`);
console.log('Every card starts as not reviewed. Saving a review decision does not import live households.');
