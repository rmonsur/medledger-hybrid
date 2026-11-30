import { describe, expect, it } from 'vitest';
import {
  getDocumentTitleForRoute,
  HOME_DOCUMENT_TITLE,
  NAV_PAGES,
  resolveAppRoute,
} from '@/lib/routes';
import { DEFAULT_RXNORM_TABLE } from '@/lib/rxnormVerifier';

describe('Editorial SPA routes & complete database integrity', () => {
  it('resolves all four editorial routes and trailing slashes cleanly', () => {
    expect(resolveAppRoute('/')).toBe('/');
    expect(resolveAppRoute('/how-it-works')).toBe('/how-it-works');
    expect(resolveAppRoute('/how-it-works/')).toBe('/how-it-works');
    expect(resolveAppRoute('/jurisdictions')).toBe('/jurisdictions');
    expect(resolveAppRoute('/jurisdictions/')).toBe('/jurisdictions');
    expect(resolveAppRoute('/for-pros')).toBe('/for-pros');
    expect(resolveAppRoute('/privacy')).toBe('/privacy');
    expect(resolveAppRoute('/privacy/')).toBe('/privacy');
    expect(resolveAppRoute('/faq')).toBe('/faq');
    expect(resolveAppRoute('/unknown-path')).toBe('/');
  });

  it('keeps static privacy-safe document titles for every route', () => {
    expect(getDocumentTitleForRoute('/')).toBe(HOME_DOCUMENT_TITLE);
    for (const page of NAV_PAGES) {
      expect(getDocumentTitleForRoute(page.path)).toBe(page.documentTitle);
      expect(page.documentTitle.toLowerCase()).not.toContain('eleanor');
    }
  });

  it('exposes all 7 jurisdictions and complete offline drug catalog on /jurisdictions', () => {
    const regions = new Set(
      DEFAULT_RXNORM_TABLE.brandProducts.map((product) => product.region ?? 'US'),
    );
    expect(regions.has('US')).toBe(true);
    expect(regions.has('IN')).toBe(true);
    expect(regions.has('UK')).toBe(true);
    expect(regions.has('EU')).toBe(true);
    expect(regions.has('CN')).toBe(true);
    expect(regions.has('BD')).toBe(true);
    expect(regions.has('SG')).toBe(true);
    expect(DEFAULT_RXNORM_TABLE.ingredients.length).toBeGreaterThanOrEqual(44);
    expect(DEFAULT_RXNORM_TABLE.brandProducts.length).toBeGreaterThanOrEqual(121);
    expect(DEFAULT_RXNORM_TABLE.interactionPairs.length).toBeGreaterThanOrEqual(16);
  });
});
