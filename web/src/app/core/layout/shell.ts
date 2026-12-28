import { Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatToolbarModule } from '@angular/material/toolbar';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { AuthService } from '../auth/auth.service';
import { PlatformService } from '../config/platform.service';
import { LanguageService } from '../i18n/language.service';

@Component({
  selector: 'app-shell',
  imports: [
    MatButtonModule,
    MatIconModule,
    MatToolbarModule,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    TranslatePipe,
  ],
  template: `
    <header class="shell-bar">
      <a class="shell-brand" routerLink="/clinics">
        <img class="shell-lockup" [src]="lockup()" [alt]="platform.name()" />
        <span class="shell-brand-text">
          <small>{{ 'shell.console' | translate }}</small>
        </span>
      </a>
      <nav class="shell-nav" [attr.aria-label]="'shell.navigation' | translate">
        <a routerLink="/clinics" routerLinkActive="active">
          <mat-icon>local_hospital</mat-icon>
          <span class="shell-nav-label">{{ 'shell.clinics' | translate }}</span>
        </a>
        <a routerLink="/offers" routerLinkActive="active">
          <mat-icon>campaign</mat-icon>
          <span class="shell-nav-label">{{ 'shell.offers' | translate }}</span>
        </a>
        <a routerLink="/settlement" routerLinkActive="active">
          <mat-icon>receipt_long</mat-icon>
          <span class="shell-nav-label">{{ 'shell.settlement' | translate }}</span>
        </a>
        <a routerLink="/platform-coupons" routerLinkActive="active">
          <mat-icon>sell</mat-icon>
          <span class="shell-nav-label">{{ 'shell.platformCoupons' | translate }}</span>
        </a>
        <a routerLink="/stats" routerLinkActive="active">
          <mat-icon>insights</mat-icon>
          <span class="shell-nav-label">{{ 'shell.stats' | translate }}</span>
        </a>
        <a routerLink="/reports" routerLinkActive="active">
          <mat-icon>flag</mat-icon>
          <span class="shell-nav-label">{{ 'shell.reports' | translate }}</span>
        </a>

        <a routerLink="/verifications" routerLinkActive="active">
          <mat-icon>verified_user</mat-icon>
          <span class="shell-nav-label">{{ 'shell.verifications' | translate }}</span>
        </a>
        <a routerLink="/clinic-requests" routerLinkActive="active">
          <mat-icon>how_to_reg</mat-icon>
          <span class="shell-nav-label">{{ 'shell.clinicRequests' | translate }}</span>
        </a>
        <a routerLink="/places" routerLinkActive="active">
          <mat-icon>map</mat-icon>
          <span class="shell-nav-label">{{ 'shell.places' | translate }}</span>
        </a>
        <a routerLink="/admins" routerLinkActive="active">
          <mat-icon>admin_panel_settings</mat-icon>
          <span class="shell-nav-label">{{ 'shell.admins' | translate }}</span>
        </a>
        <a routerLink="/security" routerLinkActive="active">
          <mat-icon>shield</mat-icon>
          <span class="shell-nav-label">{{ 'shell.security' | translate }}</span>
        </a>
      </nav>
      <span class="spacer"></span>
      <button mat-button type="button" (click)="languages.toggle()">
        <mat-icon>translate</mat-icon>
        <span class="shell-lang-label">{{ languages.language() === 'ar' ? 'English' : 'العربية' }}</span>
      </button>
      <button
        mat-icon-button
        type="button"
        (click)="auth.logout()"
        [attr.aria-label]="'shell.logout' | translate"
      >
        <mat-icon>logout</mat-icon>
      </button>
    </header>
    <main class="page">
      <router-outlet />
    </main>
  `,
  styles: `
    // QA C-04: at 390px the bar was wider than the screen, so the brand broke in two, the navigation was cut at the
    // edge and Security sat off screen entirely. Under 760px the bar keeps one line: the brand drops its second line,
    // the navigation keeps its icons and scrolls on its own, and the labels stay in the DOM for screen readers.
    //
    // A later check found the line was still too short for both: the brand was allowed to shrink below the lockup, so
    // the image spilled out of its link and the scrolling navigation drew over it, cutting the wordmark ("Dr bookin",
    // "د.دكتور بوكي"). Under 760px the bar now takes two rows instead: the lockup keeps its own width on the first
    // row beside the language switch and sign-out, and the icons take the row under it.
    @media (max-width: 760px) {
      .shell-bar {
        flex-wrap: wrap;
        gap: 4px;
        padding-inline: 12px;
        padding-block: 8px;
        block-size: auto;
      }

      .shell-brand {
        flex: 0 0 auto;
        min-inline-size: auto;
      }

      .shell-nav {
        order: 2;
        flex: 1 0 100%;
      }

      .shell-brand-text small {
        display: none;
      }

      .shell-lockup {
        block-size: 26px;
      }

      .shell-nav {
        margin-inline-start: 4px;
        gap: 0;
        min-inline-size: 0;
        overflow-x: auto;
        scrollbar-width: none;
      }

      .shell-nav a {
        padding: 8px;
      }

      .shell-nav-label {
        position: absolute;
        inline-size: 1px;
        block-size: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
    }

    // The language switch is one icon wide on a phone; the word it shows is still read out.
    @media (max-width: 480px) {
      .shell-lang-label {
        position: absolute;
        inline-size: 1px;
        block-size: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
    }
  `,
})
export class Shell {
  protected readonly auth = inject(AuthService);
  protected readonly platform = inject(PlatformService);
  protected readonly languages = inject(LanguageService);

  /** The Dr. lockup in the language currently shown: Latin for English, Arabic for Arabic. */
  protected readonly lockup = computed(
    () => `/branding/lockup-${this.languages.language() === 'ar' ? 'arabic' : 'latin'}-onlight.svg`,
  );
}
