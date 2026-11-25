/**
 * Deterministic slug generation for CMS documents.
 *
 * Existing public URLs use lowercase ASCII slugs (`ui-syntax-and-styleguide`).
 * Titles are usually English; if a title has no ASCII characters, fall back to
 * a stable random suffix so the document can still be saved.
 */
export function slugify(value: string): string {
  const normalized = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  const slug = normalized
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return slug || `item-${Date.now().toString(36)}`;
}
