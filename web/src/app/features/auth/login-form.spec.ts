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
