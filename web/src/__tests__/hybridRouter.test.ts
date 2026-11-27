import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  checkOnDeviceAvailability,
  escalateFdaGroundingCloud,
  extractMedicationHybrid,
  generateCaregiverAudioTTS,
} from '@/lib/hybridRouter';

describe('Firebase AI Logic Hybrid Router & 3-Layer Fail-Open Guard', () => {
  afterEach(() => {
    delete window.LanguageModel;
    vi.restoreAllMocks();
  });

  it('activates Layer 1 fail-open guard when window.LanguageModel is undefined', async () => {
    delete window.LanguageModel;

    const status = await checkOnDeviceAvailability();
    expect(status.languageModelPresent).toBe(false);
    expect(status.availability).toBe('unsupported');
    expect(status.canRunOnDevice).toBe(false);
    expect(status.failOpenGuardActive).toBe(true);
  });

  it('detects available vs downloadable Chrome LanguageModel status accurately', async () => {
    window.LanguageModel = {
      availability: vi.fn().mockResolvedValue('available'),
    };
    const ready = await checkOnDeviceAvailability();
    expect(ready.languageModelPresent).toBe(true);
    expect(ready.availability).toBe('available');
    expect(ready.canRunOnDevice).toBe(true);
    expect(ready.failOpenGuardActive).toBe(false);

    window.LanguageModel = {
      availability: vi.fn().mockResolvedValue('downloadable'),
    };
    const pending = await checkOnDeviceAvailability();
    expect(pending.availability).toBe('downloadable');
    expect(pending.canRunOnDevice).toBe(false);
    expect(pending.failOpenGuardActive).toBe(true);
  });

  it('blocks cloud egress in Airplane Mode when window.LanguageModel is undefined and guarantees piiBytesSent === 0', async () => {
    delete window.LanguageModel;

    const rawTextWithPii = [
      'Patient: Eleanor Vance',
      'DOB: 04/18/1951',
      'Address: 742 Evergreen Terrace, Springfield, IL 62704',
      'Prescriber: Dr. Priya Patel, MD',
      'RX-884120',
      'NORCO 5/325 MG TABLETS',
      'Sig: Take 1 tablet by mouth every 6 hours as needed for pain',
    ].join('\n');

    const result = await extractMedicationHybrid(rawTextWithPii, 'BOTTLE', {
      airplaneMode: true,
      judgeCloudFallback: false,
    });

    expect(result.inferenceSource).toBe('ON_DEVICE');
    expect(result.blockedFailOpen).toBe(true);
    expect(result.items).toHaveLength(1);
    expect(result.items[0].brandName).toBe('Norco 5/325');
    expect(result.items[0].dosesPerDay).toBe(4);
    expect(result.items[0].redactedPiiFields).toEqual(
      expect.arrayContaining(['NAME', 'DOB', 'ADDRESS', 'PRESCRIBER', 'RX_NUMBER']),
    );

    // Egress Audit Log strict zero-PII proof
    expect(result.auditLog.piiBytesSent).toBe(0);
    expect(result.auditLog.totalBytesSent).toBe(0);
    expect(result.auditLog.mode).toBe('ON_DEVICE');
    expect(result.auditLog.blockedFailOpen).toBe(true);
    expect(result.auditLog.payloadSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(result.auditLog.sanitizedPayloadPreview).not.toContain('Eleanor Vance');
    expect(result.auditLog.sanitizedPayloadPreview).not.toContain('RX-884120');
  });

  it('returns cached FDA citations offline with piiBytesSent === 0 and strips non-generic tokens', async () => {
    const grounding = await escalateFdaGroundingCloud(
      ['acetaminophen', 'hydrocodone', 'Patient: Eleanor Vance'],
      'Cumulative acetaminophen 5,300 mg/day exceeds 4,000 mg/day reference ceiling.',
      { airplaneMode: true },
    );

    expect(grounding.groundingSource).toBe('OFFLINE_REFERENCE_CACHE');
    expect(grounding.citationUrls.length).toBeGreaterThan(0);
    expect(grounding.auditLog.piiBytesSent).toBe(0);
    expect(grounding.auditLog.totalBytesSent).toBe(0);
    expect(grounding.auditLog.sanitizedPayloadPreview).toContain('acetaminophen');
    expect(grounding.auditLog.sanitizedPayloadPreview).not.toContain('Eleanor Vance');
  });

  it('scrubs PII and logs piiBytesSent === 0 on caregiver TTS generation', async () => {
    const tts = await generateCaregiverAudioTTS(
      'Alert for Patient: Eleanor Vance — combined labels exceed daily acetaminophen ceiling. Contact Dr. Priya Patel.',
      {
        airplaneMode: true,
        speakBrowserFallback: false,
      },
    );

    expect(tts.auditLog.piiBytesSent).toBe(0);
    expect(tts.auditLog.totalBytesSent).toBe(0);
    expect(tts.auditLog.sanitizedPayloadPreview).not.toContain('Eleanor Vance');
    expect(tts.auditLog.sanitizedPayloadPreview).not.toContain('Priya Patel');
  });
});
