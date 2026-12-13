import { TestBed } from '@angular/core/testing';

import { provideTestApi } from '../../../testing/test-providers';
import { AuthService, clearLegacySession } from './auth.service';

describe('AuthService', () => {
  // QA C-12: the console moved its session to sessionStorage, and a browser that had signed in before kept an expired
  // console.token in localStorage: nothing reads it, and it should not sit on the machine.
  it('clears a session left in localStorage by an older build', () => {
    localStorage.setItem('console.token', 'expired-token');
    localStorage.setItem('console.expiresAt', '2026-12-05T00:00:00Z');

    TestBed.configureTestingModule({ providers: [...provideTestApi()] });
    TestBed.inject(AuthService);

    expect(localStorage.getItem('console.token')).toBeNull();
    expect(localStorage.getItem('console.expiresAt')).toBeNull();
  });

  it('leaves a storage it cannot reach alone instead of throwing', () => {
    const blocked = {
      removeItem: () => {
        throw new Error('blocked');
      },
    } as unknown as Storage;
    expect(() => clearLegacySession(blocked)).not.toThrow();
  });
});
