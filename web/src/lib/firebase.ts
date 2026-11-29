/**
 * Firebase Web Critical-Path Stack Initialization
 *
 * Integrates:
 *  - Firebase App (`firebase/app`)
 *  - Firebase App Check with ReCaptchaEnterpriseProvider (`firebase/app-check`)
 *  - Cloud Firestore with multi-tab IndexedDB offline persistence (`firebase/firestore`)
 *  - Firebase Remote Config dynamic clinical guardrails (`firebase/remote-config`)
 *  - Firebase Anonymous Auth for per-caregiver ledger scoping (`firebase/auth`)
 *
 * Zero hardcoded secrets: reads strictly from `import.meta.env.VITE_FIREBASE_*`
 * and degrades gracefully to offline/demo mode when `.env.local` keys are absent.
 */

import { getApp, getApps, initializeApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app';
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  ReCaptchaV3Provider,
  type AppCheck,
} from 'firebase/app-check';
import { getAuth, signInAnonymously, type Auth, type User } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import {
  fetchAndActivate,
  getRemoteConfig,
  getValue,
  type RemoteConfig,
} from 'firebase/remote-config';
import type { RemoteConfigState } from '@/types/medledger';

const PLACEHOLDER_REGEX = /^(?:your[_-]|replace[_-]|placeholder|demo[_-]|xxx|<)/i;

function readEnv(key: keyof ImportMetaEnv): string {
  const value = import.meta.env?.[key];
  return typeof value === 'string' ? value.trim() : '';
}

function isRealConfigValue(value: string): boolean {
  return value.length >= 6 && !PLACEHOLDER_REGEX.test(value);
}

const firebaseConfig: FirebaseOptions = {
  apiKey: readEnv('VITE_FIREBASE_API_KEY'),
  authDomain: readEnv('VITE_FIREBASE_AUTH_DOMAIN'),
  projectId: readEnv('VITE_FIREBASE_PROJECT_ID'),
  storageBucket: readEnv('VITE_FIREBASE_STORAGE_BUCKET'),
  messagingSenderId: readEnv('VITE_FIREBASE_MESSAGING_SENDER_ID'),
  appId: readEnv('VITE_FIREBASE_APP_ID'),
};

export const isFirebaseConfigured: boolean =
  isRealConfigValue(firebaseConfig.apiKey ?? '') &&
  isRealConfigValue(firebaseConfig.projectId ?? '') &&
  isRealConfigValue(firebaseConfig.appId ?? '');

export const DEFAULT_REMOTE_CONFIG_STATE: RemoteConfigState = {
  cloudModelName: 'gemini-3.5-flash-lite',
  ttsModelName: 'gemini-3.8-flash-tts',
  acetaminophenCeilingMg: 4000,
  ibuprofenCeilingMg: 3200,
  strictPiiRedaction: true,
  allowCloudFallback: true,
  minExtractionConfidence: 0.75,
  supportedJurisdictions: 'US,IN,UK,EU,CN,BD,SG',
  minReadableOcrChars: 15,
  enableFdaStreaming: true,
  minimumSupportedAppVersion: '1.0.0',
  source: 'default',
  fetchedAt: new Date(0).toISOString(),
};

export interface FirebaseServiceContainer {
  configured: boolean;
  app: FirebaseApp | null;
  auth: Auth | null;
  db: Firestore | null;
  appCheck: AppCheck | null;
  remoteConfig: RemoteConfig | null;
}

let cachedServices: FirebaseServiceContainer | null = null;

function initFirestoreWithOfflineCache(app: FirebaseApp): Firestore {
  try {
    return initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    // Already initialized (e.g., Vite HMR reload) or IndexedDB unavailable (private/jsdom env)
    return getFirestore(app);
  }
}

function initAppCheckSafe(app: FirebaseApp): AppCheck | null {
  if (typeof window === 'undefined') {
    return null;
  }

  // Only configure debug token during local dev when explicitly supplied via local env var.
  // Never hardcode or commit debug token UUIDs into source control.
  const localDebugToken = readEnv('VITE_FIREBASE_APPCHECK_DEBUG_TOKEN');
  if (import.meta.env.DEV && localDebugToken && !PLACEHOLDER_REGEX.test(localDebugToken)) {
    (self as Window).FIREBASE_APPCHECK_DEBUG_TOKEN =
      localDebugToken === 'true' ? true : localDebugToken;
  }

  const enterpriseKey =
    readEnv('VITE_FIREBASE_RECAPTCHA_ENTERPRISE_SITE_KEY') ||
    readEnv('VITE_RECAPTCHA_ENTERPRISE_SITE_KEY' as keyof ImportMetaEnv);
  const v3Key =
    readEnv('VITE_FIREBASE_RECAPTCHA_V3_SITE_KEY' as keyof ImportMetaEnv) ||
    readEnv('VITE_RECAPTCHA_V3_SITE_KEY' as keyof ImportMetaEnv);

  if (isRealConfigValue(enterpriseKey)) {
    try {
      return initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider(enterpriseKey),
        isTokenAutoRefreshEnabled: true,
      });
    } catch {
      return null;
    }
  }

  if (isRealConfigValue(v3Key)) {
    try {
      return initializeAppCheck(app, {
        provider: new ReCaptchaV3Provider(v3Key),
        isTokenAutoRefreshEnabled: true,
      });
    } catch {
      return null;
    }
  }

  return null;
}

function initRemoteConfigSafe(app: FirebaseApp): RemoteConfig | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    const rc = getRemoteConfig(app);
    rc.settings.minimumFetchIntervalMillis = import.meta.env.DEV ? 60_000 : 300_000;
    rc.defaultConfig = {
      cloud_model_name: DEFAULT_REMOTE_CONFIG_STATE.cloudModelName,
      tts_model_name: DEFAULT_REMOTE_CONFIG_STATE.ttsModelName,
      acetaminophen_ceiling_mg: DEFAULT_REMOTE_CONFIG_STATE.acetaminophenCeilingMg,
      ibuprofen_ceiling_mg: DEFAULT_REMOTE_CONFIG_STATE.ibuprofenCeilingMg,
      strict_pii_redaction: DEFAULT_REMOTE_CONFIG_STATE.strictPiiRedaction,
      allow_cloud_fallback: DEFAULT_REMOTE_CONFIG_STATE.allowCloudFallback,
      min_extraction_confidence: DEFAULT_REMOTE_CONFIG_STATE.minExtractionConfidence,
      supported_jurisdictions: DEFAULT_REMOTE_CONFIG_STATE.supportedJurisdictions ?? 'US,IN,UK,EU,CN,BD,SG',
      min_readable_ocr_chars: DEFAULT_REMOTE_CONFIG_STATE.minReadableOcrChars ?? 15,
      enable_fda_streaming: DEFAULT_REMOTE_CONFIG_STATE.enableFdaStreaming ?? true,
      minimum_supported_app_version: DEFAULT_REMOTE_CONFIG_STATE.minimumSupportedAppVersion ?? '1.0.0',
    };
    return rc;
  } catch {
    return null;
  }
}

/**
 * Lazily initializes and caches the Firebase Web SDK service graph.
 * Returns null service handles cleanly when `.env.local` is not provisioned.
 */
export function getFirebaseServices(): FirebaseServiceContainer {
  if (cachedServices) {
    return cachedServices;
  }

  if (!isFirebaseConfigured) {
    cachedServices = {
      configured: false,
      app: null,
      auth: null,
      db: null,
      appCheck: null,
      remoteConfig: null,
    };
    return cachedServices;
  }

  const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  const appCheck = initAppCheckSafe(app);
  const db = initFirestoreWithOfflineCache(app);
  const auth = getAuth(app);
  const remoteConfig = initRemoteConfigSafe(app);

  cachedServices = {
    configured: true,
    app,
    auth,
    db,
    appCheck,
    remoteConfig,
  };

  return cachedServices;
}

/**
 * Authenticates the Caregiver Portal anonymously to enforce per-user
 * `users/{uid}/ledgers/{ledgerId}` Firestore Security Rules.
 */
export async function ensureAnonymousAuth(airplaneMode = false): Promise<User | null> {
  const { auth, configured } = getFirebaseServices();
  if (!configured || !auth) {
    return null;
  }
  if (auth.currentUser) {
    return auth.currentUser;
  }
  if (airplaneMode || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return null;
  }

  try {
    const credential = await signInAnonymously(auth);
    return credential.user;
  } catch {
    return null;
  }
}

/**
 * Fetches dynamic clinical limits & routing flags from Firebase Remote Config,
 * falling back seamlessly to offline-safe defaults when in Airplane Mode or demo mode.
 */
export async function loadRemoteConfigState(airplaneMode = false): Promise<RemoteConfigState> {
  const nowIso = new Date().toISOString();
  const { remoteConfig, configured } = getFirebaseServices();

  if (!configured || !remoteConfig) {
    return {
      ...DEFAULT_REMOTE_CONFIG_STATE,
      source: 'default',
      fetchedAt: nowIso,
    };
  }

  let activatedRemote = false;
  if (!airplaneMode && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
    try {
      activatedRemote = await fetchAndActivate(remoteConfig);
    } catch {
      activatedRemote = false;
    }
  }

  const readNumber = (key: string, fallback: number): number => {
    const parsed = getValue(remoteConfig, key).asNumber();
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
  };

  const readString = (key: string, fallback: string): string => {
    const val = getValue(remoteConfig, key).asString().trim();
    return val.length > 0 ? val : fallback;
  };

  const readBool = (key: string, fallback: boolean): boolean => {
    const raw = getValue(remoteConfig, key);
    return raw.getSource() === 'static' ? fallback : raw.asBoolean();
  };

  return {
    cloudModelName: readString('cloud_model_name', DEFAULT_REMOTE_CONFIG_STATE.cloudModelName),
    ttsModelName: readString('tts_model_name', DEFAULT_REMOTE_CONFIG_STATE.ttsModelName),
    acetaminophenCeilingMg: readNumber(
      'acetaminophen_ceiling_mg',
      DEFAULT_REMOTE_CONFIG_STATE.acetaminophenCeilingMg,
    ),
    ibuprofenCeilingMg: readNumber(
      'ibuprofen_ceiling_mg',
      DEFAULT_REMOTE_CONFIG_STATE.ibuprofenCeilingMg,
    ),
    strictPiiRedaction: readBool(
      'strict_pii_redaction',
      DEFAULT_REMOTE_CONFIG_STATE.strictPiiRedaction,
    ),
    allowCloudFallback: readBool(
      'allow_cloud_fallback',
      DEFAULT_REMOTE_CONFIG_STATE.allowCloudFallback,
    ),
    minExtractionConfidence: readNumber(
      'min_extraction_confidence',
      DEFAULT_REMOTE_CONFIG_STATE.minExtractionConfidence,
    ),
    supportedJurisdictions: readString(
      'supported_jurisdictions',
      DEFAULT_REMOTE_CONFIG_STATE.supportedJurisdictions ?? 'US,IN,UK,EU,CN,BD,SG',
    ),
    minReadableOcrChars: readNumber(
      'min_readable_ocr_chars',
      DEFAULT_REMOTE_CONFIG_STATE.minReadableOcrChars ?? 15,
    ),
    enableFdaStreaming: readBool(
      'enable_fda_streaming',
      DEFAULT_REMOTE_CONFIG_STATE.enableFdaStreaming ?? true,
    ),
    minimumSupportedAppVersion: readString(
      'minimum_supported_app_version',
      DEFAULT_REMOTE_CONFIG_STATE.minimumSupportedAppVersion ?? '1.0.0',
    ),
    source: activatedRemote ? 'remote' : 'cached',
    fetchedAt: nowIso,
  };
}
