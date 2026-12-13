import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';

import { Clinic } from '../../core/api/models';
import { provideTestApi, provideTestTranslations } from '../../../testing/test-providers';
import { ToastService } from '../../core/http/toast.service';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { ClinicsList } from './clinics-list';

const clinic = {
  id: 'clinic-1',
  nameAr: 'عيادة',
  nameEn: 'Test clinic bakly',
  slug: 'test-clinic-bakly',
  region: 'Cairo',
  addressAr: 'شارع',
  addressEn: 'Street',
  city: 'Cairo',
  latitude: null,
  longitude: null,
  phone: '+20222222222',
  timezone: 'Africa/Cairo',
  isActive: true,
  showPrices: true,
  logoUrl: null,
  coverImageUrl: null,
};

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('ClinicsList suspend', () => {
  let fixture: ComponentFixture<ClinicsList>;
  let http: HttpTestingController;
  let dialogs: { open: ReturnType<typeof vi.fn> };
  let confirmAnswer: boolean;

  beforeEach(async () => {
    confirmAnswer = false;
    dialogs = { open: vi.fn(() => ({ afterClosed: () => of(confirmAnswer) })) };
    TestBed.configureTestingModule({
      providers: [
        ...provideTestApi(),
        ...provideTestTranslations('en'),
        provideHttpClientTesting(),
        { provide: MatDialog, useValue: dialogs },
        { provide: ToastService, useValue: { success: () => undefined, error: () => undefined } },
      ],
    });
    fixture = TestBed.createComponent(ClinicsList);
    fixture.detectChanges();
    http = TestBed.inject(HttpTestingController);
    http
      .expectOne((request) => request.url.includes('/console/clinics'))
      .flush({ items: [clinic], totalCount: 1, page: 1, pageSize: 20 });
    fixture.detectChanges();
    await tick();
  });

  // QA C-15: Suspend ran on the click, and a clinic losing its booking page and dashboard is not a one-click change.
  it('suspends only after the confirmation, and not at all when it is declined', async () => {
    const list = fixture.componentInstance as unknown as {
      setActive(row: Clinic, active: boolean): Promise<void>;
    };

    await list.setActive(clinic, false);
    expect(dialogs.open).toHaveBeenCalledWith(
      ConfirmDialog,
      expect.objectContaining({
        data: expect.objectContaining({
          titleKey: 'clinics.suspendTitle',
          confirmKey: 'clinics.suspend',
          params: { name: 'Test clinic bakly' },
        }),
      }),
    );
    // Declined: nothing was sent to the API.
    http.expectNone((request) => request.url.includes('/suspend'));

    confirmAnswer = true;
    const pending = list.setActive(clinic, false);
    await tick();
    const suspend = http.expectOne((request) => request.url.includes('/console/clinics/clinic-1/suspend'));
    expect(suspend.request.method).toBe('POST');
    suspend.flush({ ...clinic, isActive: false });
    await pending;
    await tick();

    // Activating back is not destructive, so it still needs no confirmation.
    dialogs.open.mockClear();
    const activating = list.setActive({ ...clinic, isActive: false }, true);
    await tick();
    expect(dialogs.open).not.toHaveBeenCalled();
    http.expectOne((request) => request.url.includes('/console/clinics/clinic-1/activate')).flush(clinic);
    await activating;
    await tick();
  });
});
