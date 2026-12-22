import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { of } from 'rxjs';

import { provideTestApi, provideTestTranslations } from '../../../testing/test-providers';
import { ToastService } from '../../core/http/toast.service';
import { ClinicCreateDialog } from './clinic-create-dialog';
import { ClinicsList } from './clinics-list';

const clinic = {
  id: 'clinic-1',
  nameAr: 'عيادة',
  nameEn: 'Smile Care',
  slug: 'smile-care',
  region: 'Cairo',
  addressAr: 'شارع',
  addressEn: 'Street',
  city: 'Cairo',
  latitude: 30.0444,
  longitude: 31.2357,
  phone: '0221234567',
  timezone: 'Africa/Tripoli',
  isActive: true,
  showPrices: true,
  logoUrl: null,
  coverImageUrl: null,
};

const places = {
  governorates: [
    {
      id: 'g1',
      code: 'cairo',
      nameAr: 'القاهرة',
      nameEn: 'Cairo',
      sortOrder: 1,
      isActive: true,
      cities: [
        { id: 'c1', governorateId: 'g1', nameAr: 'القاهرة', nameEn: 'Cairo', sortOrder: 1, isActive: true },
      ],
    },
  ],
};

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('ClinicCreateDialog in edit mode', () => {
  let http: HttpTestingController;
  let closed: unknown;

  beforeEach(() => {
    closed = undefined;
    TestBed.configureTestingModule({
      providers: [
        ...provideTestApi(),
        ...provideTestTranslations('en'),
        provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useValue: { clinic } },
        { provide: MatDialogRef, useValue: { close: (value: unknown) => (closed = value) } },
        { provide: ToastService, useValue: { success: () => undefined, error: () => undefined } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  it('opens filled with the clinic and saves it back to its own row', async () => {
    const fixture = TestBed.createComponent(ClinicCreateDialog);
    fixture.detectChanges();
    await tick();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('h2')?.textContent).toContain('Edit clinic');
    expect(el.querySelector<HTMLInputElement>('input[name="phone"]')?.value).toBe('0221234567');
    expect(el.querySelector<HTMLInputElement>('input[name="nameEn"]')?.value).toBe('Smile Care');

    // The dialog opens on the clinic's own place, matched from the platform's list by name (item 13).
    http.expectOne((r) => r.url.includes('/console/places')).flush(places);
    await tick();

    const dialog = fixture.componentInstance as unknown as {
      draft: { phone: string };
      save(): Promise<void>;
    };
    dialog.draft.phone = '0501234567';
    const saving = dialog.save();
    await tick();

    const put = http.expectOne((r) => r.url.endsWith('/console/clinics/clinic-1') && r.method === 'PUT');
    // The number travels as the API stores it, not as it was typed: 0501234567 is the landline +20501234567.
    expect(put.request.body.phone).toBe('+20501234567');
    expect(put.request.body.slug).toBe('smile-care');
    // The words are the only thing this form edits: the clinic keeps its place on the map and its own zone.
    expect(put.request.body.latitude).toBe(30.0444);
    expect(put.request.body.longitude).toBe(31.2357);
    expect(put.request.body.timezone).toBe('Africa/Tripoli');
    // The place travels as the ids of the list, with the display copy beside them.
    expect(put.request.body.governorateId).toBe('g1');
    expect(put.request.body.cityId).toBe('c1');
    put.flush({ ...clinic, phone: '0501234567' });
    await saving;

    expect((closed as { phone: string }).phone).toBe('0501234567');
  });
});

describe('ClinicsList edit action', () => {
  let dialogs: { open: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    dialogs = { open: vi.fn(() => ({ afterClosed: () => of(null) })) };
    TestBed.configureTestingModule({
      providers: [
        ...provideTestApi(),
        ...provideTestTranslations('en'),
        provideHttpClientTesting(),
        { provide: MatDialog, useValue: dialogs },
        { provide: ToastService, useValue: { success: () => undefined, error: () => undefined } },
      ],
    });
    const fixture = TestBed.createComponent(ClinicsList);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http
      .expectOne((r) => r.url.includes('/console/clinics'))
      .flush({ items: [clinic], totalCount: 1, page: 1, pageSize: 20 });
    fixture.detectChanges();
    await tick();
  });

  it('opens the form on the clinic that was clicked', async () => {
    const list = TestBed.createComponent(ClinicsList).componentInstance as unknown as {
      edit(row: typeof clinic): Promise<void>;
    };
    await list.edit(clinic);
    expect(dialogs.open).toHaveBeenCalledWith(
      ClinicCreateDialog,
      expect.objectContaining({ data: { clinic } }),
    );
  });
});
