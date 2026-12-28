export type AppLang = 'ar' | 'en';

/** A failed request in the API's problem+json shape. */
export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  errors?: Record<string, string[]>;
}

/** The shapes the backend console API answers with. There is one set of rules and one table for clinics, and the console
 * reads them through /api/v1/console. */

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export interface Platform {
  name: string;
}

export interface Clinic {
  id: string;
  nameAr: string;
  nameEn: string;
  slug: string;
  region: string;
  addressAr: string;
  addressEn: string;
  city: string;
  latitude: number | null;
  longitude: number | null;
  phone: string;
  timezone: string;
  isActive: boolean;
  showPrices: boolean;
  logoUrl: string | null;
  coverImageUrl: string | null;
}

/** What a new clinic needs: a row in the clinic's own table, nothing provisioned. */
export interface ClinicDraft {
  nameAr: string;
  nameEn: string;
  addressAr: string;
  addressEn: string;
  city: string;
  phone: string;
  timezone: string;
  slug: string | null;
  region: string | null;
  /** The platform's place list: the governorate and city rows the clinic points at. */
  governorateId: string | null;
  cityId: string | null;
  latitude: number | null;
  longitude: number | null;
}

/** One specialty from the platform's list; the name comes back in the language asked for. */
export interface Specialty {
  id: string;
  name: string;
}

/** A person being given a place in a clinic: a staff account, or a doctor with an unpublished profile. */
export interface TeamMemberDraft {
  phone: string;
  fullName: string;
  role: 'ClinicStaff' | 'Doctor';
  /** Doctors only: the profile's name in each language. */
  nameAr?: string | null;
  nameEn?: string | null;
  specialtyId?: string | null;
  /** Clinic staff only: whether this account may correct a closed visit. */
  isAdmin?: boolean | null;
}

export interface TeamMember {
  id: string;
  phone: string;
  fullName: string | null;
  role: 'ClinicStaff' | 'Doctor';
  isActive: boolean;
  clinicId: string | null;
  doctorId: string | null;
  isAdmin: boolean | null;
  /** Doctors only: the specialty the profile was created with, so the row can name it without another call. */
  specialtyId?: string | null;
}

/**
 * One person on a clinic's team, as the admin surface lists them: the role and the admin flag are the membership's, the
 * name, phone and active state are the account's. The person is named by `userId`, which is what the admin call takes.
 */
export interface ClinicMember {
  userId: string;
  role: 'ClinicStaff' | 'Doctor';
  fullName: string | null;
  phone: string;
  isActive: boolean;
  isClinicAdmin: boolean;
  doctorId: string | null;
}

/** One switch, as the clinic has it now and whether that is an override or the platform default. */
export interface FeatureValue {
  effective: boolean;
  hasOverride: boolean;
  /** A platform key answers for the whole deployment: the API refuses an override, so the page shows it read-only. */
  platform: boolean;
}

export interface ClinicFeatures {
  clinicId: string;
  depositAmountEgp: number | null;
  features: Record<string, FeatureValue>;
}

export interface FeatureUpdate {
  features?: Record<string, boolean | null>;
  depositAmountEgp?: number | null;
  clearDepositAmountEgp?: boolean;
}

export interface FeatureDefinition {
  key: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  group: string;
  available: boolean;
  defaultEnabled: boolean;
  setupNoteAr: string | null;
  setupNoteEn: string | null;
}

export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  action: string;
  clinicId: string | null;
  details: unknown;
}

/** A console account, as the admins route lists it. No hash and no authenticator secret ever reaches the browser. */
export interface PlatformAdmin {
  id: string;
  email: string | null;
  phone: string;
  fullName: string | null;
  isActive: boolean;
  createdAt: string;
  authenticatorEnabledAt: string | null;
  recoveryCodesLeft: number;
}

/** The console's accounts, and which of them is asking: the list marks "you" and offers no switch on that row. */
export interface PlatformAdmins {
  admins: PlatformAdmin[];
  currentAdminId: string;
}

/** A new console account: it signs in with this password, then enrols its own authenticator at that sign-in. */
export interface PlatformAdminDraft {
  email: string;
  phone: string;
  fullName: string | null;
  password: string;
}

/** A change to the signed-in admin's second factor: what the account has now, and a live code from it. */
export interface SecretRequest {
  currentPassword: string;
  totpCode: string;
}

/** A fresh set of recovery codes, in the clear for the one response that mints them. */
export interface RecoveryCodes {
  recoveryCodes: string[];
}

/** A password change: what the account has now, a live code, and what it should have instead. */
export interface PasswordChange {
  currentPassword: string;
  totpCode: string;
  newPassword: string;
}

/** What the console sign-in needs next: set the authenticator up, or give a code from it. */
export interface ConsoleChallenge {
  challengeToken: string;
  nextStep: 'enrol' | 'verify';
}

/** The QR the admin scans, and the recovery codes shown exactly once. */
export interface ConsoleEnrolment {
  qrPngBase64: string;
  recoveryCodes: string[];
  issuer: string;
  account: string;
}

/** A console session: thirty minutes, and no refresh token, so it ends and the admin signs in again. */
export interface ConsoleSession {
  token: string;
  expiresAt: string;
}

/** A city a clinic may be in, with the governorate it sits in. */
export interface CityReference {
  name: string;
  region: string;
}

/** What the console's clinic form may offer, from `GET /console/clinics/reference`. */
export interface ClinicReference {
  cities: CityReference[];
  regions: string[];
}

/** One city or markaz of the platform's place list, from `GET /console/places`. */
export interface PlaceCity {
  id: string;
  governorateId: string;
  nameAr: string;
  nameEn: string;
  sortOrder: number;
  isActive: boolean;
}

/** One governorate of the platform's place list with the cities inside it. */
export interface PlaceGovernorate {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  sortOrder: number;
  isActive: boolean;
  cities: PlaceCity[];
}

/** The whole place list, governorate by governorate. */
export interface Places {
  governorates: PlaceGovernorate[];
}

/** Adding a governorate, or correcting one: a code left out keeps the one it already has. */
export interface GovernorateDraft {
  code: string | null;
  nameAr: string;
  nameEn: string;
  sortOrder: number | null;
  isActive: boolean | null;
}

/** Adding a city, or correcting one. */
export interface CityDraft {
  governorateId: string;
  nameAr: string;
  nameEn: string;
  sortOrder: number | null;
  isActive: boolean | null;
}

/** How the clinic list is narrowed: a term matched against name, slug and city, and a state. */
export interface ClinicFilters {
  search?: string;
  active?: boolean | null;
}

/** Where a clinic's offer stands on the platform home screen. */
export type HomeOfferState = 'Pending' | 'Approved' | 'Hidden';

/** One clinic offer's place on the home screen, as `GET /console/offers` lists it. */
/** The offer's banner as the console holds it; null when the card draws without one. */
export interface OfferBanner {
  offerId: string;
  bannerUrl: string | null;
}

/** One line of the platform's own bill: what one platform coupon cost at one clinic. */
export interface PlatformSettlementRow {
  couponId: string;
  code: string;
  titleAr: string;
  titleEn: string;
  clinicId: string | null;
  clinicNameAr: string | null;
  clinicNameEn: string | null;
  redemptions: number;
  discountEgp: number;
}

export interface PlatformSettlement {
  from: string;
  to: string;
  rows: PlatformSettlementRow[];
  redemptions: number;
  discountEgp: number;
}

/** A clinic a platform coupon is limited to, as the console reads it. */
export interface PlatformCouponClinic {
  clinicId: string;
  nameAr: string | null;
  nameEn: string | null;
}

/** One of the platform's own coupons: a code the platform runs across clinics. */
export interface PlatformCoupon {
  id: string;
  code: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string | null;
  descriptionEn: string | null;
  discountType: 'Percent' | 'Fixed';
  value: number;
  maxDiscountEgp: number | null;
  validFrom: string;
  validTo: string;
  maxRedemptions: number | null;
  perPatientLimit: number;
  isActive: boolean;
  appliesToAllClinics: boolean;
  /** Who carries the discount: the clinic by default, or the platform. */
  funding: 'Clinic' | 'Platform';
  /** The code works only for a patient who has never booked before. */
  firstBookingOnly: boolean;
  clinics: PlatformCouponClinic[];
  redemptionsCount: number;
  createdAt: string;
}

/** What the console sends to create or replace a platform coupon. */
export interface PlatformCouponInput {
  code: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string | null;
  descriptionEn: string | null;
  discountType: 'Percent' | 'Fixed';
  value: number;
  maxDiscountEgp: number | null;
  validFrom: string;
  validTo: string;
  maxRedemptions: number | null;
  perPatientLimit: number;
  isActive: boolean;
  appliesToAllClinics: boolean;
  clinicIds: string[];
  funding: 'Clinic' | 'Platform';
  /** Omitted on an update keeps the stored flag, so an edit that never touches it cannot switch it off. */
  firstBookingOnly?: boolean;
}

export interface HomeOfferRow {
  id: string;
  couponId: string;
  clinicId: string | null;
  clinicNameAr: string | null;
  clinicNameEn: string | null;
  clinicSlug: string | null;
  code: string;
  titleAr: string;
  titleEn: string;
  discountType: 'Percent' | 'Fixed';
  value: number;
  maxDiscountEgp: number | null;
  validFrom: string;
  validTo: string;
  isActive: boolean;
  state: HomeOfferState;
  sortOrder: number;
  startsAt: string | null;
  endsAt: string | null;
  bannerUrl: string | null;
  createdAt: string;
  decidedBy: string | null;
  decidedAt: string | null;
  /** The console's short reason when it hid the offer; the clinic reads it in its dashboard. */
  decisionNote: string | null;
  /** The platform's own campaign: no clinic, and the card names the clinics it reaches instead. */
  platformOffer?: boolean;
  appliesToAllClinics?: boolean;
  clinicCount?: number;
}

/** Why a patient reported a clinic: the backend's fixed list, one label per value in the translations. */
export type ClinicReportReason =
  | 'WrongClinicDetails'
  | 'ClinicClosedWhenOpen'
  | 'StaffTreatment'
  | 'LongWait'
  | 'PriceDifferent'
  | 'CleanlinessOrSafety'
  | 'ConfirmedBookingCancelled'
  | 'Other';

/** Where a report stands: just arrived, read, or finished with. */
export type ClinicReportState = 'New' | 'Reviewed' | 'Closed';

/** One report as the console reads it: which clinic, why, when, and who reported (the clinic never sees that pair). */
export interface ClinicReportRow {
  id: string;
  clinicId: string;
  clinicNameAr: string | null;
  clinicNameEn: string | null;
  clinicSlug: string | null;
  patientName: string | null;
  patientPhone: string;
  reason: ClinicReportReason;
  details: string | null;
  status: ClinicReportState;
  /** The Saturday that starts the Cairo week the report was sent in. */
  weekStart: string;
  createdAt: string;
  handledByPlatformAdminId: string | null;
  handledBy: string | null;
  handledAt: string | null;
  internalNote: string | null;
}

/** How many reports stand in each state: the page's counter reads the first number. */
export interface ClinicReportCounts {
  new: number;
  reviewed: number;
  closed: number;
  total: number;
}

/** The console's filters over the reports list. */
export interface ClinicReportFilters {
  status?: ClinicReportState;
  clinicId?: string;
  from?: string;
  to?: string;
}

/** Where one submission of a doctor's papers stands. */
export type DoctorVerificationStatus = 'pending' | 'approved' | 'rejected';

/** One submission of a doctor's syndicate number and card photo, as the console reviews it. */
export interface DoctorVerification {
  id: string;
  doctorId: string;
  doctorUserId: string;
  doctorNameAr: string;
  doctorNameEn: string;
  clinicId: string;
  clinicNameAr: string;
  clinicNameEn: string;
  syndicateNumber: string;
  status: DoctorVerificationStatus;
  rejectReason: string | null;
  submittedByUserId: string;
  submittedByName: string | null;
  submittedAt: string;
  reviewedByPlatformAdminId: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  cardFileName: string;
  cardBytes: number;
  /** The badge is right now: an approval still matches the doctor's name, number and card. */
  verified: boolean;
  /** Approved once, but the doctor's data changed since: he is listed for a new review. */
  needsReview: boolean;
}

/** One page of submissions, with the count the console's badge shows. */
export interface DoctorVerificationPage extends Page<DoctorVerification> {
  pendingCount: number;
}

/** A clinic's subscription: the platform's own billing record (F12.3, Dec 22, 2026). `due` is a reading of the renewal
 * date in the clinic's timezone; `dueFlaggedOn` is the renewal day the daily check marked, or null. */
export interface ClinicSubscription {
  id: string;
  clinicId: string;
  clinicNameAr: string;
  clinicNameEn: string;
  planName: string;
  amountEgp: number;
  period: 'Monthly' | 'Yearly';
  startsOn: string;
  renewsOn: string;
  status: 'Active' | 'Cancelled';
  note: string | null;
  due: boolean;
  dueFlaggedOn: string | null;
  paymentsCount: number;
  paidEgp: number;
  updatedAt: string;
}

/** What the console sends to set a clinic's plan. A missing field keeps what the row already has. */
export interface ClinicSubscriptionInput {
  planName?: string | null;
  amountEgp?: number | null;
  period?: string | null;
  startsOn?: string | null;
  renewsOn?: string | null;
  note?: string | null;
  cancelled?: boolean | null;
}

/** Money the platform took for a subscription, with who recorded it. */
export interface SubscriptionPayment {
  id: string;
  subscriptionId: string;
  amountEgp: number;
  paidOn: string;
  method: 'Cash' | 'Transfer' | 'InstaPay' | 'Wallet';
  reference: string | null;
  note: string | null;
  recordedByUserId: string;
  recordedBy: string;
  createdAt: string;
}

/** A payment as the console records it: the amount and the day, the way it came in, and an optional reference. */
export interface SubscriptionPaymentInput {
  amountEgp: number;
  paidOn?: string | null;
  method?: string | null;
  reference?: string | null;
  note?: string | null;
}

/** The platform's totals over a range of Cairo days. Counts only: no patient is named anywhere in them. */
export interface PlatformStatsTotals {
  bookingsCreated: number;
  completed: number;
  cancelledByPatient: number;
  cancelledByClinic: number;
  noShow: number;
  /** No-shows over the visits that were decided (completed + no-show), 0 when there were none. */
  noShowRate: number;
  /** Clinics that had at least one booking created in the range, not the number of active clinics. */
  clinicsWithBookings: number;
  newPatients: number;
  /** Published doctors right now: a current count, not bound by the range. */
  publishedDoctorsNow: number;
}

/** One clinic's row under the totals: its name and the same counts, still nothing about a patient. */
export interface ClinicStatsRow {
  clinicId: string;
  nameAr: string;
  nameEn: string;
  bookingsCreated: number;
  completed: number;
  cancelledByPatient: number;
  cancelledByClinic: number;
  noShow: number;
  noShowRate: number;
}

/** What `GET /api/v1/console/stats` answers (F11.1): the platform's numbers for the console's own screen. */
export interface PlatformStats {
  /** First Cairo day of the range, `yyyy-MM-dd`. */
  from: string;
  /** Last Cairo day of the range, inclusive. */
  to: string;
  totals: PlatformStatsTotals;
  clinics: ClinicStatsRow[];
}

/** Where one «register your clinic» request stands (CS1, 28 Dec 2026). The API answers in lower case. */
export type ClinicSignupStatus = 'pending' | 'approved' | 'rejected';

/**
 * One request a doctor sent from the website or the app, as the console reviews it. Nothing exists on the platform until
 * it is approved: no clinic and no account. The place and the specialty travel with their names in both languages, so
 * the page shows them in the language it is being read in without a second call.
 */
export interface ClinicSignupRequest {
  id: string;
  doctorNameAr: string;
  doctorNameEn: string;
  /** The number as the API normalized it, E.164. */
  phone: string;
  /** A number only: the card itself is verified later, in the doctor-verification flow, once the account exists. */
  syndicateNumber: string;
  specialtyId: string;
  specialtyNameAr: string;
  specialtyNameEn: string;
  clinicNameAr: string;
  clinicNameEn: string;
  governorateId: string;
  cityId: string;
  governorateNameAr: string;
  governorateNameEn: string;
  cityNameAr: string;
  cityNameEn: string;
  note: string | null;
  status: ClinicSignupStatus;
  rejectReason: string | null;
  createdAt: string;
  decidedAt: string | null;
  /** The console account that decided it. The page shows its name from the admins list. */
  decidedByAdminId: string | null;
  /** The clinic the approval created, once it has one. */
  createdClinicId: string | null;
  /**
   * The number already belongs to a patient account. The owner's decision of 28 Dec: the account stays a patient in the
   * app and becomes the clinic's owner in the dashboard, so the admin calls the number and confirms it before
   * approving. The form the doctor filled in never says this, and the clinic never sees his patient data.
   */
  phoneHasPatientAccount: boolean;
  /** What the number's account is, when it has one: `patient`, `doctor`, a staff role or `admin`. */
  accountRole: string | null;
}

/** One page of requests, with the count the console's own counter shows. */
export interface ClinicSignupPage extends Page<ClinicSignupRequest> {
  pendingCount: number;
}

/**
 * What an approval sends: the clinic's own fields (`CreateClinicDto`, prefilled from the request, with the address the
 * admin adds), plus the confirmation that the call was made when the number is a patient's.
 */
export interface ClinicSignupApproval {
  clinic: ClinicDraft;
  /** The doctor's own name, corrected here when the form sent one name for both languages. */
  doctorNameAr: string;
  doctorNameEn: string;
  patientAccountCallConfirmed: boolean;
}

/** What the approval answers with: the decided request, the clinic it created and the owner it made or converted. */
export interface ClinicSignupApprovalResult {
  request: ClinicSignupRequest;
  clinic: Clinic;
  /** The doctor account behind the clinic. The console does not read it; the API answers with it for the record. */
  owner: unknown;
  ownerWasExistingPatient: boolean;
}
