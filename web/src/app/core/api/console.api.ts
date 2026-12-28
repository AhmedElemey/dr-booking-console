import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { apiUrl } from '../config/api-url';
import { SKIP_ERROR_TOAST } from '../http/http-context';
import {
  AuditEntry,
  Clinic,
  ClinicDraft,
  ClinicSignupApproval,
  ClinicSignupApprovalResult,
  ClinicSignupPage,
  ClinicSignupRequest,
  ClinicSignupStatus,
  ClinicFeatures,
  ClinicFilters,
  ClinicReportCounts,
  ClinicReportFilters,
  ClinicReportRow,
  ClinicReportState,
  ClinicSubscription,
  ClinicSubscriptionInput,
  ClinicMember,
  ClinicReference,
  ConsoleChallenge,
  ConsoleEnrolment,
  ConsoleSession,
  DoctorVerification,
  DoctorVerificationPage,
  DoctorVerificationStatus,
  FeatureDefinition,
  FeatureUpdate,
  HomeOfferRow,
  HomeOfferState,
  OfferBanner,
  Page,
  PasswordChange,
  Platform,
  PlatformAdmin,
  PlatformAdminDraft,
  PlatformAdmins,
  PlatformCoupon,
  PlatformCouponInput,
  PlatformSettlement,
  PlatformStats,
  Places,
  PlaceCity,
  PlaceGovernorate,
  GovernorateDraft,
  CityDraft,
  RecoveryCodes,
  SecretRequest,
  SubscriptionPayment,
  SubscriptionPaymentInput,
  Specialty,
  TeamMember,
  TeamMemberDraft,
} from './models';

/**
 * The backend's console API, under /api/v1/console. Everything here is the clinic's own data seen by the platform admin:
 * a clinic is a row and its switches are rows next to it, and nothing here provisions a repository or a key.
 */

/**
 * Reads whose failure the page reports itself (QA C-22). The global error interceptor toasts every failed call, and the
 * clinic page also decides what to say: a clinic that does not exist is a block on the page, not a toast on top of it.
 * One failure, one message.
 */
const QUIET = new HttpContext().set(SKIP_ERROR_TOAST, true);

@Injectable({ providedIn: 'root' })
export class ConsoleApi {
  private readonly http = inject(HttpClient);

  platform(): Observable<Platform> {
    return this.http.get<Platform>(apiUrl('/console/platform'));
  }

  /** The first step of the sign-in: email and password, answered with a challenge, never with a session. */
  startSession(email: string, password: string): Observable<ConsoleChallenge> {
    return this.http.post<ConsoleChallenge>(apiUrl('/console/session'), { email, password });
  }

  /** First sign-in only: the QR to scan and the recovery codes, which are shown once. */
  enrol(challengeToken: string): Observable<ConsoleEnrolment> {
    return this.http.post<ConsoleEnrolment>(apiUrl('/console/session/totp/enrol'), {
      challengeToken,
    });
  }

  /** The second step: a code from the authenticator, or a recovery code, answered with the session. */
  verify(challengeToken: string, code: string): Observable<ConsoleSession> {
    return this.http.post<ConsoleSession>(apiUrl('/console/session/totp'), {
      challengeToken,
      code,
    });
  }

  verifyWithRecoveryCode(challengeToken: string, recoveryCode: string): Observable<ConsoleSession> {
    return this.http.post<ConsoleSession>(apiUrl('/console/session/totp'), {
      challengeToken,
      recoveryCode,
    });
  }

  /** The console's own accounts: who may open it, and which of them is asking. */
  admins(): Observable<PlatformAdmins> {
    return this.http.get<PlatformAdmins>(apiUrl('/console/admins'));
  }

  /** A new console account. It enrols its own authenticator at its first sign-in. */
  createAdmin(draft: PlatformAdminDraft): Observable<PlatformAdmin> {
    return this.http.post<PlatformAdmin>(apiUrl('/console/admins'), draft);
  }

  /** Closes that account's door: its sessions end with it, and its password stops opening the console. */
  deactivateAdmin(id: string): Observable<PlatformAdmin> {
    return this.http.post<PlatformAdmin>(apiUrl(`/console/admins/${id}/deactivate`), {});
  }

  activateAdmin(id: string): Observable<PlatformAdmin> {
    return this.http.post<PlatformAdmin>(apiUrl(`/console/admins/${id}/activate`), {});
  }

  /** The signed-in admin's own account and second-factor state, and nobody else's. */
  security(): Observable<PlatformAdmin> {
    return this.http.get<PlatformAdmin>(apiUrl('/console/security'));
  }

  /** Replaces the recovery codes; the new set comes back once, because only its hashes are stored. */
  regenerateRecoveryCodes(request: SecretRequest): Observable<RecoveryCodes> {
    return this.http.post<RecoveryCodes>(apiUrl('/console/security/recovery-codes'), request);
  }

  /** Switches the authenticator off so the next sign-in enrols a new one. This session ends with it. */
  resetAuthenticator(request: SecretRequest): Observable<void> {
    return this.http.post<void>(apiUrl('/console/security/authenticator/reset'), request);
  }

  /** Changes the console password: the current one, a code from the authenticator, and the new one. */
  changePassword(change: PasswordChange): Observable<void> {
    return this.http.post<void>(apiUrl('/console/session/password'), change);
  }

  catalog(): Observable<FeatureDefinition[]> {
    return this.http.get<FeatureDefinition[]>(apiUrl('/console/feature-catalog'), { context: QUIET });
  }

  /**
   * The platform's clinics, narrowed by a search term and a state when the supervisor has set them (QA C-20): the list
   * used to answer every clinic, so finding one meant scrolling.
   */
  clinics(page: number, pageSize = 20, filters: ClinicFilters = {}): Observable<Page<Clinic>> {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (filters.search) params = params.set('q', filters.search);
    if (filters.active !== null && filters.active !== undefined) {
      params = params.set('isActive', String(filters.active));
    }
    return this.http.get<Page<Clinic>>(apiUrl('/console/clinics'), { params });
  }

  /** One clinic's own row, by its id: the clinic page reads this instead of scanning the first hundred (QA C-17). */
  clinic(id: string): Observable<Clinic> {
    return this.http.get<Clinic>(apiUrl(`/console/clinics/${id}`), { context: QUIET });
  }

  features(id: string): Observable<ClinicFeatures> {
    return this.http.get<ClinicFeatures>(apiUrl(`/console/clinics/${id}/features`), { context: QUIET });
  }

  updateFeatures(id: string, update: FeatureUpdate): Observable<ClinicFeatures> {
    return this.http.put<ClinicFeatures>(apiUrl(`/console/clinics/${id}/features`), update);
  }

  /** A clinic's plan and renewal, or null when the platform has not put it on one yet (F12.3). */
  subscription(id: string): Observable<ClinicSubscription | null> {
    return this.http.get<ClinicSubscription | null>(apiUrl(`/console/clinics/${id}/subscription`), { context: QUIET });
  }

  /** Sets the plan, the amount, the period, the renewal date, the note, or cancels the plan. */
  setSubscription(id: string, body: ClinicSubscriptionInput): Observable<ClinicSubscription> {
    return this.http.put<ClinicSubscription>(apiUrl(`/console/clinics/${id}/subscription`), body);
  }

  /** The payments recorded against a clinic's subscription, newest first. */
  subscriptionPayments(id: string): Observable<SubscriptionPayment[]> {
    return this.http.get<SubscriptionPayment[]>(apiUrl(`/console/clinics/${id}/subscription/payments`), { context: QUIET });
  }

  /** Records money taken for the plan. The API moves the renewal one period forward from the day already due. */
  recordSubscriptionPayment(id: string, body: SubscriptionPaymentInput): Observable<ClinicSubscription> {
    return this.http.post<ClinicSubscription>(apiUrl(`/console/clinics/${id}/subscription/payments`), body);
  }

  /** What the platform is owed now: active plans whose renewal day has arrived, oldest first. */
  subscriptionsDue(page = 1, pageSize = 50): Observable<Page<ClinicSubscription>> {
    const params = new HttpParams().set('page', page).set('pageSize', pageSize);
    return this.http.get<Page<ClinicSubscription>>(apiUrl('/console/subscriptions/due'), { params });
  }

  /**
   * The cities and governorates a clinic may have, from the same list the API validates against, each city with the
   * governorate it sits in (QA C-02: the form used to offer free text and only refused a wrong city after submit).
   */
  clinicReference(): Observable<ClinicReference> {
    return this.http.get<ClinicReference>(apiUrl('/console/clinics/reference'));
  }

  /**
   * The platform's place list: every governorate with the cities and markaz inside it (item 13). The clinic form and the
   * place screen both read it, so a city added here is offered there at once.
   */
  places(): Observable<Places> {
    return this.http.get<Places>(apiUrl('/console/places'));
  }

  createGovernorate(draft: GovernorateDraft): Observable<PlaceGovernorate> {
    return this.http.post<PlaceGovernorate>(apiUrl('/console/places/governorates'), draft);
  }

  updateGovernorate(id: string, draft: GovernorateDraft): Observable<PlaceGovernorate> {
    return this.http.put<PlaceGovernorate>(apiUrl(`/console/places/governorates/${id}`), draft);
  }

  createCity(draft: CityDraft): Observable<PlaceCity> {
    return this.http.post<PlaceCity>(apiUrl('/console/places/cities'), draft);
  }

  updateCity(id: string, draft: CityDraft): Observable<PlaceCity> {
    return this.http.put<PlaceCity>(apiUrl(`/console/places/cities/${id}`), draft);
  }

  /** Corrects a clinic's own row; the slug keeps its short link when it is left empty (QA C-19). */
  updateClinic(id: string, draft: ClinicDraft): Observable<Clinic> {
    return this.http.put<Clinic>(apiUrl(`/console/clinics/${id}`), draft);
  }

  createClinic(draft: ClinicDraft): Observable<Clinic> {
    return this.http.post<Clinic>(apiUrl('/console/clinics'), draft);
  }

  suspend(id: string): Observable<Clinic> {
    return this.http.post<Clinic>(apiUrl(`/console/clinics/${id}/suspend`), {});
  }

  activate(id: string): Observable<Clinic> {
    return this.http.post<Clinic>(apiUrl(`/console/clinics/${id}/activate`), {});
  }

  /**
   * Give a person a place in a clinic. The admin surface answers to the console's own scheme, which is what the console
   * signs in with, so this is the same door the rest of this page uses.
   */
  addTeamMember(clinicId: string, member: TeamMemberDraft): Observable<TeamMember> {
    return this.http.post<TeamMember>(apiUrl(`/admin/clinics/${clinicId}/users`), member);
  }

  /**
   * The clinic's team as the API holds it, paged: every member of this clinic, not only the people this session added,
   * so a flag granted before the page was opened is visible and settable (QA C-25).
   */
  clinicMembers(clinicId: string, page: number, pageSize = 20): Observable<Page<ClinicMember>> {
    const params = new HttpParams().set('page', page).set('pageSize', pageSize);
    return this.http.get<Page<ClinicMember>>(apiUrl(`/admin/clinics/${clinicId}/users`), {
      params,
      context: QUIET,
    });
  }

  /**
   * Grant or revoke the clinic-admin flag on one membership. `clinicId` is always sent: the flag lives on the membership
   * and a person can hold more than one, so the backend is told which clinic this is about rather than left to pick.
   * Quiet at the interceptor, like the reads the page reports itself: a refusal is said once, by the page, with the
   * reason the API gave, instead of the interceptor's sentence on top of the page's (QA C-25).
   */
  setMemberAdmin(userId: string, isAdmin: boolean, clinicId: string): Observable<TeamMember> {
    return this.http.patch<TeamMember>(
      apiUrl(`/admin/users/${userId}/admin`),
      { isAdmin, clinicId },
      { context: QUIET },
    );
  }

  /** The real specialty list a doctor must belong to, named in the language the page is showing. */
  specialties(language: 'ar' | 'en'): Observable<Specialty[]> {
    return this.http.get<Specialty[]>(apiUrl('/specialties'), {
      headers: { 'Accept-Language': language },
    });
  }

  /** The home screen's offers, every clinic's, whatever their state: what the console approves, orders and windows. */
  homeOffers(state: HomeOfferState | null, page = 1, pageSize = 20): Observable<Page<HomeOfferRow>> {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (state) params = params.set('state', state);
    return this.http.get<Page<HomeOfferRow>>(apiUrl('/console/offers'), { params, context: QUIET });
  }

  /** The platform's own coupons, newest first: the codes it runs across clinics. */
  platformCoupons(search: string | null, page = 1, pageSize = 20): Observable<Page<PlatformCoupon>> {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (search) params = params.set('q', search);
    return this.http.get<Page<PlatformCoupon>>(apiUrl('/console/platform-coupons'), { params, context: QUIET });
  }

  createPlatformCoupon(input: PlatformCouponInput): Observable<PlatformCoupon> {
    return this.http.post<PlatformCoupon>(apiUrl('/console/platform-coupons'), input);
  }

  updatePlatformCoupon(id: string, input: PlatformCouponInput): Observable<PlatformCoupon> {
    return this.http.put<PlatformCoupon>(apiUrl(`/console/platform-coupons/${id}`), input);
  }

  /** The platform's own bill: platform-funded redemptions only, by coupon and clinic, over clinic-local days. */
  platformSettlement(from: string, to: string): Observable<PlatformSettlement> {
    const params = new HttpParams().set('from', from).set('to', to);
    return this.http.get<PlatformSettlement>(apiUrl('/console/platform-coupons/settlement'), { params });
  }

  approveOffer(id: string): Observable<HomeOfferRow> {
    return this.http.post<HomeOfferRow>(apiUrl(`/console/offers/${id}/approve`), {});
  }

  /** Hiding needs a reason: the clinic made the offer, and it reads this line in its dashboard. */
  hideOffer(id: string, note: string): Observable<HomeOfferRow> {
    return this.http.post<HomeOfferRow>(apiUrl(`/console/offers/${id}/hide`), { note });
  }

  /** The banner on top of the offer card. The API checks the type and the 2 MB ceiling; the file goes as multipart. */
  uploadOfferBanner(id: string, file: File): Observable<OfferBanner> {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<OfferBanner>(apiUrl(`/console/offers/${id}/banner`), form);
  }

  clearOfferBanner(id: string): Observable<OfferBanner> {
    return this.http.delete<OfferBanner>(apiUrl(`/console/offers/${id}/banner`));
  }

  /** A new position in the console's order. Null puts the offer at the end. */
  orderOffer(id: string, sortOrder: number | null): Observable<HomeOfferRow> {
    return this.http.post<HomeOfferRow>(apiUrl(`/console/offers/${id}/order`), { sortOrder });
  }

  /** The display window only: the coupon keeps its own dates, so this never changes what the code is worth. */
  setOfferPeriod(id: string, startsAt: string | null, endsAt: string | null): Observable<HomeOfferRow> {
    return this.http.put<HomeOfferRow>(apiUrl(`/console/offers/${id}/period`), { startsAt, endsAt });
  }

  /**
   * What patients said about the clinics, newest first. This is the only place a report is readable: the clinic it is
   * about has no route, screen or export that reaches it.
   */
  reports(filters: ClinicReportFilters = {}, page = 1, pageSize = 20): Observable<Page<ClinicReportRow>> {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (filters.status) params = params.set('status', filters.status);
    if (filters.clinicId) params = params.set('clinicId', filters.clinicId);
    if (filters.from) params = params.set('from', filters.from);
    if (filters.to) params = params.set('to', filters.to);
    return this.http.get<Page<ClinicReportRow>>(apiUrl('/console/reports'), { params, context: QUIET });
  }

  /** The platform's own numbers for a range of Cairo days (F11.1). A failure is the interceptor's to say. */
  stats(from: string, to: string): Observable<PlatformStats> {
    const params = new HttpParams().set('from', from).set('to', to);
    return this.http.get<PlatformStats>(apiUrl('/console/stats'), { params });
  }

  /** The counts behind the page's "new" counter. */
  reportCounts(): Observable<ClinicReportCounts> {
    return this.http.get<ClinicReportCounts>(apiUrl('/console/reports/counts'), { context: QUIET });
  }

  report(id: string): Observable<ClinicReportRow> {
    return this.http.get<ClinicReportRow>(apiUrl(`/console/reports/${id}`), { context: QUIET });
  }

  /** New, reviewed or closed, with the console's own note: it stays on the report and never travels to the clinic. */
  setReportStatus(id: string, status: ClinicReportState, note: string | null): Observable<ClinicReportRow> {
    return this.http.post<ClinicReportRow>(apiUrl(`/console/reports/${id}/status`), { status, note });
  }

  /** The doctors' papers, newest first, with the count still waiting for a decision. */
  doctorVerifications(
    status: DoctorVerificationStatus | null,
    needsReview: boolean,
    page = 1,
    pageSize = 20,
  ): Observable<DoctorVerificationPage> {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (status) params = params.set('status', status);
    if (needsReview) params = params.set('needsReview', 'true');
    return this.http.get<DoctorVerificationPage>(apiUrl('/console/doctor-verifications'), {
      params,
      context: QUIET,
    });
  }

  doctorVerification(id: string): Observable<DoctorVerification> {
    return this.http.get<DoctorVerification>(apiUrl(`/console/doctor-verifications/${id}`));
  }

  /** The card photo itself, fetched with the console session: there is no public URL for it. */
  doctorVerificationCard(id: string): Observable<Blob> {
    return this.http.get(apiUrl(`/console/doctor-verifications/${id}/card`), { responseType: 'blob' });
  }

  approveDoctorVerification(id: string): Observable<DoctorVerification> {
    return this.http.post<DoctorVerification>(apiUrl(`/console/doctor-verifications/${id}/approve`), {});
  }

  /** A refusal needs a reason: the doctor reads it and sends his papers again. */
  rejectDoctorVerification(id: string, reason: string): Observable<DoctorVerification> {
    return this.http.post<DoctorVerification>(apiUrl(`/console/doctor-verifications/${id}/reject`), {
      reason,
    });
  }

  /**
   * The doctors' «register your clinic» requests, newest first, with the count still waiting for a decision (CS2).
   * Nothing is created by sending one: a request is a row the console decides on, and the clinic comes out of the
   * approval, not out of the form. The API takes `pending`, `approved`, `rejected` or `all`.
   */
  clinicSignupRequests(
    status: ClinicSignupStatus | null,
    page = 1,
    pageSize = 20,
  ): Observable<ClinicSignupPage> {
    const params = new HttpParams()
      .set('status', status ?? 'all')
      .set('page', page)
      .set('pageSize', pageSize);
    return this.http.get<ClinicSignupPage>(apiUrl('/console/clinic-requests'), {
      params,
      context: QUIET,
    });
  }

  clinicSignupRequest(id: string): Observable<ClinicSignupRequest> {
    return this.http.get<ClinicSignupRequest>(apiUrl(`/console/clinic-requests/${id}`), {
      context: QUIET,
    });
  }

  /**
   * Approving creates the clinic (unpublished) and its owner doctor in one transaction on the API. A number that is
   * already a patient account is only approved with the call confirmed: the API refuses it without that flag, so the
   * confirmation is a rule of the server, not a tick box this page keeps to itself.
   */
  approveClinicSignup(
    id: string,
    body: ClinicSignupApproval,
  ): Observable<ClinicSignupApprovalResult> {
    return this.http.post<ClinicSignupApprovalResult>(
      apiUrl(`/console/clinic-requests/${id}/approve`),
      body,
    );
  }

  /** A refusal needs a reason (3 to 500 characters): it stays on the request with the admin and the time. */
  rejectClinicSignup(id: string, reason: string): Observable<ClinicSignupRequest> {
    return this.http.post<ClinicSignupRequest>(apiUrl(`/console/clinic-requests/${id}/reject`), {
      reason,
    });
  }

  audit(clinicId: string | null, page: number, pageSize = 50): Observable<Page<AuditEntry>> {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (clinicId) params = params.set('clinicId', clinicId);
    return this.http.get<Page<AuditEntry>>(apiUrl('/console/audit'), { params, context: QUIET });
  }
}
