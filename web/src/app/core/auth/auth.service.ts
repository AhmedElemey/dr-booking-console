import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, of, tap } from 'rxjs';

import { ConsoleApi } from '../api/console.api';
import { ConsoleChallenge, ConsoleEnrolment, ConsoleSession } from '../api/models';

const TOKEN_KEY = 'console.token';
const EXPIRY_KEY = 'console.expiresAt';

/**
 * The console session. It is a backend console session, not this app's own: an email and a password, then a code from
 * the authenticator, and thirty minutes of token with no refresh. When it ends, the admin signs in again.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ConsoleApi);
  private readonly router = inject(Router);

  constructor() {
    // A session left in localStorage by an older build is not read here, and is removed rather than left behind.
    clearLegacySession();
  }

  readonly accessToken = signal<string | null>(read(TOKEN_KEY));
  readonly expiresAt = signal<string | null>(read(EXPIRY_KEY));

  readonly isAuthenticated = computed(() => {
    const token = this.accessToken();
    const expires = this.expiresAt();
    return !!token && !!expires && new Date(expires).getTime() > Date.now();
  });

  /** Step one: the email and password, answered with a challenge, never with a session. */
  start(email: string, password: string): Observable<ConsoleChallenge> {
    return this.api.startSession(email, password);
  }

  /** First sign-in only: the QR to scan and the recovery codes, which are shown once and never again. */
  enrol(challengeToken: string): Observable<ConsoleEnrolment> {
    return this.api.enrol(challengeToken);
  }

  /** Step two: a code from the authenticator, or a recovery code. */
  verify(challengeToken: string, code: string): Observable<ConsoleSession> {
    return this.api.verify(challengeToken, code).pipe(tap((session) => this.adopt(session)));
  }

  verifyWithRecoveryCode(challengeToken: string, recoveryCode: string): Observable<ConsoleSession> {
    return this.api
      .verifyWithRecoveryCode(challengeToken, recoveryCode)
      .pipe(tap((session) => this.adopt(session)));
  }

  /** Whether there is a live session. An expired one is cleared, because nothing here can renew it. */
  load(): Observable<boolean> {
    if (this.isAuthenticated()) return of(true);
    this.clear();
    return of(false);
  }

  logout(): void {
    this.clear();
    void this.router.navigate(['/login']);
  }

  /** Called when the API refuses the token: the session is over either way. */
  expire(): void {
    this.clear();
    if (!this.router.url.startsWith('/login')) {
      void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
    }
  }

  private adopt(session: ConsoleSession): void {
    this.accessToken.set(session.token);
    this.expiresAt.set(session.expiresAt);
    write(TOKEN_KEY, session.token);
    write(EXPIRY_KEY, session.expiresAt);
  }

  private clear(): void {
    this.accessToken.set(null);
    this.expiresAt.set(null);
    write(TOKEN_KEY, null);
    write(EXPIRY_KEY, null);
  }
}

/**
 * Sessions used to be kept in localStorage. A browser that signed in before the move still carries one, expired and
 * unread by this build, and it should not stay on the machine (QA C-12). Called once when the service is created,
 * which is every console screen: the login page injects it, so the first visit clears it.
 */
export function clearLegacySession(storage: Storage = localStorage): void {
  try {
    storage.removeItem(TOKEN_KEY);
    storage.removeItem(EXPIRY_KEY);
  } catch {
    // Storage blocked: there is nothing stored to clear.
  }
}

// The console's tokens live in sessionStorage, not localStorage: a super admin's session reaches every clinic, so it
// must end with the tab. A closed browser leaves no usable refresh token on a shared machine.
function read(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value) sessionStorage.setItem(key, value);
    else sessionStorage.removeItem(key);
  } catch {
    // Storage blocked: the session just will not survive a reload.
  }
}
