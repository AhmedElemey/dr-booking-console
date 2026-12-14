import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideTestApi, provideTestTranslations } from '../../../testing/test-providers';
import { Login } from './login';

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('Login form', () => {
  let fixture: ComponentFixture<Login>;
  let http: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [...provideTestApi(), ...provideTestTranslations('en'), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(Login);
    fixture.detectChanges();
    await tick();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function form(): {
    form: { setValue(v: { email: string; password: string }): void };
    submitCredentials(): void;
  } {
    return fixture.componentInstance as unknown as {
      form: { setValue(v: { email: string; password: string }): void };
      submitCredentials(): void;
    };
  }

  it('names the platform in the subtitle, in one element the line cannot break inside', async () => {
    const subtitle = (fixture.nativeElement as HTMLElement).querySelector('.login-subtitle');
    expect(subtitle?.textContent?.trim()).toBe('Sign in to the Dr booking super admin console');
    expect(subtitle?.querySelector('.product-name')?.textContent).toBe('Dr booking');
  });

  // The email field inherited the page's RTL direction in Arabic, so a long address was shown from its end with the
  // start cut off, while English showed the start. Everything typed here is a non-Arabic value, so the fields carry
  // their own direction and do not depend on the interface language.
  it('keeps the fields that hold non-Arabic values left to right, in both locales', async () => {
    const directions = (host: HTMLElement): (string | null)[] =>
      [...host.querySelectorAll('input')].map((input) => input.getAttribute('dir'));

    expect(directions(fixture.nativeElement as HTMLElement)).toEqual(['ltr', 'ltr']);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [...provideTestApi(), ...provideTestTranslations('ar'), provideHttpClientTesting()],
    });
    const arabic = TestBed.createComponent(Login);
    arabic.detectChanges();
    await tick();

    expect(document.documentElement.dir).toBe('rtl');
    expect(directions(arabic.nativeElement as HTMLElement)).toEqual(['ltr', 'ltr']);
  });

  it('keeps the authenticator code field left to right as well', async () => {
    const login = fixture.componentInstance as unknown as { step: { set(step: string): void } };
    login.step.set('verify');
    fixture.detectChanges();

    const code = (fixture.nativeElement as HTMLElement).querySelector('input');
    expect(code?.getAttribute('dir')).toBe('ltr');
  });

  it('says what is missing on the field itself, and sends nothing', async () => {
    form().submitCredentials();
    fixture.detectChanges();
    await tick();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('This field is required');
    http.expectNone((r) => r.url.endsWith('/console/session'));
  });

  it('refuses a value that is not an email before the request leaves', async () => {
    form().form.setValue({ email: 'notanemail', password: 'x' });
    form().submitCredentials();
    fixture.detectChanges();
    await tick();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Enter an email address');
    http.expectNone((r) => r.url.endsWith('/console/session'));
  });

  it('sends a well-formed email and password', async () => {
    form().form.setValue({ email: 'owner@console.test', password: 'secret123' });
    form().submitCredentials();
    await tick();

    const post = http.expectOne((r) => r.url.endsWith('/console/session'));
    expect(post.request.body).toEqual({ email: 'owner@console.test', password: 'secret123' });
    post.flush({ challengeToken: 't', nextStep: 'totp' });
    await tick();
  });
});
