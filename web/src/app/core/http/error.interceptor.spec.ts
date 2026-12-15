import { HttpClient, HttpContext, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { provideTestTranslations } from '../../../testing/test-providers';
import { API_ROOT } from '../config/api-url';
import { errorInterceptor } from './error.interceptor';
import { SKIP_ERROR_TOAST } from './http-context';
import { ToastService } from './toast.service';

/**
 * QA C-22: the toast on a missing clinic did not come from the page at all, it came from here, so a page that answers a
 * failure itself has to be able to say so on the request.
 */
describe('errorInterceptor', () => {
  let toasts: unknown[];

  beforeEach(() => {
    toasts = [];
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideTestTranslations('en'),
        {
          provide: ToastService,
          useValue: { success: () => undefined, error: (e: unknown) => toasts.push(e) },
        },
      ],
    });
  });

  afterEach(() => TestBed.resetTestingModule());

  it('toasts a failed API call', () => {
    const http = TestBed.inject(HttpClient);
    const backend = TestBed.inject(HttpTestingController);
    http.get(`${API_ROOT}/console/clinics/x`).subscribe({ error: () => undefined });
    backend
      .expectOne(`${API_ROOT}/console/clinics/x`)
      .error(new ProgressEvent('error'), { status: 404, statusText: 'Not Found' });

    expect(toasts.length).toBe(1);
  });

  it('leaves a call that carries SKIP_ERROR_TOAST to its caller', () => {
    const http = TestBed.inject(HttpClient);
    const backend = TestBed.inject(HttpTestingController);
    const context = new HttpContext().set(SKIP_ERROR_TOAST, true);
    http.get(`${API_ROOT}/console/clinics/x`, { context }).subscribe({ error: () => undefined });
    backend
      .expectOne(`${API_ROOT}/console/clinics/x`)
      .error(new ProgressEvent('error'), { status: 404, statusText: 'Not Found' });

    expect(toasts).toEqual([]);
  });

  it('stays quiet for a 400 and a 401, which the forms and the sign-in show inline', () => {
    const http = TestBed.inject(HttpClient);
    const backend = TestBed.inject(HttpTestingController);
    http.get(`${API_ROOT}/console/clinics/x`).subscribe({ error: () => undefined });
    backend
      .expectOne(`${API_ROOT}/console/clinics/x`)
      .error(new ProgressEvent('error'), { status: 400, statusText: 'Bad Request' });
    http.get(`${API_ROOT}/console/clinics/y`).subscribe({ error: () => undefined });
    backend
      .expectOne(`${API_ROOT}/console/clinics/y`)
      .error(new ProgressEvent('error'), { status: 401, statusText: 'Unauthorized' });

    expect(toasts).toEqual([]);
  });
});
