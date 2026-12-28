export type FollowUpStatus = 'overdue' | 'due_soon' | 'scheduled' | 'completed' | 'no_action';

export type FollowUpPriority = 'urgent' | 'normal' | 'low';

export type WardRole =
  | 'all'
  | 'bishopric'
  | 'relief_society'
  | 'elders_quorum'
  | 'ministering'
  | 'ward_missionaries'
  | 'youth_leadership';

export interface WardRoleDefinition {
  id: WardRole;
  label: string;
  shortLabel: string;
  color: string; // Tailwind color class or hex
}

export interface UserAccount {
  id: string;
  name: string;
  role: WardRole;
  roleTitle: string;
  avatarInitials: string;
}

export type VisitCategory =
  | 'pastoral_visit'
  | 'ministering'
  | 'welcome_move_in'
  | 'welfare_check'
  | 'brief_doorstep';

export interface VisitLog {
  id: string;
  date: string; // ISO date string (YYYY-MM-DD)
  visitorName: string;
  visitorRole: WardRole;
  category: VisitCategory;
  summary: string;
}

export interface FollowUpItem {
  id: string;
  propertyId: string;
  title: string;
  description?: string;
  assignedRole: WardRole;
  assignedToName?: string;
  dueDate: string; // YYYY-MM-DD
  status: 'pending' | 'completed';
  completedAt?: string;
  completedBy?: string;
  priority: FollowUpPriority;
  createdAt: string;
}

export type OccupantState = 'unknown' | 'occupied' | 'new_move_in' | 'vacant' | 'transient_rental';

export type HouseholdFlag = 'verify_residency' | 'apartment_needed' | 'verify_address' | 'verify_boundary' | 'shared_address' | 'reported_moved' | 'do_not_contact' | 'outside_ward';
export interface WardMembership {
  status: 'unknown' | 'our_ward' | 'other_ward' | 'non_member';
  wardName?: string;
}

export interface PropertyCoordinates {
  x: number; // 0 - 1000 map svg coordinates
  y: number; // 0 - 800 map svg coordinates
  lat: number;
  lng: number;
}

export interface DirectoryMove {
  date: string; fromAddress: string; fromUnit?: string; toAddress: string; toUnit?: string;
}

export interface DirectoryEvidence {
  date: string; status: 'listed' | 'not_listed' | 'review'; members: string[]; reason: string;
}

export interface Property {
  id: string;
  address: string;
  unit?: string;
  zone: 'Unassigned' | 'North Ridge' | 'Lakeside East' | 'Timberline' | 'Meadowview';
  parcelNumber: string;
  coordinates?: PropertyCoordinates;
  location?: { source: 'google_geocoding'; expiresAt: string; status: 'matched_building' | 'confirmed' | 'needs_contact'; placeId?: string; reviewId?: string; refreshedAt?: string; pendingReviewId?: string };
  occupantSummary: string;
  occupantState: OccupantState;
  accessNotes?: string;
  generalNotes?: string;
  tags: string[];
  householdFlags?: HouseholdFlag[];
  unknownMembers?: UnknownMember[];
  wardMembership?: WardMembership;
  directoryEvidence?: DirectoryEvidence;
  directoryMoves?: DirectoryMove[];
  importIdentity?: { source: string; recordId: string };
  followUps: FollowUpItem[];
  visitLogs: VisitLog[];
  updatedAt: string;
}

export interface FilterState {
  affiliation?: 'all' | HouseholdAffiliation;
  pinMode?: 'affiliation' | 'follow_up';
  flag?: string;
  assignedTo?: string;
  searchQuery: string;
  status: 'all' | FollowUpStatus;
  role: WardRole;
  category: 'all' | MapCategory;
}

export type HouseholdAffiliation = 'unknown' | 'our_ward' | 'spanish_ward' | 'other_ward' | 'non_member';

export type MapCategory = FollowUpStatus | 'unknown_members' | 'verify_address' | 'no_current_member';

export interface UnknownMember {
  sourceRow: number;
  name: string;
  address: string;
  email: string;
  phone: string;
  confirmed: boolean;
  notes: string;
  assignedTo: string;
  residencyStatus?: ResidencyStatus;
  updatedAt?: string;
  updatedBy?: string;
}

export type ResidencyStatus = 'needs_verification' | 'confirmed_here' | 'moved';
export type UnknownMemberEdits = Pick<UnknownMember, 'email' | 'phone' | 'notes' | 'assignedTo'> & { residencyStatus: ResidencyStatus };
