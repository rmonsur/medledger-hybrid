import { describe, expect, it, beforeEach } from 'vitest';
import { MedLedgerStore } from '@/lib/ledgerStore';
import type { MedicationItem, ReconciliationAlert } from '@/types/medledger';

const SAMPLE_ITEMS: MedicationItem[] = [
  {
    id: 'med-norco-undo-1',
    brandName: 'Norco 5/325 mg',
    genericIngredients: [
      { name: 'hydrocodone', strengthMg: 5 },
      { name: 'acetaminophen', strengthMg: 325 },
    ],
    sigRaw: 'Take 1 tablet by mouth every 6 hours as needed for pain',
    dosesPerDay: 4,
    dailyTotalMg: 1320,
    sourceType: 'DISCHARGE',
    inferenceSource: 'ON_DEVICE',
    confidence: 0.98,
    redactedPiiFields: ['NAME', 'DOB', 'RX_NUMBER'],
    createdAt: '2026-11-29T10:00:00.000Z',
    held: false,
    platform: 'Web',
  },
  {
    id: 'med-napa-undo-2',
    brandName: 'Napa Extend 665 mg',
    genericIngredients: [{ name: 'acetaminophen', strengthMg: 665 }],
    sigRaw: 'Take 2 tablets by mouth every 8 hours for fever',
    dosesPerDay: 6,
    dailyTotalMg: 3990,
    sourceType: 'BOTTLE',
    inferenceSource: 'ON_DEVICE',
    confidence: 0.97,
    redactedPiiFields: ['NAME', 'DOB'],
    createdAt: '2026-11-29T10:01:00.000Z',
    held: false,
    platform: 'Web',
    originRegion: 'BD',
    whoInnName: 'paracetamol',
  },
];

const SAMPLE_ALERTS: ReconciliationAlert[] = [
  {
    id: 'alert-apap-undo-1',
    severity: 'CRITICAL',
    title: 'Acetaminophen exceeds daily safe limit',
    description: 'Combined acetaminophen across Norco and Napa Extend reaches 5,290 mg/day.',
    conflictingItemIds: ['med-norco-undo-1', 'med-napa-undo-2'],
    activeIngredient: 'acetaminophen',
    cumulativeDailyMg: 5290,
    ceilingMg: 4000,
    deterministicRuleId: 'RXN-CEIL-ACETAMINOPHEN',
    fdaCitationUrls: ['https://www.fda.gov/drugs'],
    groundingSource: 'OFFLINE_REFERENCE_CACHE',
  },
];

describe('Best-in-Class Non-Destructive Undo Snapshot Recovery', () => {
  beforeEach(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
  });

  it('restores cleared or removed medications and alerts in exact order', async () => {
    const store = new MedLedgerStore('undo-test-ledger');
    store.saveItemsLocally(SAMPLE_ITEMS);
    store.saveAlertsLocally(SAMPLE_ALERTS);

    store.clearLocalLedger();
    expect(store.loadItems()).toHaveLength(0);
    expect(store.loadAlerts()).toHaveLength(0);

    await store.restoreSnapshot(SAMPLE_ITEMS, SAMPLE_ALERTS);

    const restoredItems = store.loadItems();
    const restoredAlerts = store.loadAlerts();
    expect(restoredItems.map((i) => i.id)).toEqual(['med-norco-undo-1', 'med-napa-undo-2']);
    expect(restoredAlerts).toHaveLength(1);
    expect(restoredAlerts[0].cumulativeDailyMg).toBe(5290);
  });

  it('hard-blocks restoring any snapshot tainted with raw patient PII (0 B egress invariant)', async () => {
    const store = new MedLedgerStore('undo-pii-test');
    const taintedItem: MedicationItem = {
      ...SAMPLE_ITEMS[0],
      sigRaw: 'Patient: Eleanor Vance DOB: 04/12/1949 RX-8842109 Take 1 tablet q6h',
    };

    await expect(store.restoreSnapshot([taintedItem], [])).rejects.toThrow();
  });
});
