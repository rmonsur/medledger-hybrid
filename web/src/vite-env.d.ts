/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_FIREBASE_API_KEY?: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
  readonly VITE_FIREBASE_PROJECT_ID?: string;
  readonly VITE_FIREBASE_STORAGE_BUCKET?: string;
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  readonly VITE_FIREBASE_APP_ID?: string;
  readonly VITE_FIREBASE_RECAPTCHA_ENTERPRISE_SITE_KEY?: string;
  readonly VITE_FIREBASE_APPCHECK_DEBUG_TOKEN?: string;
  readonly VITE_MEDLEDGER_DEFAULT_LEDGER_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/**
 * Chrome Built-in AI Prompt API (Gemini Nano / Chrome Desktop 139+)
 * Typed defensively to support both `availability()` (2025/2026 spec)
 * and legacy `capabilities()` checks without unsafe `any` casts.
 */
interface ChromeLanguageModelSession {
  prompt(input: string): Promise<string>;
  destroy?: () => void;
}

interface ChromeLanguageModelGlobal {
  availability?: (options?: Record<string, unknown>) => Promise<
    'available' | 'readily' | 'downloadable' | 'downloading' | 'after-download' | 'unavailable' | 'no'
  >;
  capabilities?: () => Promise<{
    available: 'readily' | 'after-download' | 'no';
  }>;
  create?: (options?: Record<string, unknown>) => Promise<ChromeLanguageModelSession>;
}

interface Window {
  LanguageModel?: ChromeLanguageModelGlobal;
  FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string;
}
