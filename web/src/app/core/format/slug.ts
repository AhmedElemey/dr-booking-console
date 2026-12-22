/**
 * The slug rule the console shows and the API stores: lowercase letters, digits and single hyphens, up to 40
 * characters. The server sanitizes a typed slug into shape, which silently gives a clinic a short link nobody chose,
 * so the form checks the typed value first and says what is wrong instead.
 */
const CLINIC_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function isValidClinicSlug(value: string): boolean {
  return value.length > 0 && value.length <= 40 && CLINIC_SLUG.test(value);
}
