const ARABIC_INDIC_ZERO = 0x0660;
const EXTENDED_ARABIC_INDIC_ZERO = 0x06f0;

/** Arabic-Indic and Persian digits to ASCII, so a number typed in Arabic still reads as a number. */
export function toAsciiDigits(value: string): string {
  return value.replace(/[٠-٩۰-۹]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(
      code >= EXTENDED_ARABIC_INDIC_ZERO
        ? code - EXTENDED_ARABIC_INDIC_ZERO
        : code - ARABIC_INDIC_ZERO,
    );
  });
}

/** An Egyptian mobile in E.164 (`01012345678` becomes `+201012345678`), or null when it is not one. */
export function normalizeEgyptPhone(input: string): string | null {
  const digits = toAsciiDigits(input).replace(/[\s\-().]/g, '');
  const match = /^(?:\+?20|0)?(1[0125]\d{8})$/.exec(digits);
  return match ? `+20${match[1]}` : null;
}

/**
 * An Egyptian clinic line: a mobile (010/011/012/015) or a landline (area code 2-9, 8 or 9 digits in all), normalized
 * to E.164, or null when it is neither. The API applies the same two shapes, so the form refuses exactly what the
 * server would refuse instead of letting the supervisor submit and read the answer afterwards.
 */
export function normalizeClinicPhone(input: string): string | null {
  const mobile = normalizeEgyptPhone(input);
  if (mobile) {
    return mobile;
  }
  const cleaned = toAsciiDigits(input).replace(/[\s\-().]/g, '');
  const digits = cleaned.startsWith('00') ? `+${cleaned.slice(2)}` : cleaned;
  const match = /^(?:\+?20|0)?([2-9]\d{7,8})$/.exec(digits);
  return match ? `+20${match[1]}` : null;
}

/**
 * A number as the console shows it, grouped the way the dashboard, the website and the app group one:
 * `+20 101 234 5678` for a mobile, `+20 2 2578 1234` for a Cairo landline, `+20 40 123 4567` for a governorate one.
 * Anything that is not an Egyptian number comes back as it arrived: guessing its country would read worse than
 * showing what the API gave us.
 */
export function formatEgyptPhone(value: string | null | undefined): string {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return '';
  const e164 = normalizeEgyptPhone(trimmed) ?? trimmed;
  const mobile = /^\+20(1\d{2})(\d{3})(\d{4})$/.exec(e164);
  if (mobile) return `+20 ${mobile[1]} ${mobile[2]} ${mobile[3]}`;
  const cairo = /^\+202(\d{4})(\d{4})$/.exec(e164);
  if (cairo) return `+20 2 ${cairo[1]} ${cairo[2]}`;
  const governorate = /^\+20([3-9]\d)(\d{3})(\d{4})$/.exec(e164);
  if (governorate) return `+20 ${governorate[1]} ${governorate[2]} ${governorate[3]}`;
  const shortArea = /^\+20([3-9])(\d{3})(\d{4})$/.exec(e164);
  if (shortArea) return `+20 ${shortArea[1]} ${shortArea[2]} ${shortArea[3]}`;
  return e164;
}
