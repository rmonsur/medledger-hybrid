import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildFhirR4Bundle,
  buildZeroPiiQrPayload,
  generateQrSvgDataUrl,
} from '@/lib/handoffExport';
import { resetAuditChain } from '@/lib/hybridRouter';
import {
  DEFAULT_LEDGER_ID,
  DEFAULT_SYNC_ROOM_CODE,
  MedLedgerStore,
  normalizeSyncRoomCode,
} from '@/lib/ledgerStore';
import { assertZeroPii } from '@/lib/piiFirewall';
import { parseSanitizedLabelDeterministic, reconcileMedications } from '@/lib/rxnormVerifier';
import type { FixtureCase } from '@/types/medledger';

describe('Zero-PII Pharmacist Handoff Export (FHIR R4 + QR) & Caregiver Sync Room Store', () => {
  beforeEach(() => {
    resetAuditChain();
    window.localStorage.clear();
  });

  it('builds a valid Zero-PII HL7 FHIR R4 Bundle with RxNorm MedicationStatement and DetectedIssue entries', () => {
    const [norco] = parseSanitizedLabelDeterministic(
      'NORCO 5/325 MG\nSig: Take 1 tablet every 6 hours',
      'DISCHARGE',
      { redactedPiiFields: ['NAME', 'DOB', 'RX_NUMBER'] },
    );
    const [tylenol] = parseSanitizedLabelDeterministic(
      'TYLENOL EXTRA STRENGTH 500 MG\nDirections: Take 2 caplets every 6 hours (max 8 caplets in 24 hours)',
      'BOTTLE',
      { redactedPiiFields: ['NAME'] },
    );

    const items = [norco, tylenol];
    const alerts = reconcileMedications(items);
    const fakeRootHash = 'a'.repeat(64);

    const bundle = buildFhirR4Bundle(items, alerts, fakeRootHash);
    expect(bundle.resourceType).toBe('Bundle');
    expect(bundle.type).toBe('collection');
    expect(() => assertZeroPii(JSON.stringify(bundle))).not.toThrow();

    const medStatements = bundle.entry.filter(
      (e) => e.resource.resourceType === 'MedicationStatement',
    );
    const detectedIssues = bundle.entry.filter(
      (e) => e.resource.resourceType === 'DetectedIssue',
    );

    expect(medStatements).toHaveLength(2);
    expect(detectedIssues.length).toBeGreaterThanOrEqual(1);

    const firstMed = medStatements[0].resource;
    if (firstMed.resourceType === 'MedicationStatement') {
      expect(firstMed.medicationCodeableConcept.coding[0].system).toBe(
        'http://www.nlm.nih.gov/research/umls/rxnorm',
      );
      expect(firstMed.medicationCodeableConcept.coding[0].code).toBe('857005');
    }

    const hashExt = bundle.extension.find((ext) => ext.url.includes('audit-chain-root-sha256'));
    expect(hashExt?.valueString).toBe(fakeRootHash);
  });

  it('generates scannable ISO/IEC 18004 SVG QR codes for Version 4-L and Version 6-L payloads', () => {
    const [norco] = parseSanitizedLabelDeterministic(
      'NORCO 5/325 MG\nSig: Take 1 tablet every 6 hours',
      'DISCHARGE',
    );
    const alerts = reconcileMedications([norco]);
    const shortPayload = buildZeroPiiQrPayload([norco], alerts, 'b'.repeat(64));
    expect(shortPayload.length).toBeLessThanOrEqual(78);

    const qrV4 = generateQrSvgDataUrl(shortPayload);
    expect(qrV4.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
    expect(decodeURIComponent(qrV4)).toContain('viewBox="0 0 41 41"'); // 33 + 8 quiet zone

    const longPayload =
      'MEDLEDGER|PII:0B|ROOM:MED-2026|ACT:2|HELD:0|CRIT:1|APAP:5300/4000mg|RXCUI:857005+209459|SHA:1234567890abcdef12345678';
    expect(longPayload.length).toBeGreaterThan(78);
    const qrV6 = generateQrSvgDataUrl(longPayload);
    expect(decodeURIComponent(qrV6)).toContain('viewBox="0 0 49 49"'); // 41 + 8 quiet zone
  });

  it('unifies default ledgerId & Caregiver Sync Room code, toggles item held, and simulates bedside iPhone scans', async () => {
    const store = new MedLedgerStore();
    expect(store.getSyncState().ledgerId).toBe(DEFAULT_LEDGER_ID);
    expect(DEFAULT_LEDGER_ID).toBe('post-discharge-2026');
    expect(store.getSyncRoomCode()).toBe(DEFAULT_SYNC_ROOM_CODE);
    expect(normalizeSyncRoomCode('med-7x9k')).toBe('MED-7X9K');

    store.setSyncRoomCode('med-9a2z');
    expect(store.getSyncRoomCode()).toBe('MED-9A2Z');

    const sampleFixture: FixtureCase = {
      id: 'fixture-iphone-norco',
      title: 'Norco 5/325 mg',
      subtitle: 'Bedside iPhone Scan',
      scenarioTag: 'flagship',
      sourceType: 'DISCHARGE',
      imageUrl: '/fixtures/norco-5-325-bottle.png',
      rawOcrText:
        'Patient: Eleanor Vance\nDOB: 04/18/1951\nRX-884120\nNORCO 5/325 MG\nSig: Take 1 tablet every 6 hours',
      piiRegions: [],
    };

    const sim = await store.simulateBedsideIphoneScan(sampleFixture);
    expect(sim.items).toHaveLength(1);
    expect(sim.items[0].platform).toBe('iOS');
    expect(sim.items[0].inferenceSource).toBe('ON_DEVICE');
    expect(sim.auditLog.platform).toBe('iOS');
    expect(sim.auditLog.modelEngine).toBe('APPLE_FOUNDATION');
    expect(sim.auditLog.piiBytesSent).toBe(0);
    expect(sim.syncState.syncRoom?.lastRemotePlatform).toBe('iOS');

    const heldResult = await store.toggleItemHeld(sim.items[0].id);
    expect(heldResult.toggledItem?.held).toBe(true);
    expect(store.loadItems()[0].held).toBe(true);
  });
});
