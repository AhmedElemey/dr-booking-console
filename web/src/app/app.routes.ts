import { Routes } from '@angular/router';

import { authGuard, guestGuard } from './core/auth/guards';
import { Shell } from './core/layout/shell';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login').then((m) => m.Login),
  },
  {
    path: '',
    component: Shell,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'clinics' },
      {
        path: 'clinics',
        loadComponent: () => import('./features/clinics/clinics-list').then((m) => m.ClinicsList),
      },
      {
        path: 'offers',
        loadComponent: () => import('./features/offers/offers-page').then((m) => m.OffersPage),
      },
      {
        path: 'settlement',
        loadComponent: () =>
          import('./features/offers/platform-settlement-page').then((m) => m.PlatformSettlementPage),
      },
      {
        path: 'platform-coupons',
        loadComponent: () =>
          import('./features/offers/platform-coupons-page').then((m) => m.PlatformCouponsPage),
      },
      {
        path: 'stats',
        loadComponent: () => import('./features/stats/stats-page').then((m) => m.StatsPage),
      },
      {
        path: 'reports',
        loadComponent: () => import('./features/reports/reports-page').then((m) => m.ReportsPage),
      },
      {
        path: 'verifications',
        loadComponent: () =>
          import('./features/verifications/verifications-page').then((m) => m.VerificationsPage),
      },
      {
        path: 'clinic-requests',
        loadComponent: () =>
          import('./features/clinic-requests/clinic-requests-page').then(
            (m) => m.ClinicRequestsPage,
          ),
      },
      {
        path: 'places',
        loadComponent: () => import('./features/places/places-page').then((m) => m.PlacesPage),
      },
      {
        path: 'admins',
        loadComponent: () => import('./features/admins/admins-page').then((m) => m.AdminsPage),
      },
      {
        path: 'security',
        loadComponent: () =>
          import('./features/security/security-page').then((m) => m.SecurityPage),
      },
      {
        path: 'clinics/:id',
        loadComponent: () => import('./features/clinic/clinic-page').then((m) => m.ClinicPage),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
