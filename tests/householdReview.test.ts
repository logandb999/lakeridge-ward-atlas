import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildHouseholdReviewUpdate, hasReviewGeocode, parseHouseholdReviewUpload } from '../src/lib/householdReview';
import handler from '../api/household-review';
import { signAuthToken } from '../src/server/auth';

const source = { sourceId: 'card-1', address: '100 E Example St', unit: '', city: 'Orem', state: 'UT', postalCode: '84058',
  householdLabel: 'Example household', displayedGroups: [['Example adult']], assessment: 'uncertain', assessmentReason: 'Check the official back-lot boundary.', sourceNotes: ['Unit not supplied.'] };
const upload = (records: any[]) => ({ format: 'atlas-household-review-v1', batchId: 'example-batch', batchLabel: 'Example capture',
  sourceWard: 'Example ward', boundaryRule: 'Official example outline', coverage: 'Partial visual capture.', records });

test('source assessment cannot preapprove a user decision or insert audit fields; repeat and monthly source identities are explicit', () => {
  const [parsed] = parseHouseholdReviewUpload(upload([{ ...source, decision: 'include', reviewedBy: 'forged', reviewedAt: '2020-01-01', revision: 50 }]));
  assert.equal(parsed.assessment, 'uncertain');
  assert.equal('decision' in parsed, false);
  assert.equal('reviewedBy' in parsed, false);
  assert.equal('revision' in parsed, false);
  assert.throws(() => parseHouseholdReviewUpload(upload([source, source])), /Duplicate/);
  const [another] = parseHouseholdReviewUpload({ ...upload([source]), batchId: 'another-month' });
  assert.notEqual(parsed.id, another.id);
  for (const invalid of [{ ...source, assessment: 'confirmed' }, { ...source, sourceId: 'a:b' }, { ...source, displayedGroups: [[null]] }, { ...source, sourceNotes: [null] }, { ...source, address: '' }]) {
    assert.throws(() => parseHouseholdReviewUpload(upload([invalid])));
  }
});

test('reviews change only explicit decisions/corrections and use server audit identity and optimistic revisions', () => {
  const result = buildHouseholdReviewUpdate({ id: 'example-batch:card-1', revision: 4, decision: 'hold', reviewedAddress: '102 E Example St',
    reviewedUnit: '2', reviewedHouseholdLabel: 'Corrected household', reviewNote: 'Check current occupants.', assessment: 'inside',
    reviewedBy: 'forged', address: 'Overwrite source', geocode: { coordinates: { lat: 0, lng: 0 } } }, 'reviewer@example.com');
  assert.equal(result.revision, 4);
  assert.equal(result.changes.reviewedBy, 'reviewer@example.com');
  assert.equal(result.changes.reviewedAddress, '102 E Example St');
  assert.equal('address' in result.changes, false);
  assert.equal('assessment' in result.changes, false);
  assert.equal('geocode' in result.changes, false);
  for (const change of [{ revision: -1 }, { revision: 1.5 }, { decision: 'import' }, { reviewedAddress: '' }]) {
    assert.throws(() => buildHouseholdReviewUpdate({ id: result.id, revision: 4, decision: 'include', reviewedAddress: '100 E Example St',
      reviewedUnit: '', reviewedHouseholdLabel: 'Example', reviewNote: '', ...change }, 'reviewer@example.com'));
  }
});

test('expired Google response data is removed on upload and impossible or excessive cache coordinates are rejected', () => {
  const geocode = { provider: 'google_geocoding', status: 'matched_building', coordinates: { lat: 40.28, lng: -111.69 },
    expiresAt: new Date(Date.now() + 86400000).toISOString(), reason: 'Building match.', placeIds: ['example-place'], precision: 'ROOFTOP' };
  const [fresh] = parseHouseholdReviewUpload(upload([{ ...source, geocode }]));
  assert.equal(hasReviewGeocode(fresh), true);
  const [expired] = parseHouseholdReviewUpload(upload([{ ...source, geocode: { ...geocode, expiresAt: '2020-01-01' } }]));
  assert.equal(hasReviewGeocode(expired), false);
  assert.deepEqual(expired.geocode, { provider: 'google_geocoding', status: 'expired', reason: 'A fresh address lookup is needed.', placeIds: ['example-place'] });
  assert.throws(() => parseHouseholdReviewUpload(upload([{ ...source, geocode: { ...geocode, coordinates: { lat: 0, lng: 0 } } }])));
  assert.throws(() => parseHouseholdReviewUpload(upload([{ ...source, geocode: { ...geocode, expiresAt: new Date(Date.now() + 31 * 86400000).toISOString() } }])));
});

function response() {
  const result = { status: 200, body: undefined as any };
  const res = { setHeader() {}, status(value: number) { result.status = value; return res; }, json(body: any) { result.body = body; return res; } };
  return { result, res: res as any };
}
test('household review denies anonymous reads, forged sessions, other users and cross-origin writes before database access', async () => {
  const original = { ...process.env };
  Object.assign(process.env, { GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'test-secret', AUTH_SECRET: 'a'.repeat(40),
    ATLAS_APP_URL: 'https://atlas.example.com', ATLAS_ALLOWED_EMAIL: 'loganb999@gmail.com' });
  delete process.env.DATABASE_URL;
  try {
    const owner = await signAuthToken({ sub: 'owner', email: 'loganb999@gmail.com', name: 'Owner' }, 'session', 600);
    const req = (method: string, token?: string, origin = 'https://atlas.example.com') => ({ method, headers: { origin, cookie: token ? `__Host-atlas_session=${token}` : '' }, body: {} }) as any;
    for (const method of ['GET', 'POST', 'PATCH']) {
      for (const token of [undefined, 'forged']) { const denied = response(); await handler(req(method, token), denied.res); assert.equal(denied.result.status, 401); }
    }
    for (const method of ['POST', 'PATCH']) { const denied = response(); await handler(req(method, owner, 'https://attacker.example'), denied.res); assert.equal(denied.result.status, 403); }
    process.env.ATLAS_ALLOWED_EMAIL = 'other@example.com';
    const other = await signAuthToken({ sub: 'other', email: 'other@example.com', name: 'Other' }, 'session', 600);
    const denied = response(); await handler(req('GET', other), denied.res); assert.equal(denied.result.status, 403); assert.equal(denied.result.body.records, undefined);
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in original)) delete process.env[key];
    Object.assign(process.env, original);
  }
});
