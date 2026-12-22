import { isValidClinicSlug } from './slug';

describe('isValidClinicSlug', () => {
  it('accepts the slug the console promises and the API stores', () => {
    expect(isValidClinicSlug('smile-care')).toBe(true);
    expect(isValidClinicSlug('smilecare2')).toBe(true);
    expect(isValidClinicSlug('a')).toBe(true);
  });

  it('refuses anything the API would have to rewrite or refuse', () => {
    expect(isValidClinicSlug('Smile Care')).toBe(false);
    expect(isValidClinicSlug('smile--care')).toBe(false);
    expect(isValidClinicSlug('-smile')).toBe(false);
    expect(isValidClinicSlug('smile-')).toBe(false);
    expect(isValidClinicSlug('smile_care')).toBe(false);
    expect(isValidClinicSlug('عيادة')).toBe(false);
    expect(isValidClinicSlug('')).toBe(false);
    expect(isValidClinicSlug('a'.repeat(41))).toBe(false);
    expect(isValidClinicSlug('a'.repeat(40))).toBe(true);
  });
});
