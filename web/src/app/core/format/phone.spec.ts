import { formatEgyptPhone, normalizeClinicPhone } from './phone';

describe('formatEgyptPhone', () => {
  it('groups an Egyptian mobile the way the other apps do', () => {
    expect(formatEgyptPhone('+201000000001')).toBe('+20 100 000 0001');
    expect(formatEgyptPhone('01000000001')).toBe('+20 100 000 0001');
    expect(formatEgyptPhone('+20 100 000 0001')).toBe('+20 100 000 0001');
    expect(formatEgyptPhone('٠١٠٠٠٠٠٠٠٠١')).toBe('+20 100 000 0001');
  });

  it('groups a landline by its area code', () => {
    expect(formatEgyptPhone('+20225781234')).toBe('+20 2 2578 1234');
    expect(formatEgyptPhone('+20401234567')).toBe('+20 40 123 4567');
  });

  it('leaves a number it cannot place alone rather than guessing a country', () => {
    expect(formatEgyptPhone('+966501234567')).toBe('+966501234567');
    expect(formatEgyptPhone('0223456789')).toBe('0223456789');
  });

  it('renders nothing for nothing', () => {
    expect(formatEgyptPhone(null)).toBe('');
    expect(formatEgyptPhone(undefined)).toBe('');
    expect(formatEgyptPhone('   ')).toBe('');
  });
});

describe('normalizeClinicPhone', () => {
  it('takes a mobile or a landline, the two shapes the API accepts for a clinic line', () => {
    expect(normalizeClinicPhone('01012345678')).toBe('+201012345678');
    expect(normalizeClinicPhone('+20 101 234 5678')).toBe('+201012345678');
    expect(normalizeClinicPhone('0221234567')).toBe('+20221234567');
    expect(normalizeClinicPhone('0020221234567')).toBe('+20221234567');
    expect(normalizeClinicPhone('0402123456')).toBe('+20402123456');
    expect(normalizeClinicPhone('٠١٠١٢٣٤٥٦٧٨')).toBe('+201012345678');
  });

  it('refuses what is not a phone number, so the form can say so before submit', () => {
    expect(normalizeClinicPhone('123')).toBeNull();
    expect(normalizeClinicPhone('Smile Care')).toBeNull();
    expect(normalizeClinicPhone('+966501234567')).toBeNull();
    expect(normalizeClinicPhone('')).toBeNull();
  });
});
