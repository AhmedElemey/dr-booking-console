import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';

import { provideTestApi, provideTestTranslations } from '../../../testing/test-providers';
import { AuthService } from '../../core/auth/auth.service';
import { ToastService } from '../../core/http/toast.service';
import { SecurityPage } from './security-page';

const account = {
  id: 'admin-1',
  email: 'owner@console.test',
  phone: '+201000000001',
  fullName: 'Owner',
  isActive: true,
  createdAt: '2026-12-01T10:00:00Z',
  authenticatorEnabledAt: '2026-12-01T10:05:00Z',
  recoveryCodesLeft: 7,
};

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('SecurityPage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<SecurityPage>;
  let auth: { logout: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    auth = { logout: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        ...provideTestApi(),
        ...provideTestTranslations('en'),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: { success: () => undefined, error: () => undefined } },
        { provide: MatDialog, useValue: { open: () => ({ afterClosed: () => of(true) }) } },
        { provide: AuthService, useValue: auth },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SecurityPage);
  });

  afterEach(() => {
    try {
      http.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  async function open(): Promise<HTMLElement> {
    fixture.detectChanges();
    await tick();
    http.expectOne((r) => r.url.endsWith('/console/security')).flush(account);
    await tick();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  interface Page {
    secret: { currentPassword: string; code: string };
    password: { current: string; code: string; next: string; confirm: string };
    start: (action: 'recovery' | 'reset') => void;
    submitSecret: () => Promise<void>;
    changePassword: () => Promise<void>;
    codes: () => string[];
  }

  it('shows the account, its authenticator and the codes left, and says an account holds one authenticator', async () => {
    const page = await open();
    const text = page.textContent ?? '';

    expect(text).toContain('owner@console.test');
    expect(text).toContain('+201000000001');
    expect(text).toContain('Set up');
    expect(text).toContain('7');
    expect(text).toContain('one authenticator');
  });

  it('replaces the recovery codes with the password and a live code, and shows the new set once', async () => {
    await open();
    const component = fixture.componentInstance as unknown as Page;

    component.start('recovery');
    fixture.detectChanges();
    component.secret = { currentPassword: 'the-current-password', code: '123456' };
    const running = component.submitSecret();
    await tick();

    const request = http.expectOne((r) => r.url.endsWith('/console/security/recovery-codes'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      currentPassword: 'the-current-password',
      totpCode: '123456',
    });
    request.flush({ recoveryCodes: ['AAAAA-BBBBB', 'CCCCC-DDDDD'] });
    await tick();

    // The refresh after a successful change keeps the count honest.
    http
      .expectOne((r) => r.url.endsWith('/console/security'))
      .flush({ ...account, recoveryCodesLeft: 10 });
    await running;
    await tick();
    fixture.detectChanges();

    expect(component.codes()).toEqual(['AAAAA-BBBBB', 'CCCCC-DDDDD']);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('AAAAA-BBBBB');
  });

  it('resets the authenticator only after the confirmation, and signs out because the session ends', async () => {
    const page = await open();
    const component = fixture.componentInstance as unknown as Page;

    const reset = Array.from(page.querySelectorAll('button')).find(
      (b) => (b.textContent ?? '').trim() === 'Replace authenticator',
    )!;
    reset.click();
    await tick();

    component.secret = { currentPassword: 'the-current-password', code: '123456' };
    const running = component.submitSecret();
    await tick();

    const request = http.expectOne((r) => r.url.endsWith('/console/security/authenticator/reset'));
    expect(request.request.method).toBe('POST');
    request.flush(null, { status: 204, statusText: 'No Content' });
    await running;

    expect(auth.logout).toHaveBeenCalled();
  });

  it('changes the password with the current one, a code and the new one', async () => {
    await open();
    const component = fixture.componentInstance as unknown as Page;
    component.password = {
      current: 'the-current-password',
      code: '654321',
      next: 'a-brand-new-password',
      confirm: 'a-brand-new-password',
    };

    const running = component.changePassword();
    await tick();

    const request = http.expectOne((r) => r.url.endsWith('/console/session/password'));
    expect(request.request.body).toEqual({
      currentPassword: 'the-current-password',
      totpCode: '654321',
      newPassword: 'a-brand-new-password',
    });
    request.flush(null, { status: 204, statusText: 'No Content' });
    await running;
  });

  it('says the backend has no security routes instead of showing dead buttons', async () => {
    fixture.detectChanges();
    await tick();
    http
      .expectOne((r) => r.url.endsWith('/console/security'))
      .flush({ code: 'NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    await tick();
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    expect(page.textContent).toContain('no security settings routes yet');
    expect(Array.from(page.querySelectorAll('button')).length).toBe(0);
  });
});
