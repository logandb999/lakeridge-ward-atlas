export const REVIEW_DECISIONS = ['pending', 'include', 'exclude', 'hold'] as const;
export type HouseholdReviewDecision = typeof REVIEW_DECISIONS[number];
export type BoundaryAssessment = 'inside' | 'outside' | 'uncertain';
export interface HouseholdReviewGeocode {
  provider: 'google_geocoding';
  status: 'matched_building' | 'needs_review' | 'expired';
  coordinates?: { lat: number; lng: number };
  expiresAt?: string;
  reason: string;
  precision?: string;
  placeIds: string[];
}

export interface HouseholdReviewSource {
  id: string;
  batchId: string;
  batchLabel: string;
  sourceWard: string;
  boundaryRule: string;
  coverage: string;
  address: string;
  unit: string;
  city: string;
  state: string;
  postalCode: string;
  householdLabel: string;
  displayedGroups: string[][];
  assessment: BoundaryAssessment;
  assessmentReason: string;
  sourceNotes: string[];
  geocode?: HouseholdReviewGeocode;
}

export interface HouseholdReviewRecord extends HouseholdReviewSource {
  revision: number;
  decision: HouseholdReviewDecision;
  reviewNote: string;
  reviewedAddress?: string;
  reviewedUnit?: string;
  reviewedHouseholdLabel?: string;
  reviewedAt?: string;
  reviewedBy?: string;
}

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function string(value: unknown, field: string, max: number, required = true): string {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) {
    throw new Error(`Invalid ${field}.`);
  }
  return value.trim();
}
function key(value: unknown, field: string): string {
  const result = string(value, field, 100);
  if (!/^[a-zA-Z0-9_-]+$/.test(result)) throw new Error(`Invalid ${field}.`);
  return result;
}

function parseGeocode(input: unknown): HouseholdReviewGeocode | undefined {
  if (input === undefined) return undefined;
  if (!object(input) || input.provider !== 'google_geocoding' || !['matched_building', 'needs_review', 'expired'].includes(input.status as string) ||
      !Array.isArray(input.placeIds) || input.placeIds.length > 10) throw new Error('Invalid geosearch result.');
  const placeIds = input.placeIds.map(value => string(value, 'place ID', 300));
  if (input.status === 'expired' || !Number.isFinite(Date.parse(input.expiresAt as string)) || Date.parse(input.expiresAt as string) <= Date.now()) {
    return { provider: 'google_geocoding', status: 'expired', reason: 'A fresh address lookup is needed.', placeIds };
  }
  const expiresAt = string(input.expiresAt, 'geosearch expiry', 50);
  if (Date.parse(expiresAt) > Date.now() + 29 * 86400000) throw new Error('Geosearch expiry is too far in the future.');
  let coordinates: HouseholdReviewGeocode['coordinates'];
  if (input.coordinates !== undefined) {
    const point = input.coordinates;
    if (!object(point) || !Number.isFinite(point.lat) || !Number.isFinite(point.lng) ||
        (point.lat as number) < 37 || (point.lat as number) > 42.1 || (point.lng as number) < -114.1 || (point.lng as number) > -109) throw new Error('Invalid geosearch coordinates.');
    coordinates = { lat: point.lat as number, lng: point.lng as number };
  }
  if (input.status === 'matched_building' && !coordinates) throw new Error('A building match requires coordinates.');
  return { provider: 'google_geocoding', status: input.status as HouseholdReviewGeocode['status'],
    ...(coordinates ? { coordinates } : {}), expiresAt, reason: string(input.reason, 'geosearch reason', 2000),
    precision: string(input.precision ?? '', 'geosearch precision', 100, false), placeIds };
}

export function hasReviewGeocode(row: HouseholdReviewSource, now = Date.now()) {
  return !!row.geocode?.coordinates && Date.parse(row.geocode.expiresAt ?? '') > now;
}

export function parseHouseholdReviewUpload(input: unknown): HouseholdReviewSource[] {
  if (!object(input) || input.format !== 'atlas-household-review-v1' || !Array.isArray(input.records) ||
      !input.records.length || input.records.length > 2000) throw new Error('Choose a prepared household review file with 1–2,000 records.');
  const batchId = key(input.batchId, 'batch ID');
  const batchLabel = string(input.batchLabel, 'batch label', 200);
  const sourceWard = string(input.sourceWard, 'source ward', 200);
  const boundaryRule = string(input.boundaryRule, 'boundary rule', 1000);
  const coverage = string(input.coverage, 'coverage', 2000);
  const seen = new Set<string>();
  return input.records.map((row): HouseholdReviewSource => {
    if (!object(row)) throw new Error('Invalid review record.');
    const sourceId = key(row.sourceId, 'source ID');
    const id = `${batchId}:${sourceId}`;
    if (seen.has(id)) throw new Error('Duplicate source IDs in this review batch.');
    seen.add(id);
    if (!['inside', 'outside', 'uncertain'].includes(row.assessment as string)) throw new Error('Invalid boundary assessment.');
    if (!Array.isArray(row.displayedGroups) || row.displayedGroups.length > 30) throw new Error('Invalid displayed groups.');
    const displayedGroups = row.displayedGroups.map(group => {
      if (!Array.isArray(group) || !group.length || group.length > 30) throw new Error('Invalid displayed group.');
      return group.map(name => string(name, 'displayed name', 200));
    });
    if (!Array.isArray(row.sourceNotes) || row.sourceNotes.length > 30) throw new Error('Invalid source notes.');
    return { id, batchId, batchLabel, sourceWard, boundaryRule, coverage,
      address: string(row.address, 'address', 300), unit: string(row.unit ?? '', 'unit', 100, false),
      city: string(row.city, 'city', 100), state: string(row.state, 'state', 100), postalCode: string(row.postalCode ?? '', 'postal code', 30, false),
      householdLabel: string(row.householdLabel, 'household label', 1500), displayedGroups,
      assessment: row.assessment as BoundaryAssessment, assessmentReason: string(row.assessmentReason, 'assessment reason', 2000),
      sourceNotes: row.sourceNotes.map(note => string(note, 'source note', 2000)),
      ...(row.geocode !== undefined ? { geocode: parseGeocode(row.geocode) } : {}),
    };
  });
}

export function buildHouseholdReviewUpdate(input: unknown, email: string) {
  if (!object(input) || typeof input.id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}:[a-zA-Z0-9_-]{1,100}$/.test(input.id) ||
      !Number.isSafeInteger(input.revision) || (input.revision as number) < 0 ||
      !REVIEW_DECISIONS.includes(input.decision as HouseholdReviewDecision)) throw new Error('Invalid review update.');
  return { id: input.id, revision: input.revision as number, changes: {
    decision: input.decision as HouseholdReviewDecision,
    reviewedAddress: string(input.reviewedAddress, 'reviewed address', 300),
    reviewedUnit: string(input.reviewedUnit, 'reviewed unit', 100, false),
    reviewedHouseholdLabel: string(input.reviewedHouseholdLabel, 'reviewed household label', 1500),
    reviewNote: string(input.reviewNote, 'review note', 2000, false),
    reviewedAt: new Date().toISOString(), reviewedBy: email,
  } };
}
