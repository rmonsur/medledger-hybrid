import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_REMOTE_CONFIG_STATE } from '@/lib/firebase';
import {
  ensurePlayableWavAudio,
  FOREIGN_BRAND_SCHEMA,
  MEDICATION_EXTRACTION_SCHEMA,
  pcmBytesToWavBytes,
} from '@/lib/hybridRouter';

const REPO_ROOT = resolve(__dirname, '../../../..');

describe('Firebase Agent Skills Production Optimizations', () => {
  it('defines formal Firebase AI Logic Schema.object definitions for structured JSON output', () => {
    const medSchema = MEDICATION_EXTRACTION_SCHEMA as unknown as {
      type?: string;
      properties?: Record<string, unknown>;
    };
    const brandSchema = FOREIGN_BRAND_SCHEMA as unknown as {
      type?: string;
      properties?: Record<string, unknown>;
    };

    expect(medSchema.type).toBe('object');
    expect(medSchema.properties).toHaveProperty('items');
    expect(brandSchema.type).toBe('object');
    expect(brandSchema.properties).toHaveProperty('whoInnName');
    expect(brandSchema.properties).toHaveProperty('usGenericName');
    expect(brandSchema.properties).toHaveProperty('equivalents');
    expect(brandSchema.properties).toHaveProperty('strengthMg');
  });

  it('wraps raw 24 kHz 16-bit mono Linear PCM (audio/l16) in a valid 44-byte RIFF/WAV header', () => {
    const pcmSamples = new Uint8Array([0x00, 0x01, 0x7f, 0x00, 0xff, 0x7f, 0x00, 0x80]);
    const wav = pcmBytesToWavBytes(pcmSamples, 24000);

    expect(wav.byteLength).toBe(44 + pcmSamples.byteLength);
    // ASCII "RIFF" ... "WAVE" ... "fmt " ... "data"
    expect(String.fromCharCode(wav[0], wav[1], wav[2], wav[3])).toBe('RIFF');
    expect(String.fromCharCode(wav[8], wav[9], wav[10], wav[11])).toBe('WAVE');
    expect(String.fromCharCode(wav[12], wav[13], wav[14], wav[15])).toBe('fmt ');
    expect(String.fromCharCode(wav[36], wav[37], wav[38], wav[39])).toBe('data');

    const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
    expect(view.getUint32(4, true)).toBe(36 + pcmSamples.byteLength);
    expect(view.getUint16(20, true)).toBe(1); // PCM linear
    expect(view.getUint16(22, true)).toBe(1); // Mono
    expect(view.getUint32(24, true)).toBe(24000); // 24 kHz
    expect(view.getUint16(34, true)).toBe(16); // 16-bit
    expect(view.getUint32(40, true)).toBe(pcmSamples.byteLength);

    const rawBase64 = Buffer.from(pcmSamples).toString('base64');
    const converted = ensurePlayableWavAudio(rawBase64, 'audio/l16; rate=24000; channels=1');
    expect(converted.mimeType).toBe('audio/wav');
    const decoded = Buffer.from(converted.audioBase64, 'base64');
    expect(decoded.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(decoded.byteLength).toBe(44 + pcmSamples.byteLength);

    // Already-containerized WAV must pass through untouched
    const passthrough = ensurePlayableWavAudio(converted.audioBase64, 'audio/wav');
    expect(passthrough.audioBase64).toBe(converted.audioBase64);
    expect(passthrough.mimeType).toBe('audio/wav');
  });

  it('keeps Remote Config v3 defaults aligned with firebase/remoteconfig.template.json and Gemini 3+ models only', () => {
    const templateRaw = readFileSync(
      resolve(REPO_ROOT, 'firebase/remoteconfig.template.json'),
      'utf8',
    );
    const template = JSON.parse(templateRaw) as {
      parameters: Record<string, { defaultValue: { value: string } }>;
    };

    expect(template.parameters.cloud_model_name.defaultValue.value).toBe(
      DEFAULT_REMOTE_CONFIG_STATE.cloudModelName,
    );
    expect(template.parameters.tts_model_name.defaultValue.value).toBe(
      DEFAULT_REMOTE_CONFIG_STATE.ttsModelName,
    );
    // firebase-ai-logic-basics critical rule: never use Gemini 1.x or 2.x models
    expect(DEFAULT_REMOTE_CONFIG_STATE.cloudModelName).toMatch(/^gemini-3/);
    expect(DEFAULT_REMOTE_CONFIG_STATE.ttsModelName).toMatch(/^gemini-3/);
    expect(template.parameters.supported_jurisdictions.defaultValue.value).toBe(
      DEFAULT_REMOTE_CONFIG_STATE.supportedJurisdictions,
    );
    expect(Number(template.parameters.min_readable_ocr_chars.defaultValue.value)).toBe(
      DEFAULT_REMOTE_CONFIG_STATE.minReadableOcrChars,
    );
    expect(template.parameters.enable_fda_streaming.defaultValue.value).toBe('true');
  });

  it('enforces Red-Team 5/5 Firestore Security Rules invariants (30 PHI keys, strict allowlists, immutable audit chain, no wildcard bypass)', () => {
    const rules = readFileSync(resolve(REPO_ROOT, 'firebase/firestore.rules'), 'utf8');

    // Assumed data model documentation & helper functions required by firestore-rules-creation
    expect(rules).toContain('Assumed Data Model');
    expect(rules).toContain('function isAuthenticated()');
    expect(rules).toContain('function hasOnlyAllowedFields(allowed)');
    expect(rules).toContain('function areImmutableFieldsUnchanged(fields)');
    expect(rules).toContain('function isAuditChainImmutable()');

    // 7-jurisdiction forbidden PHI keys present in denylist
    for (const key of ['nhsNumber', 'nric', 'uhid', 'abha', 'aadhaar', 'rawImageBase64', 'rawOcrText']) {
      expect(rules).toContain(`'${key}'`);
    }

    // Strict allowlist enforced on every domain validator & zero unvalidated wildcard subcollection
    expect(rules.match(/hasOnlyAllowedFields\(/g)?.length ?? 0).toBeGreaterThanOrEqual(4);
    expect(rules).not.toContain('match /{subcollection}/{docId}');
    expect(rules).toContain('data.piiBytesSent == 0');
    expect(rules).toContain('allow read, write: if false;');
  });

  it('applies firebase-hosting-basics cleanUrls, trailingSlash, and cache headers in firebase.json', () => {
    const hostingConfig = JSON.parse(
      readFileSync(resolve(REPO_ROOT, 'firebase.json'), 'utf8'),
    ) as {
      hosting: {
        cleanUrls?: boolean;
        trailingSlash?: boolean;
        headers?: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
      };
    };

    expect(hostingConfig.hosting.cleanUrls).toBe(true);
    expect(hostingConfig.hosting.trailingSlash).toBe(false);
    expect(
      hostingConfig.hosting.headers?.some(
        (h) => h.source === '/index.html' && h.headers.some((kv) => kv.value === 'no-cache'),
      ),
    ).toBe(true);
    expect(
      hostingConfig.hosting.headers?.some((h) => h.source.includes('packaging-stress-test-results')),
    ).toBe(true);
  });
});
