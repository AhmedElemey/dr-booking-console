import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';

import { provideTestApi, provideTestTranslations } from '../../../testing/test-providers';
import { ClinicSignupRequest } from '../../core/api/models';
import { ToastService } from '../../core/http/toast.service';
import { ClinicRequestApproveDialog } from './clinic-request-approve-dialog';
import { ClinicRequestsPage } from './clinic-requests-page';

const request = (overrides: Partial<ClinicSignupRequest> = {}): ClinicSignupRequest => ({
  id: 'req-1',
  doctorNameAr: 'د. سارة',
  doctorNameEn: 'Dr Sara',
  phone: '+201012345678',
  syndicateNumber: '123456',
  specialtyId: 'sp-1',
  specialtyNameAr: 'أسنان',
  specialtyNameEn: 'Dentistry',
  clinicNameAr: 'عيادة سارة',
  clinicNameEn: 'Sara Clinic',
  governorateId: 'g1',
  cityId: 'c1',
  governorateNameAr: 'القاهرة',
  governorateNameEn: 'Cairo',
  cityNameAr: 'مدينة نصر',
  cityNameEn: 'Nasr City',
  note: null,
  status: 'pending',
  rejectReason: null,
  createdAt: '2026-12-28T10:00:00Z',
  decidedAt: null,
  decidedByAdminId: null,
  createdClinicId: null,
  phoneHasPatientAccount: false,
  accountRole: null,
  ...overrides,
});

const approved = (overrides: Partial<ClinicSignupRequest> = {}) => ({
  request: request({ status: 'approved', ...overrides }),
  clinic: { id: 'clinic-9' },
  owner: { userId: 'u1', doctorId: 'd1' },
  ownerWasExistingPatient: false,
});

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('ClinicRequestsPage', () => {
  let fixture: ComponentFixture<ClinicRequestsPage>;
  let http: HttpTestingController;
  let dialogs: { open: ReturnType<typeof vi.fn> };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let closedWith: unknown;
  let firstRequest: { params: { get(name: string): string | null } };

  const page = () =>
    fixture.componentInstance as unknown as {
      rows: () => ClinicSignupRequest[];
      pendingCount: () => number;
      startReject(row: ClinicSignupRequest): void;
      rejectReason: { set(value: string): void };
      reject(row: ClinicSignupRequest): Promise<void>;
      approve(row: ClinicSignupRequest): Promise<void>;
      statusChanged(value: string): void;
      decidedBy(row: ClinicSignupRequest): string;
    };

  const host = () => fixture.nativeElement as HTMLElement;

  beforeEach(async () => {
    closedWith = undefined;
    dialogs = { open: vi.fn(() => ({ afterClosed: () => of(closedWith) })) };
    toast = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        ...provideTestApi(),
        ...provideTestTranslations('en'),
        provideHttpClientTesting(),
        { provide: MatDialog, useValue: dialogs },
        { provide: ToastService, useValue: toast },
      ],
    });
    fixture = TestBed.createComponent(ClinicRequestsPage);
    fixture.detectChanges();
    http = TestBed.inject(HttpTestingController);
    // The console's own accounts are read once, so a decided request can name the admin who decided it.
    http
      .expectOne((r) => r.url.includes('/console/admins'))
      .flush({
        admins: [{ id: 'admin-1', fullName: 'Ahmed', phone: '+201000000001', isActive: true }],
        currentAdminId: 'admin-1',
      });
    const first = http.expectOne((r) => r.url.includes('/console/clinic-requests'));
    firstRequest = first.request;
    first.flush({ items: [request()], totalCount: 1, page: 1, pageSize: 20, pendingCount: 1 });
    fixture.detectChanges();
    await tick();
  });

  // The page opens on the work waiting for a decision, not on the archive: pending first, and the count beside it.
  it('asks for the pending requests first and shows how many are waiting', () => {
    expect(firstRequest.params.get('status')).toBe('pending');
    expect(firstRequest.params.get('page')).toBe('1');
    expect(host().textContent).toContain('1 waiting for a decision');
    expect(host().textContent).toContain('Dr Sara');
  });

  // Owner decision of 28 Dec: a number that is already a patient account is called before it is approved, and the row
  // is where the admin sees that. An ordinary number must not carry the warning, or it stops meaning anything.
  it('marks only the row whose number already has a patient account', async () => {
    http.expectOne((r) => r.url.includes('/console/clinic-requests')).flush({
      items: [
        request({ id: 'a', doctorNameEn: 'Dr With Account', phoneHasPatientAccount: true }),
        request({ id: 'b', doctorNameEn: 'Dr Plain' }),
      ],
      totalCount: 2,
      page: 1,
      pageSize: 20,
      pendingCount: 2,
    });
    page().statusChanged('pending');
    fixture.detectChanges();
    await tick();
    fixture.detectChanges();

    const rows = [...host().querySelectorAll('.request-row')];
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('This number already has a patient account');
    expect(rows[0].textContent).toContain('Call the number and confirm');
    expect(rows[1].textContent).not.toContain('This number already has a patient account');
  });

  // The reason is the record of why a doctor was refused, so an empty or a two-letter one is not a refusal.
  it('refuses to send a refusal with no usable reason', async () => {
    page().startReject(request());
    await page().reject(request());
    expect(toast.error).toHaveBeenCalledWith('clinicRequests.rejectReasonRequired');

    page().rejectReason.set('لا');
    await page().reject(request());
    expect(toast.error).toHaveBeenCalledTimes(2);
    http.expectNone((r) => r.url.includes('/reject'));
  });

  it('sends the reason and reloads the list', async () => {
    page().startReject(request());
    page().rejectReason.set('الرقم مش بتاع دكتور');
    const saving = page().reject(request());
    await Promise.resolve();

    const post = http.expectOne(
      (r) => r.url.endsWith('/console/clinic-requests/req-1/reject') && r.method === 'POST',
    );
    expect(post.request.body).toEqual({ reason: 'الرقم مش بتاع دكتور' });
    post.flush(request({ status: 'rejected', rejectReason: 'الرقم مش بتاع دكتور' }));

    http
      .expectOne((r) => r.url.includes('/console/clinic-requests'))
      .flush({ items: [], totalCount: 0, page: 1, pageSize: 20, pendingCount: 0 });
    await saving;

    expect(toast.success).toHaveBeenCalledWith('clinicRequests.rejectedToast');
  });

  it('narrows the list by status from the first page', async () => {
    page().statusChanged('approved');
    const next = http.expectOne((r) => r.url.includes('/console/clinic-requests'));
    expect(next.request.params.get('status')).toBe('approved');
    expect(next.request.params.get('page')).toBe('1');
    next.flush({ items: [], totalCount: 0, page: 1, pageSize: 20, pendingCount: 3 });
    fixture.detectChanges();
    await tick();

    // The counter is the platform's, not the filter's: three are still waiting while the archive is shown.
    expect(host().textContent).toContain('3 waiting for a decision');
  });

  // The owner's decision 4: every decision is recorded, with who made it and when.
  it('names the admin who decided a request, and when', async () => {
    http.expectOne((r) => r.url.includes('/console/clinic-requests')).flush({
      items: [
        request({
          status: 'approved',
          decidedAt: '2026-12-28T12:00:00Z',
          decidedByAdminId: 'admin-1',
          createdClinicId: 'clinic-9',
        }),
      ],
      totalCount: 1,
      page: 1,
      pageSize: 20,
      pendingCount: 0,
    });
    page().statusChanged('approved');
    fixture.detectChanges();
    await tick();
    fixture.detectChanges();

    const row = host().querySelector('.request-row') as HTMLElement;
    const text = row.textContent ?? '';
    expect(text).toContain('Decided by Ahmed');
    expect(text).toContain('Decided');
    // A decided request offers no decision: the two buttons are the pending row's alone.
    expect(row.querySelectorAll('button').length).toBe(0);
  });

  it('opens the approval on the request, and reloads once the clinic is created', async () => {
    closedWith = approved();
    await page().approve(request());

    expect(dialogs.open).toHaveBeenCalledWith(ClinicRequestApproveDialog, { data: request() });
    expect(toast.success).toHaveBeenCalledWith('clinicRequests.approvedToast');
    http
      .expectOne((r) => r.url.includes('/console/clinic-requests'))
      .flush({ items: [], totalCount: 0, page: 1, pageSize: 20, pendingCount: 0 });
  });

  // A dialog that was cancelled created nothing, so the list is left as it was.
  it('leaves the list alone when the approval is cancelled', async () => {
    closedWith = null;
    await page().approve(request());

    expect(toast.success).not.toHaveBeenCalled();
    http.expectNone((r) => r.url.includes('/console/clinic-requests'));
  });
});
