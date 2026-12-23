import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideTestApi, provideTestTranslations } from '../../../testing/test-providers';
import { ToastService } from '../../core/http/toast.service';
import { ClinicPage } from './clinic-page';

const CLINIC_ID = '0f8d6a52-1f5e-4c2a-9a3b-5d6e7f809102';

const catalog = [
  {
    key: 'teamManagement',
    nameAr: 'إدارة الفريق',
    nameEn: 'Team management',
    descriptionAr: 'سجلات الفريق',
    descriptionEn: 'The staff records',
    group: 'Organisation',
    available: true,
    defaultEnabled: false,
  },
  {
    key: 'reports',
    nameAr: 'التقارير',
    nameEn: 'Reports',
    descriptionAr: 'تقارير العيادة',
    descriptionEn: 'The clinic reports',
    group: 'Insight',
    available: true,
    defaultEnabled: true,
  },
  {
    key: 'onlinePayments',
    nameAr: 'الدفع الإلكتروني',
    nameEn: 'Online payments',
    descriptionAr: 'دفع رسوم الكشف',
    descriptionEn: 'Collect consultation fees online',
    group: 'Payments',
    available: true,
    defaultEnabled: false,
  },
];

const features = {
  clinicId: CLINIC_ID,
  depositAmountEgp: null,
  features: {
    teamManagement: { effective: false, hasOverride: false, platform: false },
    reports: { effective: true, hasOverride: false, platform: false },
    onlinePayments: { effective: false, hasOverride: false, platform: true },
  },
};

const emptyPage = { items: [], page: 1, pageSize: 50, totalCount: 0 };

/** Lets the promises the page awaits run before the next request is expected. */
const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** The page is the platform admin's: the switches have to load for the clinic in the URL, not for nothing. */
describe('ClinicPage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<ClinicPage>;
  /** Every failure the page handed to the toast, so a test can say how many messages one condition produced. */
  let toasts: unknown[];

  beforeEach(() => {
    toasts = [];
    TestBed.configureTestingModule({
      providers: [
        ...provideTestApi(),
        ...provideTestTranslations('en'),
        provideHttpClientTesting(),
        {
          provide: ToastService,
          useValue: {
            success: (key: string) => toasts.push(key),
            error: (error: unknown) => toasts.push(error),
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ClinicPage);
  });

  afterEach(() => {
    try {
      // The plan is its own read and its own failure (F12.3): a test about the switches, the team or the trail does not
      // answer it, so the outstanding call is settled here rather than in every test that opens the page.
      http
        .match((r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}/subscription`))
        .forEach((request) => request.flush(null));
      http.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  /** Opens the page for CLINIC_ID and answers the five calls it makes. */
  async function open(
    auditItems: unknown[] = [],
    members: unknown[] = [],
    featureValues: object = features,
    catalogEntries: unknown[] = catalog,
  ): Promise<HTMLElement> {
    fixture.componentRef.setInput('id', CLINIC_ID);
    fixture.detectChanges();
    await tick();

    // The catalog and this clinic's switches are asked for with the id from the URL. That is the bug this guards.
    http.expectOne((r) => r.url.endsWith('/console/feature-catalog')).flush(catalogEntries);
    http
      .expectOne((r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}/features`))
      .flush(featureValues);
    await tick();

    http
      .expectOne((r) => r.url.includes('/console/audit'))
      .flush({ ...emptyPage, items: auditItems, totalCount: auditItems.length });
    // The clinic's own row, read by its id rather than found in a page of a hundred (QA C-17).
    http
      .expectOne((r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}`))
      .flush({ id: CLINIC_ID, nameAr: 'عيادة', nameEn: 'Smile Care', city: 'Cairo' });
    // The clinic's team as the API lists it, not the people this session added (QA C-25).
    http
      .expectOne((r) => r.url.endsWith(`/admin/clinics/${CLINIC_ID}/users`) && r.method === 'GET')
      .flush({ items: members, page: 1, pageSize: 20, totalCount: members.length });
    await tick();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  // QA C-18: an id that is not a clinic drew the page with empty Team and Audit sections and no word about it.
  it('says the clinic does not exist instead of drawing an empty page', async () => {
    fixture.componentRef.setInput('id', CLINIC_ID);
    fixture.detectChanges();
    await tick();
    http.expectOne((r) => r.url.endsWith('/console/feature-catalog')).flush(catalog);
    http
      .expectOne((r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}/features`))
      .error(new ProgressEvent('error'), { status: 404, statusText: 'Not Found' });
    await tick();
    http
      .expectOne((r) => r.url.includes('/console/audit'))
      .flush({ ...emptyPage, items: [], totalCount: 0 });
    http
      .expectOne((r) => r.url.endsWith(`/admin/clinics/${CLINIC_ID}/users`) && r.method === 'GET')
      .error(new ProgressEvent('error'), { status: 404, statusText: 'Not Found' });
    http
      .expectOne((r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}`))
      .error(new ProgressEvent('error'), { status: 404, statusText: 'Not Found' });
    await tick();
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    expect(page.textContent).toContain('This clinic does not exist');
    // No switches, no team form, no trail: there is no clinic to show them for.
    expect(page.querySelectorAll('section').length).toBe(0);
    // QA C-22: the switches call answered 404 too, so the page said it a second time in a toast on top of the block.
    expect(toasts).toEqual([]);
  });

  // A real failure still has to be reported: only the not-found answer is left to the block on the page.
  it('reports a switches failure that is not a missing clinic', async () => {
    fixture.componentRef.setInput('id', CLINIC_ID);
    fixture.detectChanges();
    await tick();
    http.expectOne((r) => r.url.endsWith('/console/feature-catalog')).flush(catalog);
    http
      .expectOne((r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}/features`))
      .error(new ProgressEvent('error'), { status: 500, statusText: 'Server Error' });
    await tick();
    http
      .expectOne((r) => r.url.includes('/console/audit'))
      .flush({ ...emptyPage, items: [], totalCount: 0 });
    http
      .expectOne((r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}`))
      .flush({ id: CLINIC_ID, nameAr: 'عيادة', nameEn: 'Smile Care', city: 'Cairo' });
    http
      .expectOne((r) => r.url.endsWith(`/admin/clinics/${CLINIC_ID}/users`) && r.method === 'GET')
      .flush({ items: [], page: 1, pageSize: 20, totalCount: 0 });
    await tick();

    expect(toasts.length).toBe(1);
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('This clinic does not exist');
  });

  // QA C-22: the clinic's own row is the read that knows the id is not a clinic. Its 404 is the block, nothing else.
  it('does not toast when only the clinic read answers 404', async () => {
    fixture.componentRef.setInput('id', CLINIC_ID);
    fixture.detectChanges();
    await tick();
    http.expectOne((r) => r.url.endsWith('/console/feature-catalog')).flush(catalog);
    http.expectOne((r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}/features`)).flush(features);
    await tick();
    http.expectOne((r) => r.url.includes('/console/audit')).flush({ ...emptyPage, items: [], totalCount: 0 });
    http
      .expectOne((r) => r.url.endsWith(`/admin/clinics/${CLINIC_ID}/users`) && r.method === 'GET')
      .flush({ items: [], page: 1, pageSize: 20, totalCount: 0 });
    http
      .expectOne((r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}`))
      .error(new ProgressEvent('error'), { status: 404, statusText: 'Not Found' });
    await tick();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('This clinic does not exist');
    expect(toasts).toEqual([]);
  });

  it('reports a clinic read that fails for another reason, once', async () => {
    fixture.componentRef.setInput('id', CLINIC_ID);
    fixture.detectChanges();
    await tick();
    http.expectOne((r) => r.url.endsWith('/console/feature-catalog')).flush(catalog);
    http.expectOne((r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}/features`)).flush(features);
    await tick();
    http.expectOne((r) => r.url.includes('/console/audit')).flush({ ...emptyPage, items: [], totalCount: 0 });
    http
      .expectOne((r) => r.url.endsWith(`/admin/clinics/${CLINIC_ID}/users`) && r.method === 'GET')
      .flush({ items: [], page: 1, pageSize: 20, totalCount: 0 });
    http
      .expectOne((r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}`))
      .error(new ProgressEvent('error'), { status: 500, statusText: 'Server Error' });
    await tick();

    expect(toasts.length).toBe(1);
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('This clinic does not exist');
  });

  it('asks for the clinic in the URL and renders every key with its state', async () => {
    const page = await open();

    const text = page.textContent ?? '';
    expect(text).toContain('Team management');
    expect(text).toContain('Reports');
    expect(text).toContain('Off');
    expect(text).toContain('On');
    // The group headings are the catalog's own names, translated.
    expect(text).toContain('Organisation');
    expect(text).toContain('Insight');
    expect(page.querySelectorAll('.feature-row').length).toBe(3);
  });

  it('sends the override for one key and reloads the audit', async () => {
    const page = await open();

    const rows = page.querySelectorAll('.feature-row');
    const teamRow = rows[0] as HTMLElement;
    const turnOn = Array.from(teamRow.querySelectorAll('button')).find((b) =>
      (b.textContent ?? '').includes('Turn on'),
    ) as HTMLButtonElement | undefined;
    expect(turnOn).toBeTruthy();
    turnOn!.click();
    fixture.detectChanges();

    const put = http.expectOne(
      (r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}/features`) && r.method === 'PUT',
    );
    expect(put.request.body).toEqual({ features: { teamManagement: true } });
    put.flush({
      ...features,
      features: { ...features.features, teamManagement: { effective: true, hasOverride: true } },
    });
    await tick();

    // Saving refreshes the audit trail, so the page shows the change it just made.
    http.expectOne((r) => r.url.includes('/console/audit')).flush(emptyPage);
    await tick();
    fixture.detectChanges();

    expect(page.textContent).toContain('set for this clinic');
  });

  // Seven keys answer for the whole deployment and the API refuses an override for them: a switch there is a lie.
  // QA C-27: a key the answer does not carry was drawn as Off, which said the clinic had turned it off when nobody had
  // said anything about it. It says unknown, and the switch stays available.
  it('says a switch the answer does not carry is unknown, not off', async () => {
    const partial = {
      ...features,
      features: {
        teamManagement: features.features.teamManagement,
        onlinePayments: features.features.onlinePayments,
      },
    };
    const page = await open([], [], partial);

    const reports = [...page.querySelectorAll('.feature-row')].find((row) =>
      row.textContent?.includes('Reports'),
    );
    expect(reports?.querySelector('.unknown-chip')?.textContent).toContain('Unknown');
    expect(reports?.textContent).not.toContain('Off');
    expect(reports?.textContent).toContain("The clinic's response did not include this key.");
    // Nothing is known about it, so nothing is claimed about it: the supervisor can still set it.
    expect(
      [...(reports?.querySelectorAll('button') ?? [])].map((b) => b.textContent?.trim()),
    ).toContain('Turn on');

    // His review: the unknown chip took the On chip's green, so "unknown" read as "on". It has a class of its own and
    // never wears the class that paints a state. The colours live in styles.scss, which the test build does not load,
    // so what is guarded here is the markup contract the stylesheet keys off.
    const unknownChip = reports?.querySelector('.unknown-chip');
    expect(unknownChip?.classList.contains('off')).toBe(false);
    const stateChips = [...page.querySelectorAll('.status-chip')].filter(
      (chip) => !chip.classList.contains('unknown-chip') && !chip.classList.contains('platform-chip'),
    );
    expect(stateChips.length).toBeGreaterThan(0);
    for (const chip of stateChips) expect(chip.classList.contains('unknown-chip')).toBe(false);



  });

  it('shows a platform key read-only, with the marker and no switches', async () => {
    const page = await open();

    const row = Array.from(page.querySelectorAll('.feature-row')).find((r) =>
      (r.textContent ?? '').includes('Online payments'),
    ) as HTMLElement;
    expect(row).toBeTruthy();

    expect(row.querySelectorAll('button').length).toBe(0);
    expect(row.querySelector('.platform-chip')?.textContent).toContain('Platform');
    expect(row.textContent).toContain('Set for the whole platform');
  });

  it('never sends a platform key, even if something calls the switch', async () => {
    const page = await open();

    const page_ = fixture.componentInstance as unknown as {
      setOverride: (key: string, value: boolean | null) => Promise<void>;
    };
    await page_.setOverride('onlinePayments', true);
    fixture.detectChanges();

    // No PUT at all: the request the API would refuse is never made.
    http.expectNone(
      (r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}/features`) && r.method === 'PUT',
    );
    expect(page.textContent).toContain('Online payments');
  });

  // The trail named the action code and the admin's email and nothing else: the key and the change it made were
  // sitting in the row's details all along.
  it('shows the key and the before and after of a switch change', async () => {
    const page = await open([
      {
        id: 'a1',
        at: '2026-12-06T12:00:00Z',
        actor: 'admin@console.test',
        action: 'feature.changed',
        clinicId: CLINIC_ID,
        details: { key: 'teamManagement', from: null, to: true },
      },
      {
        id: 'a2',
        at: '2026-12-06T12:05:00Z',
        actor: 'admin@console.test',
        action: 'feature.changed',
        clinicId: CLINIC_ID,
        details: { key: 'reports', from: true, to: false },
      },
      {
        id: 'a3',
        at: '2026-12-06T12:10:00Z',
        actor: 'admin@console.test',
        action: 'admin.password.changed',
        clinicId: null,
        details: { userId: 'u1' },
      },
    ]);

    const rows = Array.from(page.querySelectorAll('.audit-list li'));
    expect(rows.length).toBe(3);

    // The catalog names the key.
    expect(rows[0].textContent).toContain('Team management');
    expect(rows[0].textContent).toContain('Default → On');
    expect(rows[1].textContent).toContain('Reports');
    expect(rows[1].textContent).toContain('On → Off');

    // The action reads as words, and a row with no before/after shows none.
    expect(rows[2].textContent).toContain('Console password changed');
    expect(rows[2].querySelector('.audit-change')).toBeNull();
  });

  // Found on the deployed test build: putting a switch back to the platform value left a row that did not say which
  // clinic it belonged to and left the new value to be guessed. The row now names the clinic, the key, the value it
  // had, and says the new one is the default.
  // QA C-16: the trail was read as its first fifty entries with no way to move, so a clinic with more history had the
  // older part invisible from the console.
  // QA C-23: an id that cannot be a clinic id is not a server question. The API answered 400 for it, so the page said
  // "Some fields are not valid" over a URL that simply does not name a clinic.
  it.each(['not-a-guid', 'a'.repeat(200)])(
    'says the clinic does not exist without asking, for the id %s',
    async (id) => {
      fixture.componentRef.setInput('id', id);
      fixture.detectChanges();
      await tick();

      expect(http.match(() => true).length).toBe(0);
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('This clinic does not exist');
      expect(toasts).toEqual([]);
    },
  );

  // QA C-22: the audit reads are quiet at the interceptor, so a page turn that fails has to be said here.
  it('reports a page turn that fails, once, and keeps the page it was showing', async () => {
    const page = await open([
      {
        id: 'a1',
        at: '2026-12-01T10:00:00Z',
        actor: 'owner@console.test',
        action: 'clinic.updated',
        clinicId: CLINIC_ID,
        details: {},
      },
    ]);
    expect(page.textContent).toContain('Clinic updated');

    const component = fixture.componentInstance as unknown as {
      turnAudit(event: { pageIndex: number; pageSize: number; length: number }): void;
    };
    component.turnAudit({ pageIndex: 1, pageSize: 50, length: 120 });
    await tick();
    http
      .expectOne((r) => r.url.includes('/console/audit') && r.params.get('page') === '2')
      .error(new ProgressEvent('error'), { status: 500, statusText: 'Server Error' });
    await tick();

    expect(toasts.length).toBe(1);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Clinic updated');
  });

  // The whole backend down is one situation, so it gets one sentence, not one per read.
  it('says one thing when every read on the page fails', async () => {
    fixture.componentRef.setInput('id', CLINIC_ID);
    fixture.detectChanges();
    await tick();
    http
      .expectOne((r) => r.url.endsWith('/console/feature-catalog'))
      .error(new ProgressEvent('error'), { status: 500, statusText: 'Server Error' });
    http
      .expectOne((r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}/features`))
      .error(new ProgressEvent('error'), { status: 500, statusText: 'Server Error' });
    await tick();
    http
      .expectOne((r) => r.url.includes('/console/audit'))
      .error(new ProgressEvent('error'), { status: 500, statusText: 'Server Error' });
    http
      .expectOne((r) => r.url.endsWith(`/console/clinics/${CLINIC_ID}`))
      .error(new ProgressEvent('error'), { status: 500, statusText: 'Server Error' });
    http
      .expectOne((r) => r.url.endsWith(`/admin/clinics/${CLINIC_ID}/users`) && r.method === 'GET')
      .error(new ProgressEvent('error'), { status: 500, statusText: 'Server Error' });
    await tick();

    expect(toasts.length).toBe(1);
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('This clinic does not exist');
  });

  it('pages through the audit trail instead of stopping at the first fifty', async () => {
    const page = await open();
    expect(page.querySelector('mat-paginator.audit-paginator')).toBeTruthy();

    const component = fixture.componentInstance as unknown as {
      turnAudit(event: { pageIndex: number; pageSize: number; length: number }): void;
    };
    component.turnAudit({ pageIndex: 1, pageSize: 50, length: 120 });
    await tick();

    const second = http.expectOne(
      (r) => r.url.includes('/console/audit') && r.params.get('page') === '2',
    );
    second.flush({
      ...emptyPage,
      items: [
        {
          id: 'a9',
          at: '2026-11-01T00:00:00Z',
          actor: 'owner@console.test',
          action: 'clinic.updated',
          clinicId: CLINIC_ID,
          details: {},
        },
      ],
      totalCount: 120,
    });
    await tick();
    fixture.detectChanges();

    // The page shows the second page of the trail it asked for.
    const rows = Array.from(page.querySelectorAll('.audit-list li'));
    expect(rows.length).toBe(1);
    expect(rows[0].textContent).toContain('owner@console.test');
  });

  // QA C-26: the paginator offered 50 and 100 a page and the page asked for 50 either way, so the choice did nothing
  // but relabel the list.
  it('asks for the page size the supervisor picked', async () => {
    const page = await open();
    expect(page.querySelector('mat-paginator.audit-paginator')).toBeTruthy();

    const component = fixture.componentInstance as unknown as {
      turnAudit(event: { pageIndex: number; pageSize: number; length: number }): void;
    };
    component.turnAudit({ pageIndex: 0, pageSize: 100, length: 120 });
    await tick();

    const request = http.expectOne(
      (r) => r.url.includes('/console/audit') && r.params.get('pageSize') === '100',
    );
    expect(request.request.params.get('page')).toBe('1');
    request.flush({ ...emptyPage, pageSize: 100 });
    await tick();
  });

  it('shows a switch put back to default with its clinic, key, old value and the default it went to', async () => {
    const page = await open([
      {
        id: 'd1',
        at: '2026-12-06T14:00:00Z',
        actor: 'admin@console.test',
        action: 'feature.changed',
        clinicId: CLINIC_ID,
        details: { key: 'reports', from: true, to: null },
      },
    ]);

    const row = page.querySelector('.audit-list li')!;
    expect(row.textContent).toContain('Reports');
    expect(row.textContent).toContain('On');
    expect(row.querySelector('.audit-default')?.textContent).toContain('Default');
    expect(page.querySelector('.audit-clinic')?.textContent).toContain('Smile Care');
  });

  // A row the page cannot fully read must not break the list: an unknown key is shown as written, and details that
  // carry no before/after get no change line.
  it('shows a key the catalog no longer lists, and copes with details it cannot read', async () => {
    const page = await open([
      {
        id: 'b1',
        at: '2026-12-06T13:00:00Z',
        actor: 'admin@console.test',
        action: 'feature.changed',
        clinicId: CLINIC_ID,
        details: { key: 'removedKey', from: false, to: true },
      },
      {
        id: 'b2',
        at: '2026-12-06T13:05:00Z',
        actor: 'admin@console.test',
        action: 'feature.changed',
        clinicId: CLINIC_ID,
        details: 'not-an-object',
      },
    ]);

    const rows = Array.from(page.querySelectorAll('.audit-list li'));
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('removedKey');
    expect(rows[0].textContent).toContain('Off → On');
    expect(rows[1].querySelector('.audit-change')).toBeNull();
  });

  // The form sent specialtyId: null for a doctor and the API refused it. The picker is the real list, and no list
  // choice means no submit.
  describe('adding a doctor', () => {
    const specialties = [
      { id: 'sp-derm', name: 'Dermatology' },
      { id: 'sp-ent', name: 'ENT' },
    ];

    /** A doctor already on the clinic, holding the flag, and a staff member who does not. */
    const adminDoctor = {
      userId: 'u8',
      role: 'Doctor',
      fullName: 'Dr Salma',
      phone: '+201000000780',
      isActive: true,
      isClinicAdmin: true,
      doctorId: 'd8',
    };
    const staffMember = {
      userId: 'u3',
      role: 'ClinicStaff',
      fullName: 'Reception one',
      phone: '+201000000784',
      isActive: true,
      isClinicAdmin: false,
      doctorId: null,
    };

    interface Member {
      userId: string;
      role: string;
      fullName: string | null;
      phone: string;
      isActive: boolean;
      isClinicAdmin: boolean;
      doctorId: string | null;
    }

    interface Form {
      member: {
        phone: string;
        fullName: string;
        role: string;
        nameAr: string;
        nameEn: string;
        specialtyId: string | null;
        isAdmin: boolean;
      };
      roleChanged: () => Promise<void>;
      memberComplete: () => boolean;
      addMember: () => Promise<void>;
      specialtiesFailed: () => boolean;
      setAdmin: (
        person: Member,
        change: { checked: boolean; source: { checked: boolean } },
      ) => Promise<void>;
      members: () => Member[];
      turnMembers: (event: { pageIndex: number; pageSize: number; length: number }) => void;
    }

    /** The page re-reads the clinic's trail after an add or a flag change; answer that read. */
    async function flushTrail(items: unknown[] = []): Promise<void> {
      // The re-read starts once the call has resolved, so it is there after a tick.
      await tick();
      const trail = http.expectOne((r) => r.url.includes('/console/audit'));
      trail.flush({ ...emptyPage, items, totalCount: items.length });
      await tick();
    }

    /** An add re-reads the team and then the trail; answer both, in the order the page asks for them. */
    async function flushAfterAdd(members: unknown[], items: unknown[] = []): Promise<void> {
      await tick();
      http
        .expectOne((r) => r.url.endsWith(`/admin/clinics/${CLINIC_ID}/users`) && r.method === 'GET')
        .flush({ items: members, page: 1, pageSize: 20, totalCount: members.length });
      await tick();
      await flushTrail(items);
    }

    async function pickDoctor(): Promise<Form> {
      await open();
      const form = fixture.componentInstance as unknown as Form;
      form.member.phone = '+201000000777';
      form.member.fullName = 'Dr Salma';
      form.member.role = 'Doctor';
      form.member.nameAr = 'سلمى';
      form.member.nameEn = 'Salma';
      const loading = form.roleChanged();
      const request = http.expectOne((r) => r.url.endsWith('/specialties'));
      // The names come back in the language the page is showing: the API answers Arabic unless told otherwise.
      expect(request.request.headers.get('Accept-Language')).toBe('en');
      request.flush(specialties);
      await loading;
      return form;
    }

    // QA C-24: the flag lives on the membership, so a doctor who owns the clinic can hold it too. The form used to
    // offer it only for a staff account, and the create carried null for a doctor.
    it('offers the clinic-admin flag to a doctor, and sends it', async () => {
      // The form is filled before the first change detection, so the doctor's row is what gets rendered.
      const form = fixture.componentInstance as unknown as Form;
      form.member.phone = '+201000000783';
      form.member.fullName = 'Dr Nour';
      form.member.role = 'Doctor';
      form.member.nameAr = 'نور';
      form.member.nameEn = 'Nour';
      form.member.isAdmin = true;
      const page = await open();
      const loading = form.roleChanged();
      http.expectOne((r) => r.url.endsWith('/specialties')).flush(specialties);
      await loading;
      form.member.specialtyId = 'sp-ent';

      const boxes = [...page.querySelectorAll('mat-checkbox')];
      expect(boxes.some((box) => box.textContent?.includes('Clinic admin'))).toBe(true);

      const adding = form.addMember();
      const post = http.expectOne(
        (r) => r.url.endsWith(`/admin/clinics/${CLINIC_ID}/users`) && r.method === 'POST',
      );
      expect(post.request.body.role).toBe('Doctor');
      expect(post.request.body.isAdmin).toBe(true);
      post.flush({ id: 'u9', phone: '+201000000783', fullName: 'Dr Nour', role: 'Doctor', isAdmin: true });
      await flushAfterAdd([]);
      await adding;
    });

    // QA C-25: the team was the people this session had added and nothing else, so a flag granted before the page was
    // opened was invisible and could not be changed. The list is the clinic's team as the API holds it.
    it('lists every member of the clinic, not only the ones this session added', async () => {
      const page = await open([], [adminDoctor, staffMember]);

      const rows = [...page.querySelectorAll('.member-list li')];
      expect(rows.length).toBe(2);
      expect(rows[0].textContent).toContain('Dr Salma');
      expect(rows[0].textContent).toContain('Doctor');
      expect(rows[1].textContent).toContain('Reception one');
      expect(rows[1].textContent).toContain('Clinic staff');
      // The flag the doctor already holds is what the box shows, without anyone adding them again.
      const box = rows[0].querySelector('input[type="checkbox"]') as HTMLInputElement | null;
      expect(box?.checked).toBe(true);

      // QA C-28: the number keeps its own direction, or the plus reads at the end of it in Arabic.
      expect(rows[0].querySelector('[dir="ltr"]')?.textContent?.trim()).toBe('+201000000780');
      expect(rows[1].querySelector('[dir="ltr"]')?.textContent?.trim()).toBe('+201000000784');
    });

    it('says the team is empty instead of leaving the section blank', async () => {
      const page = await open();

      expect(page.textContent).toContain("No one is on this clinic's team yet.");
      expect(page.querySelector('.member-list')).toBeNull();
    });

    it('asks for the next page of the team, at the size the supervisor picked', async () => {
      const page = await open([], [staffMember]);
      expect(page.querySelector('mat-paginator.members-paginator')).toBeTruthy();

      const form = fixture.componentInstance as unknown as Form;
      form.turnMembers({ pageIndex: 1, pageSize: 20, length: 25 });
      await tick();
      http
        .expectOne(
          (r) =>
            r.url.endsWith(`/admin/clinics/${CLINIC_ID}/users`) && r.params.get('page') === '2',
        )
        .flush({ items: [adminDoctor], page: 2, pageSize: 20, totalCount: 25 });
      await tick();
      expect(form.members().length).toBe(1);

      // A bigger page is the size that gets asked for, not decoration on the paginator.
      form.turnMembers({ pageIndex: 0, pageSize: 50, length: 25 });
      await tick();
      const request = http.expectOne(
        (r) =>
          r.url.endsWith(`/admin/clinics/${CLINIC_ID}/users`) &&
          r.params.get('pageSize') === '50',
      );
      expect(request.request.params.get('page')).toBe('1');
      request.flush({ items: [adminDoctor, staffMember], page: 1, pageSize: 50, totalCount: 25 });
      await tick();
    });

    // QA C-24: the flag is on the membership, and a person can hold two. The call names the clinic this page is
    // showing, so the flag cannot move in the clinic nobody is looking at.
    it('sets the flag on an existing member, naming this clinic on the call', async () => {
      await open([], [staffMember]);
      const form = fixture.componentInstance as unknown as Form;
      const box = { checked: true, source: { checked: true } };
      const setting = form.setAdmin(staffMember, box);
      const patch = http.expectOne(
        (r) => r.url.endsWith('/admin/users/u3/admin') && r.method === 'PATCH',
      );
      expect(patch.request.body.clinicId).toBe(CLINIC_ID);
      expect(patch.request.body.isAdmin).toBe(true);
      patch.flush({
        id: 'u3',
        phone: '+201000000784',
        fullName: 'Reception one',
        role: 'ClinicStaff',
        isAdmin: true,
      });
      await flushTrail();
      await setting;

      expect(form.members()[0].isClinicAdmin).toBe(true);
      expect(box.source.checked).toBe(true);
      // The flag is the clinic's money permission, so a change is confirmed like every other change on this page.
      expect(toasts).toEqual(['clinic.memberAdminChanged']);
    });

    // His review of the flag: the list tracks the person, so the same box is reused and the model alone left it ticked
    // after the server refused. The box is put back, and the refusal is said once.
    it('unticks the box and says so once when the server refuses the flag', async () => {
      await open([], [staffMember]);
      const form = fixture.componentInstance as unknown as Form;
      const box = { checked: true, source: { checked: true } };
      const setting = form.setAdmin(staffMember, box);
      http
        .expectOne((r) => r.url.endsWith('/admin/users/u3/admin') && r.method === 'PATCH')
        .error(new ProgressEvent('error'), { status: 403, statusText: 'Forbidden' });
      await setting;

      expect(box.source.checked).toBe(false);
      // The call is quiet at the interceptor, so this is the one message the supervisor sees: no success, no second
      // sentence on top of the page's.
      expect(toasts.length).toBe(1);
      expect(toasts[0]).not.toBe('clinic.memberAdminChanged');
      expect(form.members()[0].isClinicAdmin).toBe(false);
    });

    it('cannot be submitted without a specialty', async () => {
      const form = await pickDoctor();

      expect(form.memberComplete()).toBe(false);
      await form.addMember();
      http.expectNone((r) => r.url.includes('/admin/clinics/'));
    });

    it('offers the real list and sends the chosen specialty', async () => {
      const form = await pickDoctor();
      expect(
        (fixture.componentInstance as unknown as { specialties: () => unknown[] }).specialties(),
      ).toEqual(specialties);

      form.member.specialtyId = 'sp-ent';
      expect(form.memberComplete()).toBe(true);
      const adding = form.addMember();
      const post = http.expectOne(
        (r) => r.url.endsWith(`/admin/clinics/${CLINIC_ID}/users`) && r.method === 'POST',
      );
      expect(post.request.body.specialtyId).toBe('sp-ent');
      expect(post.request.body.role).toBe('Doctor');
      post.flush({ id: 'u1', phone: '+201000000777', fullName: 'Dr Salma', role: 'Doctor' });
      await flushAfterAdd([]);
      await adding;
    });

    // Found on the deployed console: the doctor was created and the row showed only the name, phone and role, because
    // the answer's specialtyId was never rendered. The row now names the specialty the profile was created with.
    // QA C-13: adding a member was recorded in the clinic's audit trail, but the page kept the trail it read when it
    // opened, so the new entry never appeared until a switch was changed.
    it('re-reads the audit trail after a member is added', async () => {
      const page = await open();
      const form = fixture.componentInstance as unknown as Form;
      form.member.phone = '+201000000782';
      form.member.fullName = 'Reception two';
      form.member.role = 'ClinicStaff';

      const adding = form.addMember();
      http
        .expectOne((r) => r.url.endsWith(`/admin/clinics/${CLINIC_ID}/users`) && r.method === 'POST')
        .flush({ id: 'u2', phone: '+201000000782', fullName: 'Reception two', role: 'ClinicStaff' });

      // The team and the trail are asked for again, and the entry the trail returns is what the page shows.
      await flushAfterAdd([], [
        {
          id: 'a2',
          at: '2026-12-13T00:00:00Z',
          actor: 'owner@console.test',
          action: 'clinic.member.added',
          clinicId: CLINIC_ID,
          details: {},
        },
      ]);
      await adding;
      await tick();
      fixture.detectChanges();

      expect(page.textContent).toContain('Person added to the clinic');
    });

    it('shows the specialty of the doctor it just added', async () => {
      const page = await open();
      const form = fixture.componentInstance as unknown as Form;
      form.member.phone = '+201000000781';
      form.member.fullName = 'Dr Salma';
      form.member.role = 'Doctor';
      form.member.nameAr = 'سلمى';
      form.member.nameEn = 'Salma';
      const loading = form.roleChanged();
      http.expectOne((r) => r.url.endsWith('/specialties')).flush(specialties);
      await loading;

      form.member.specialtyId = 'sp-ent';
      const adding = form.addMember();
      http.expectOne((r) => r.url.endsWith(`/admin/clinics/${CLINIC_ID}/users`)).flush({
        id: 'u9',
        phone: '+201000000781',
        fullName: 'Dr Salma',
        role: 'Doctor',
        specialtyId: 'sp-ent',
      });
      // The team is read again, and the person just added is on it.
      await flushAfterAdd([
        {
          userId: 'u9',
          role: 'Doctor',
          fullName: 'Dr Salma',
          phone: '+201000000781',
          isActive: true,
          isClinicAdmin: false,
          doctorId: 'd9',
        },
      ]);
      await adding;
      fixture.detectChanges();

      const row = page.querySelector('.member-list li');
      expect(row?.textContent).toContain('Dr Salma');
      expect(row?.querySelector('.member-specialty')?.textContent).toContain('ENT');
    });

    it('does not ask for the list for a staff account, and sends no specialty', async () => {
      await open();
      const form = fixture.componentInstance as unknown as Form;
      await form.roleChanged();
      http.expectNone((r) => r.url.endsWith('/specialties'));

      form.member.phone = '+201000000778';
      form.member.fullName = 'Nour';
      const adding = form.addMember();
      const post = http.expectOne((r) => r.url.endsWith(`/admin/clinics/${CLINIC_ID}/users`));
      expect(post.request.body.specialtyId).toBeNull();
      post.flush({ id: 'u2', phone: '+201000000778', fullName: 'Nour', role: 'ClinicStaff' });
      await flushAfterAdd([]);
      await adding;
    });
    it('says so when the list cannot be loaded, and asks again next time', async () => {
      await open();
      const form = fixture.componentInstance as unknown as Form;
      form.member.phone = '+201000000779';
      form.member.fullName = 'Dr Hana';
      form.member.role = 'Doctor';
      form.member.nameAr = 'هنا';
      form.member.nameEn = 'Hana';

      const first = form.roleChanged();
      http.expectOne((r) => r.url.endsWith('/specialties')).error(new ProgressEvent('error'));
      await first;
      expect(form.specialtiesFailed()).toBe(true);
      // No list, no choice, no submit.
      expect(form.memberComplete()).toBe(false);

      // Choosing the role again asks once more, and a list that arrives clears the hint.
      const second = form.roleChanged();
      http
        .expectOne((r) => r.url.endsWith('/specialties'))
        .flush([{ id: 'sp-1', name: 'General' }]);
      await second;
      expect(form.specialtiesFailed()).toBe(false);
      form.member.specialtyId = 'sp-1';
      expect(form.memberComplete()).toBe(true);
    });
  });

  // B19: patient import and prescription templates both write into the patient record, so with the record off the
  // switch can be on and reach nothing. The row now says which parent it needs.
  it('says which parent switch a row needs when that parent is off', async () => {
    const withParent = [
      ...catalog,
      {
        key: 'patientRecords',
        nameAr: 'ملفات المرضى',
        nameEn: 'Patient records',
        descriptionAr: 'سجل طبي لكل مريض',
        descriptionEn: 'A medical record for every patient',
        group: 'Records',
        available: true,
        defaultEnabled: false,
        setupNoteAr: null,
        setupNoteEn: null,
      },
      {
        key: 'patientImport',
        nameAr: 'قائمة مرضى العيادة',
        nameEn: 'Clinic patient list',
        descriptionAr: 'قائمة المرضى',
        descriptionEn: 'The clinic patient list',
        group: 'Records',
        available: true,
        defaultEnabled: false,
        setupNoteAr: null,
        setupNoteEn: null,
      },
    ];
    const values = {
      clinicId: CLINIC_ID,
      depositAmountEgp: null,
      features: {
        ...features.features,
        patientRecords: { effective: false, hasOverride: false, platform: false },
        patientImport: { effective: true, hasOverride: true, platform: false },
      },
    };

    const el = await open([], [], values, withParent);

    const rows = Array.from(el.querySelectorAll('.feature-row'));
    const importRow = rows.find((row) => row.textContent?.includes('Clinic patient list'));
    expect(importRow?.querySelector('.needs')?.textContent?.trim()).toBe('Needs: Patient records');
    // A row whose parent is on says nothing about needing anything.
    const reportsRow = rows.find((row) => row.textContent?.includes('Reports'));
    expect(reportsRow?.querySelector('.needs')).toBeNull();
  });

  it('does not claim a need when the answer does not carry the parent switch', async () => {
    const withParent = [
      ...catalog,
      {
        key: 'patientImport',
        nameAr: 'قائمة مرضى العيادة',
        nameEn: 'Clinic patient list',
        descriptionAr: 'قائمة المرضى',
        descriptionEn: 'The clinic patient list',
        group: 'Records',
        available: true,
        defaultEnabled: false,
        setupNoteAr: null,
        setupNoteEn: null,
      },
    ];
    const values = {
      clinicId: CLINIC_ID,
      depositAmountEgp: null,
      features: {
        ...features.features,
        patientImport: { effective: true, hasOverride: true, platform: false },
      },
    };

    const el = await open([], [], values, withParent);

    const rows = Array.from(el.querySelectorAll('.feature-row'));
    const importRow = rows.find((row) => row.textContent?.includes('Clinic patient list'));
    expect(importRow?.querySelector('.needs')).toBeNull();
  });
});
