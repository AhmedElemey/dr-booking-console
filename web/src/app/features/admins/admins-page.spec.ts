import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';

import { provideTestApi, provideTestTranslations } from '../../../testing/test-providers';
import { ToastService } from '../../core/http/toast.service';
import { AdminsPage } from './admins-page';

const admins = {
  currentAdminId: 'admin-1',
  admins: [
    {
      id: 'admin-1',
      email: 'owner@console.test',
      phone: '+201000000001',
      fullName: 'Owner',
      isActive: true,
      createdAt: '2026-12-01T10:00:00Z',
      authenticatorEnabledAt: '2026-12-01T10:05:00Z',
      recoveryCodesLeft: 9,
    },
    {
      id: 'admin-2',
      email: 'second@console.test',
      phone: '+201000000002',
      fullName: 'Second admin',
      isActive: true,
      createdAt: '2026-12-02T10:00:00Z',
      authenticatorEnabledAt: null,
      recoveryCodesLeft: 0,
    },
    {
      id: 'admin-3',
      email: 'third@console.test',
      phone: '+201000000004',
      fullName: 'Third admin',
      isActive: false,
      createdAt: '2026-12-03T10:00:00Z',
      authenticatorEnabledAt: '2026-12-03T10:05:00Z',
      recoveryCodesLeft: 4,
    },
  ],
};

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('AdminsPage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<AdminsPage>;
  let dialogs: { open: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    dialogs = { open: vi.fn(() => ({ afterClosed: () => of(true) })) };
    TestBed.configureTestingModule({
      providers: [
        ...provideTestApi(),
        ...provideTestTranslations('en'),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: { success: () => undefined, error: () => undefined } },
        { provide: MatDialog, useValue: dialogs },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminsPage);
  });

  afterEach(() => {
    try {
      http.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  async function open(payload: object = admins): Promise<HTMLElement> {
    fixture.detectChanges();
    await tick();
    http.expectOne((r) => r.url.endsWith('/console/admins')).flush(payload);
    await tick();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('lists the console accounts, marks the caller, and shows the second factor of each', async () => {
    const page = await open();
    const text = page.textContent ?? '';

    expect(text).toContain('owner@console.test');
    expect(text).toContain('second@console.test');
    expect(text).toContain('You');
    expect(text).toContain('Set up');
    expect(text).toContain('Not set up yet');
    expect(text).toContain('9');
    expect(text).toContain('Deactivated');
  });

  // QA C-28: an admin with no name and no email is shown by their number, and a number is left-to-right whatever the
  // page is, or its leading plus reads at the end of it in Arabic.
  it('keeps the number it falls back to left-to-right, and only there', async () => {
    const page = await open({
      currentAdminId: 'admin-1',
      admins: [
        {
          id: 'admin-9',
          email: null,
          phone: '+201000000009',
          fullName: null,
          isActive: true,
          createdAt: '2026-12-04T10:00:00Z',
          authenticatorEnabledAt: null,
          recoveryCodesLeft: 0,
        },
        {
          id: 'admin-1',
          email: 'owner@console.test',
          phone: '+201000000001',
          fullName: 'Owner',
          isActive: true,
          createdAt: '2026-12-01T10:00:00Z',
          authenticatorEnabledAt: '2026-12-01T10:05:00Z',
          recoveryCodesLeft: 9,
        },
      ],
    });

    const rows = [...page.querySelectorAll('.admin-row:not(.admin-row-head)')];
    const nameless = rows[0].querySelector('.admin-identity strong');
    expect(nameless?.textContent?.trim()).toBe('+20 100 000 0009');
    expect(nameless?.getAttribute('dir')).toBe('ltr');
    // A row with a name keeps the page's direction on its heading.
    expect(rows[1].querySelector('.admin-identity strong')?.getAttribute('dir')).toBeNull();
    // The phone column is its own element either way.
    expect(rows[0].querySelectorAll('[dir="ltr"]').length).toBeGreaterThan(0);
  });

  // QA C-31: on the phone card the name, the email and the «أنت» badge sat in one run, so a Latin name read as
  // "Moonlight أنت Admin". Each part is its own element, and the number is grouped the way the rest of the product
  // shows one.
  it('keeps the name, the email and the badge apart, and groups the number', async () => {
    const page = await open();
    const rows = [...page.querySelectorAll('.admin-row:not(.admin-row-head)')];
    const you = rows.find((row) => (row.textContent ?? '').includes('You'))!;

    const identity = you.querySelector('.admin-identity')!;
    const parts = [...identity.children];
    expect(parts.map((part) => part.tagName)).toEqual(['STRONG', 'SMALL', 'SMALL']);
    // The badge is its own element, never part of the name's text.
    expect(parts[0].textContent?.trim()).toBe('Owner');
    expect(parts[2].textContent?.trim()).toBe('You');
    // Every part is isolated, so a Latin name cannot drag the Arabic around it.
    expect(parts[0].querySelector('bdi')).not.toBeNull();
    expect(parts[1].querySelector('bdi')).not.toBeNull();
    // The number is grouped, and it keeps its own direction inside the cell.
    expect(you.querySelector('[data-label="Mobile number"] bdi')?.textContent).toBe('+20 100 000 0001');
  });

  it('offers no deactivate button on the account that is signed in', async () => {
    const page = await open();

    // Two rows, two action cells: the caller gets the reason, the other admin gets the switch.
    expect(page.querySelectorAll('.admin-row:not(.admin-row-head)').length).toBe(3);
    expect(page.textContent).toContain('You cannot deactivate the account you are signed in with.');
    expect(page.textContent).toContain('Reactivate');
  });

  // QA C-14: in the Authenticator column the enrolled chip and the recovery-code count sat next to each other with no
  // space, so the row read "EnrolledRecovery codes left: 10".
  it('keeps a space between the enrolled chip and the recovery-code count', async () => {
    const page = await open();
    const cells = Array.from(page.querySelectorAll('.admin-row .chips'));
    expect(cells.length).toBeGreaterThan(0);
    const enrolled = cells.find((cell) => (cell.textContent ?? '').includes('Recovery codes left'));
    expect(enrolled).toBeTruthy();
    // The two parts of the cell are separate elements inside a container that spaces them.
    expect(enrolled?.querySelector('.status-chip')).toBeTruthy();
    expect(enrolled?.querySelector('small.muted')).toBeTruthy();

    const css = (AdminsPage as unknown as { ɵcmp: { styles: string[] } }).ɵcmp.styles.join('\n');
    expect(css).toContain('.chips');
    expect(css).toContain('gap: 6px 8px');
  });

  it('asks the backend to deactivate the other admin after the confirmation', async () => {
    const page = await open();
    const buttons = Array.from(page.querySelectorAll('button')).filter(
      (b) => (b.textContent ?? '').trim() === 'Deactivate',
    );
    expect(buttons.length).toBe(1);

    buttons[0].click();
    await tick();

    const request = http.expectOne((r) => r.url.endsWith('/console/admins/admin-2/deactivate'));
    expect(request.request.method).toBe('POST');
    request.flush({ ...admins.admins[1], isActive: false });
    await tick();
    expect(dialogs.open).toHaveBeenCalled();
  });

  it('says the backend has no account routes instead of showing dead buttons', async () => {
    fixture.detectChanges();
    await tick();
    http
      .expectOne((r) => r.url.endsWith('/console/admins'))
      .flush({ code: 'NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    await tick();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('no account management routes yet');
    expect(Array.from(fixture.nativeElement.querySelectorAll('button')).length).toBe(0);
  });

  it('posts a new account with what the form holds', async () => {
    const page = await open();
    const add = Array.from(page.querySelectorAll('button')).find((b) =>
      (b.textContent ?? '').includes('Add super admin'),
    )!;
    add.click();
    fixture.detectChanges();
    await tick();

    const component = fixture.componentInstance as unknown as {
      draft: { email: string; fullName: string; phone: string; password: string };
      create: () => Promise<void>;
    };
    component.draft = {
      email: 'new@console.test',
      fullName: 'New admin',
      phone: '+201000000003',
      password: 'a-long-enough-password',
    };
    const created = component.create();
    await tick();

    const request = http.expectOne((r) => r.url.endsWith('/console/admins') && r.method === 'POST');
    expect(request.request.body).toEqual({
      email: 'new@console.test',
      phone: '+201000000003',
      fullName: 'New admin',
      password: 'a-long-enough-password',
    });
    request.flush({
      id: 'admin-3',
      email: 'new@console.test',
      phone: '+201000000003',
      fullName: 'New admin',
      isActive: true,
      createdAt: '2026-12-10T10:00:00Z',
      authenticatorEnabledAt: null,
      recoveryCodesLeft: 0,
    });
    await created;
    await tick();
  });
});
