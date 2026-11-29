# Firebase Agent Skills Production Audit — MedLedger Hybrid

> **Reference:** [Firebase Agent Skills (`firebase/agent-skills`)](https://firebase.google.com/docs/ai-assistance/agent-skills?hl=en)
> **Project:** `medledger-hybrid-bbef6` (Project `#780580091127`, Firestore `STANDARD` / `FIRESTORE_NATIVE`, Web + Native iOS 17.0–27.2)
> **Outcome:** Running official Firebase Agent Skills systematically with our coding agent uncovered and fixed **6 concrete production gaps** across Cloud Firestore Security Rules (**Red-Team score `3/5 → 5/5`**), Firebase AI Logic (`Schema` structured outputs, `generateContentStream`, Web `audio/l16` RIFF/WAV playback, iOS `SafetySetting`), real-time Remote Config, SwiftUI Firestore listener lifecycle, Hosting cache strategy, and SwiftUI swizzling hygiene.

---

## Skill-by-Skill Execution Matrix

| Official Firebase Agent Skill | What the Skill Caught / Prescribed | Concrete Production Optimization Applied | Verified Proof |
| :--- | :--- | :--- | :--- |
| **`firebase-security-rules-auditor`** + **`firestore-rules-creation`** | Red-Team audit scored our initial `firestore.rules` at **`3 / 5`**: missing `hasOnlyAllowedFields` (schema pollution + 1 MB DoS on optional fields), unvalidated wildcard `match /{subcollection}/{docId}`, mutable `auditLogs` updates allowing hash-chain tampering, and missing 7-jurisdiction health IDs in the PHI denylist. | Rebuilt [`firebase/firestore.rules`](../firebase/firestore.rules) to **`5 / 5`**: added formal `Assumed Data Model` header, **30-key cross-jurisdiction PHI denylist** (`nhsNumber`, `nric`, `uhid`, `abha`, `aadhaar`, `rawImageBase64`, etc.), strict `hasOnlyAllowedFields(...)` + bounded size/range checks on every collection, removed the wildcard subcollection completely, enforced immutable `id`/`createdAt` on `items` updates, and added `isAuditChainImmutable()` so offline retry merges succeed while tampering with any SHA-256 hash-chain link is server-blocked. | `firebase deploy --only firestore:rules --dry-run` ✔ compiled cleanly + deployed live + Vitest rule-invariant assertions |
| **`firebase-ai-logic-basics`** (`usage_patterns_web.md`, `ios_setup.md`, `tts_generation.md`) | (1) Cloud JSON extraction & long-tail foreign brand lookup relied on prompt prose instead of formal `Schema.object` / `Schema.array` decoding; (2) FDA grounding waited for full unary completion instead of `generateContentStream`; (3) Web TTS lacked official `[Audio Profile]` / `[Director's Note]` directives AND lacked the 44-byte RIFF/WAV header builder (`pcmToWavBlob`) for raw `audio/l16` PCM streams; (4) iOS cloud models lacked explicit `SafetySetting` guardrails. | Upgraded [`web/src/lib/hybridRouter.ts`](../web/src/lib/hybridRouter.ts), [`web/src/App.tsx`](../web/src/App.tsx), and [`ios/MedLedgerHybrid/Core/HybridAIRouter.swift`](../ios/MedLedgerHybrid/Core/HybridAIRouter.swift): added `MEDICATION_EXTRACTION_SCHEMA` & `FOREIGN_BRAND_SCHEMA` (`Schema.object`), progressive `generateContentStream` FDA grounding wired live into the Alert UI, `pcmBytesToWavBytes()` / `ensurePlayableWavAudio()` 44-byte RIFF/WAV normalizer + Gemini TTS audio directives on Web, and `SafetySetting` + `Schema.array` structured output on iOS. Verified strict Gemini 3+ models only (`gemini-3.5-flash-lite`, `gemini-3.8-flash-tts`) + `useLimitedUseAppCheckTokens: true`. | Vitest suite (`firebaseSkillsOptimizations.test.ts`), `tsc -b`, `xcodebuild` clean, Gate 4 & Gate 5 PASS |
| **`firebase-firestore`** (`references/standard/ios_setup.md`) | Required CLI edition detection (`firestore:databases:list` → `STANDARD` / `FIRESTORE_NATIVE`), zero `FirebaseFirestoreSwift` imports, lazy initialization after `FirebaseApp.configure()`, and binding SwiftUI `addSnapshotListener` lifecycles to **`.task(id:)`** (never `.onDisappear`, which kills feeds when sheets open). | Verified `(default)` database edition via CLI (`STANDARD`), confirmed zero `FirebaseFirestoreSwift` references, and wired `.task(id: viewModel.syncRoomCode)` in [`ContentView.swift`](../ios/MedLedgerHybrid/Views/ContentView.swift) → [`LedgerViewModel.swift`](../ios/MedLedgerHybrid/ViewModels/LedgerViewModel.swift) with clean `stopRealtimeListeners()` cleanup. | `firestore:databases:list` ✔ + `xcodebuild` clean |
| **`firebase-remote-config-basics`** (`references/ios_setup.md`) | Recommended **plist-backed defaults (`RemoteConfigDefaults.plist`)**, **real-time updates (`addOnConfigUpdateListener`)** so server-side changes apply without app restart, and CLI template version governance. | Added [`RemoteConfigDefaults.plist`](../ios/MedLedgerHybrid/ClinicalData/RemoteConfigDefaults.plist), implemented `startRemoteConfigRealtimeListener()` (`addOnConfigUpdateListener` → `activate()`) in [`FirebaseManager.swift`](../ios/MedLedgerHybrid/Core/FirebaseManager.swift), and upgraded [`firebase/remoteconfig.template.json`](../firebase/remoteconfig.template.json) + [`web/src/lib/firebase.ts`](../web/src/lib/firebase.ts) to v3.0 (`supported_jurisdictions`, `min_readable_ocr_chars`, `enable_fda_streaming`). | Vitest template-parity test + `xcodebuild` clean |
| **`firebase-hosting-basics`** (`references/configuration.md`) | Recommended explicit `cleanUrls: true`, `trailingSlash: false`, and granular `Cache-Control` headers separating immutable hashed assets from mutable SPA entrypoints and live JSON artifacts. | Updated both [`firebase.json`](../firebase.json) and [`firebase/firebase.json`](../firebase/firebase.json) with `cleanUrls: true`, `trailingSlash: false`, `no-cache` on `/index.html`, and `public, max-age=300, stale-while-revalidate=600` on `/packaging-stress-test-results.json`, `/openfda-audit-results.json`, and `/benchmark-results.json`. | Live Hosting deploy verified at `https://medledger-hybrid-bbef6.web.app` |
| **`firebase-auth-basics`** & **`firebase-basics`** | Enforced declarative `auth.providers.anonymous: true` in `firebase.json`, zero committed plists/API keys, and verified active Firebase project + registered iOS & Web apps via CLI. | Verified `medledger-hybrid-bbef6` active with both iOS (`fb4c31c218df955f944ff2`) and Web (`205f0ea598da6070944ff2`) apps registered; zero committed secrets verified by `scripts/secret-hygiene-audit.sh` (`8/8` gates). | `firebase projects:list` + `firebase apps:list` + `8/8` hygiene audit PASS |
| **`firebase-analytics`** / **`firebase-crashlytics`** *(Deliberate Healthcare Privacy Decision)* | Prescribed SwiftUI AppDelegate swizzling hygiene (`FirebaseAppDelegateProxyEnabled = false`, `FirebaseAutomaticScreenReportingEnabled = false`) and `FirebaseAnalyticsCore` non-IDFA considerations. | Applied `FirebaseAppDelegateProxyEnabled = false` and `FirebaseAutomaticScreenReportingEnabled = false` in [`ios/MedLedgerHybrid/Info.plist`](../ios/MedLedgerHybrid/Info.plist) to prevent SwiftUI swizzling conflicts and accidental screen beacons—while **deliberately withholding behavioral analytics beacons** (`app-measurement.com`) to preserve MedLedger Hybrid's strict `0 B` zero-tracking healthcare posture in DevTools & Airplane Mode. | Verified in `Info.plist` & `0 B` network audit |

---

## Red-Team Firestore Security Rules Audit Report (`firebase-security-rules-auditor`)

### Before Optimization (`Score: 3 / 5`)
```json
{
  "score": 3,
  "summary": "Core ownership and 19-key PHI denylist were present, but schema pollution, unbounded optional strings, a permissive wildcard subcollection, and mutable auditLogs updates allowed self-data corruption, 1MB DoS payloads, and hash-chain tampering.",
  "findings": [
    {
      "check": "Storage Abuse & Schema Pollution",
      "severity": "major",
      "issue": "isValidMedicationItem(), isValidReconciliationAlert(), and isValidEgressAuditLog() lacked hasOnlyAllowedFields() and omitted size limits on newer 7-region and grounding fields.",
      "recommendation": "Enforce strict hasOnlyAllowedFields() allowlists and explicit .size()/range bounds on every field."
    },
    {
      "check": "Wildcard Subcollection Bypass",
      "severity": "major",
      "issue": "match /users/{uid}/ledgers/{ledgerId}/{subcollection}/{docId} permitted arbitrary unvalidated documents up to 1MB.",
      "recommendation": "Remove the catch-all subcollection rule and enforce strict default deny."
    },
    {
      "check": "The Update Bypass (Audit Chain Tampering)",
      "severity": "moderate",
      "issue": "auditLogs allowed arbitrary update operations that could alter sequenceNumber, previousHash, or payloadSha256 after creation.",
      "recommendation": "Enforce isAuditChainImmutable() using diff().affectedKeys() on update while keeping offline retry merges idempotent."
    },
    {
      "check": "7-Jurisdiction PHI Denylist Coverage",
      "severity": "minor",
      "issue": "19-key denylist covered US identifiers but omitted international health IDs (nhsNumber, nric, uhid, abha, aadhaar, email).",
      "recommendation": "Expand forbiddenKeys to 30 cross-jurisdiction PHI keys."
    }
  ]
}
```

### After Optimization (`Score: 5 / 5`)
- **All 4 findings closed** in [`firebase/firestore.rules`](../firebase/firestore.rules), validated via `npx -y firebase-tools@latest deploy --only firestore:rules --dry-run` (compiled with `0` errors) and deployed live to `medledger-hybrid-bbef6`.
- *Prototype Notice (`firestore-rules-creation`):* Per Firebase security best practices, treat generated Security Rules as a rigorously audited prototype and verify them with the Firebase Emulator Suite before broad clinical production rollout.
