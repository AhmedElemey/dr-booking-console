import { formatEgyptPhone } from './phone';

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
