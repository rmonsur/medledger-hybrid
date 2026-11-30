export type AppRoute = '/' | '/how-it-works' | '/jurisdictions' | '/for-pros' | '/privacy' | '/faq';

export interface NavPageSpec {
  path: Exclude<AppRoute, '/'>;
  label: string;
  shortLabel: string;
  documentTitle: string;
}

export const NAV_PAGES: readonly NavPageSpec[] = [
  {
    path: '/how-it-works',
    label: 'How it works',
    shortLabel: 'How it works',
    documentTitle: 'How It Works — MedLedger',
  },
  {
    path: '/jurisdictions',
    label: 'Jurisdictions',
    shortLabel: 'Jurisdictions',
    documentTitle: '7 Jurisdictions & Drug Database — MedLedger',
  },
  {
    path: '/for-pros',
    label: 'For clinicians',
    shortLabel: 'For clinicians',
    documentTitle: 'For Pharmacists & Clinicians — MedLedger',
  },
  {
    path: '/privacy',
    label: 'Privacy',
    shortLabel: 'Privacy',
    documentTitle: 'Privacy & Audit Proof — MedLedger',
  },
  {
    path: '/faq',
    label: 'FAQ',
    shortLabel: 'FAQ',
    documentTitle: 'FAQ — MedLedger',
  },
];

export const HOME_DOCUMENT_TITLE = 'MedLedger — Medication Safety Check';

export function resolveAppRoute(pathname: string): AppRoute {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  switch (normalized) {
    case '/how-it-works':
      return '/how-it-works';
    case '/jurisdictions':
      return '/jurisdictions';
    case '/for-pros':
      return '/for-pros';
    case '/privacy':
      return '/privacy';
    case '/faq':
      return '/faq';
    default:
      return '/';
  }
}

export function getDocumentTitleForRoute(route: AppRoute): string {
  const match = NAV_PAGES.find((page) => page.path === route);
  return match ? match.documentTitle : HOME_DOCUMENT_TITLE;
}
