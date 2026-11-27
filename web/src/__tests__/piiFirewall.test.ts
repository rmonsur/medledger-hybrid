import { describe, expect, it } from 'vitest';
import {
  assertZeroPii,
  PIIEgressViolationError,
  redactTextPii,
} from '@/lib/piiFirewall';

describe('Layer 1 — Optical & Text PII Firewall', () => {
  it('redacts 100% of Name, DOB, Address, Phone, Prescriber, Rx#, MRN, SSN, and Email while preserving clinical drug/sig text', () => {
    const rawBottleLabel = [
      'COMMUNITY CARE PHARMACY',
      'Patient: Eleanor Vance',
      'DOB: 04/18/1951',
      'MRN-402918',
      'Address: 742 Evergreen Terrace, Springfield, IL 62704',
      'Phone: (415) 555-0192',
      'Prescriber: Dr. Priya Patel, MD',
      'RX-884120 | OTC-992104 | Rx#: 448912',
      'Email: eleanor.vance@example.org | SSN: 123-45-6789',
      'NORCO 5/325 MG TABLETS',
      'Sig: Take 1 tablet by mouth every 6 hours as needed for pain',
    ].join('\n');

    const result = redactTextPii(rawBottleLabel);

    expect(result.residualPiiBytes).toBe(0);
    expect(result.piiMatchesCount).toBeGreaterThanOrEqual(9);
    expect(result.redactedFields).toEqual(
      expect.arrayContaining([
        'NAME',
        'DOB',
        'MRN',
        'ADDRESS',
        'PHONE',
        'PRESCRIBER',
        'RX_NUMBER',
        'EMAIL',
        'SSN',
      ]),
    );

    // Raw sensitive strings must be completely absent
    expect(result.sanitizedText).not.toContain('Eleanor Vance');
    expect(result.sanitizedText).not.toContain('04/18/1951');
    expect(result.sanitizedText).not.toContain('MRN-402918');
    expect(result.sanitizedText).not.toContain('742 Evergreen Terrace');
    expect(result.sanitizedText).not.toContain('415');
    expect(result.sanitizedText).not.toContain('Priya Patel');
    expect(result.sanitizedText).not.toContain('RX-884120');
    expect(result.sanitizedText).not.toContain('OTC-992104');
    expect(result.sanitizedText).not.toContain('448912');
    expect(result.sanitizedText).not.toContain('eleanor.vance@example.org');
    expect(result.sanitizedText).not.toContain('123-45-6789');

    // Typed redaction tokens must be present
    expect(result.sanitizedText).toContain('[REDACTED_NAME]');
    expect(result.sanitizedText).toContain('[REDACTED_DOB]');
    expect(result.sanitizedText).toContain('[REDACTED_MRN]');
    expect(result.sanitizedText).toContain('[REDACTED_ADDRESS]');
    expect(result.sanitizedText).toContain('[REDACTED_PHONE]');
    expect(result.sanitizedText).toContain('[REDACTED_PRESCRIBER]');
    expect(result.sanitizedText).toContain('[REDACTED_RX_NUMBER]');

    // Clinical drug name, strength, and sig must remain intact
    expect(result.sanitizedText).toContain('NORCO 5/325 MG TABLETS');
    expect(result.sanitizedText).toContain(
      'Sig: Take 1 tablet by mouth every 6 hours as needed for pain',
    );

    // Secondary zero-PII commit gate must pass without throwing
    expect(() => assertZeroPii(result.sanitizedText)).not.toThrow();
  });

  it('throws PIIEgressViolationError if unredacted PII is passed to assertZeroPii', () => {
    const leaks = [
      'Patient: Margaret Chen',
      'DOB: 1948-11-02',
      'Call 415-555-0192 with questions',
      'Prescribed by Dr. Marcus Holloway, MD',
      'Refill RX-774901 immediately',
      'Record MRN-991042',
      'Ship to 1200 Market Street, San Francisco, CA 94102',
      'SSN: 987-65-4321',
      'Send PDF to family.caregiver@clinic.org',
    ];

    for (const leakyPayload of leaks) {
      expect(() => assertZeroPii(leakyPayload)).toThrow(PIIEgressViolationError);
    }
  });

  it('allows clean anonymized generic compound payloads through assertZeroPii', () => {
    const anonymizedWirePayload = JSON.stringify({
      genericCompounds: ['acetaminophen', 'hydrocodone', 'warfarin', 'aspirin'],
      queryScope: 'FDA_DAILYMED_LABEL_SAFETY_SUMMARY',
    });

    expect(() => assertZeroPii(anonymizedWirePayload)).not.toThrow();
  });
});
