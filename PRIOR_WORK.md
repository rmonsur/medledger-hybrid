# Prior Work, Clean-Room Provenance & Open-Source Attribution

> **Hackathon Clean-Room Declaration (`#BuildHybridAI 2026`):**
> **100% of MedLedger Hybrid's application source code, UI components, architectural security layers, deterministic clinical verification engine, evaluation corpus, and synthetic media fixtures were authored from scratch exclusively during `#BuildHybridAI 2026`.** No pre-existing codebase, commercial starter template, private clinical dataset, or prior hackathon repository was reused or forked.

---

## 1. Original Work Built From Scratch During `#BuildHybridAI 2026`

Every component listed below was designed, implemented, and verified clean-room for this submission under the [Apache License 2.0](LICENSE):

| Subsystem | Original Artifacts Authored for `#BuildHybridAI 2026` |
| :--- | :--- |
| **Layer 1 — Local Optical & Text PII Firewall** | [`web/src/lib/piiFirewall.ts`](web/src/lib/piiFirewall.ts) (HTML5 offscreen Canvas pixel stamping + ordered 19-rule PHI regex scrubber + `assertZeroPii` egress commit gate) and [`ios/MedLedgerHybrid/Core/PIIFirewall.swift`](ios/MedLedgerHybrid/Core/PIIFirewall.swift) (multi-frame Apple Vision OCR glare aggregation + opaque CoreGraphics redaction boxes). |
| **Layer 2 — Dual-Platform Firebase AI Logic Hybrid Routers** | [`web/src/lib/hybridRouter.ts`](web/src/lib/hybridRouter.ts) (including our 3-layer `@firebase/ai` `ONLY_ON_DEVICE` fail-open mitigation and strict `ONLY_IN_CLOUD` isolation for Google Search Grounding & Gemini TTS) and [`ios/MedLedgerHybrid/Core/HybridAIRouter.swift`](ios/MedLedgerHybrid/Core/HybridAIRouter.swift) (`FirebaseAI.SystemLanguageModel.default` strict on-device sessions, `HybridModel(primary:secondary:)` A15 hardware fallback, cloud FDA grounding, and 44-byte RIFF/WAV PCM Gemini TTS decoder). |
| **Layer 3 — Deterministic Non-LLM RxNorm Engine** | [`web/src/lib/rxnormVerifier.ts`](web/src/lib/rxnormVerifier.ts), [`ios/MedLedgerHybrid/Core/RxNormVerifier.swift`](ios/MedLedgerHybrid/Core/RxNormVerifier.swift), and [`shared/rxnorm-synonym-table.json`](shared/rxnorm-synonym-table.json) — exact 24-hour active-ingredient cumulative arithmetic, clinical sig notation parser, therapeutic-class duplication detector, interaction-pair checker, and `< 0.75` Human Review Gate. |
| **Layer 4 & 5 — Non-Chat Clinical Workspace UI & Audit Trail** | Full 1-page use-case onboarding + dual-platform workspace (Optical PII Scanner, Split-Pane Reconciliation Ledger, `US · BD · SG` Travel Mode, Live SHA-256 Egress Audit Drawer + Break-It-Yourself Red-Team Sandbox, 50-Bottle Clinical + 100-Label openFDA Benchmark Modal) across React 19 / Tailwind CSS 4 (`web/src/components/*`) and native SwiftUI iOS 27.2 (`ios/MedLedgerHybrid/Views/*`), incorporating adapted UI primitives from `AffectUI` (MIT) and `SwiftPieces` (MIT + Commons Clause) documented in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md). |
| **Firebase Infrastructure & Zero-PII Security Rules** | [`firebase/firestore.rules`](firebase/firestore.rules) (19-key PHI denylist + server-enforced `piiBytesSent == 0` invariant), [`firebase/remoteconfig.template.json`](firebase/remoteconfig.template.json), [`firebase/firebase.json`](firebase/firebase.json), and offline-persistent sync stores ([`web/src/lib/ledgerStore.ts`](web/src/lib/ledgerStore.ts), [`ios/MedLedgerHybrid/Core/FirebaseManager.swift`](ios/MedLedgerHybrid/Core/FirebaseManager.swift)). |
| **Synthetic Clinical Corpus, Live openFDA Audit & CLI Tooling** | [`shared/benchmark-50-bottles.json`](shared/benchmark-50-bottles.json) (50 synthetic cases with fictional personas & `555-01xx` phone numbers, including honest optical failure modes `CASE-49` and `CASE-50`), [`shared/openfda-audit-results.json`](shared/openfda-audit-results.json) (100 real FDA SPL labels fetched live from `https://api.fda.gov/drug/label.json`), [`shared/fixtures-manifest.json`](shared/fixtures-manifest.json), synthetic US/BD/SG bottle & discharge label images (`web/public/fixtures/*`), [`scripts/run-benchmark.mjs`](scripts/run-benchmark.mjs), [`scripts/run-openfda-audit.mjs`](scripts/run-openfda-audit.mjs), [`scripts/medledger-check.mjs`](scripts/medledger-check.mjs), [`scripts/secret-hygiene-audit.sh`](scripts/secret-hygiene-audit.sh), and [`scripts/generate_og_card.swift`](scripts/generate_og_card.swift). |

### Zero Real Patient Data Attestation
All patient names (`Eleanor Vance`, `Arthur Pendelton`, `Beatrice Sterling`, etc.), residential addresses (`742 Evergreen Terrace`, etc.), dates of birth, prescription numbers (`RX-*` / `OTC-*`), medical record numbers (`MRN-*`), and telephone numbers (exclusively NANPA fictional `555-01xx` exchange) are **100% synthetic**. Verified automatically via Gate 7 of [`scripts/secret-hygiene-audit.sh`](scripts/secret-hygiene-audit.sh).

---

## 2. Third-Party Open-Source SDKs, Libraries & Fonts

MedLedger Hybrid builds on standard, publicly distributed open-source packages and Apple platform SDKs:

| Package / Dependency | Version / Range | Role in MedLedger Hybrid | SPDX License |
| :--- | :--- | :--- | :--- |
| **`firebase`** (Firebase JS SDK) | `v12.19.0` (manifest `^12.5.0`) | `firebase/ai` (`getAI`, `getGenerativeModel`, `InferenceMode`, `GoogleAIBackend`), `firebase/app`, `firebase/app-check`, `firebase/auth`, `firebase/firestore`, `firebase/remote-config` | `Apache-2.0` |
| **`firebase-ios-sdk`** (Swift Package) | `v12.19.3` (SPM `>=12.13.0`) | `FirebaseAILogic` (`FirebaseAI`, `HybridModel`, `SystemLanguageModel`), `FirebaseAppCheck`, `FirebaseAuth`, `FirebaseCore`, `FirebaseFirestore`, `FirebaseRemoteConfig` | `Apache-2.0` |
| **`react` & `react-dom`** | `v19.x` (`^19.0.0`) | Chrome Web Caregiver Portal declarative UI runtime | `MIT` |
| **`vite` & `@vitejs/plugin-react`** | `v6.x` / `v4.x` | Web TypeScript/ESM dev server & production bundler | `MIT` |
| **`tailwindcss` & `@tailwindcss/vite`** | `v4.x` (`^4.0.0`) | Clinical Precision Design System utility styling | `MIT` |
| **`lucide-react`** | `^0.475.0` | Clinical iconography for Web Caregiver Portal | `ISC` |
| **`tesseract.js`** | `^7.0.0` | Client-side on-device WebAssembly OCR for custom user-uploaded pill bottle images (`0 B` image upload) | `Apache-2.0` |
| **`vitest` & `jsdom`** | `^3.0.0` / `^26.0.0` | Automated unit & integration test runner for PII Firewall, RxNorm Verifier, and 3-Layer Fail-Open Guard | `MIT` |
| **`typescript`** | `^5.7.0` | Strict static type checking for Web application & shared domain models | `Apache-2.0` |
| **Apple Platform Frameworks** | iOS 27.2 / macOS 27.2 SDK | `SwiftUI`, `Vision`, `CoreGraphics`, `AVFoundation`, `CryptoKit`, `FoundationModels` (`SystemLanguageModel`) | Apple SDK License |
| **Google Fonts (`Schibsted Grotesk`, `Instrument Sans`, `DM Mono`)** | Webfont CDN | Calm healthcare display, body, and tabular-numeral monospace telemetry typography | `OFL-1.1` |
| **`AffectUI`** (`github.com/flohoeller/affectui`) | Vendored (`web/src/components/affectui/*`) | 9 self-contained React UI primitives (`Button`, `Badge`, `Card`, `Switch`, `SegmentedControl`, `NumberTicker`, `ThinkingLoader`, `ToolCallCard`, `ProgressTracker`) restyled into MedLedger's Dose palette — full notice in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) | `MIT` |
| **`SwiftPieces`** (`github.com/Saivion/SwiftPieces`) | Vendored (`ios/MedLedgerHybrid/Views/SwiftPieces/*`) | 10 self-contained SwiftUI UI primitives (`MotionCard`, `GlassSegments`, `ElasticButton`, `Odometer`, `StatusMorph`, `LiquidSwitch`, `LiveStat`, `SwipeActionRow`, `StatusTimeline`, `GlassSurface`) used strictly inside the MedLedger iOS app — full notice in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) | `MIT + Commons Clause v1.0` |

---

## 3. Public Clinical Data Standards & Research References

MedLedger Hybrid's offline verification rules and impact baseline reference only open public-sector clinical standards and peer-reviewed health-economics publications (no proprietary drug databases such as First Databank, Lexicomp, or Micromedex are redistributed):

| Clinical Reference / Standard | Authority / Publisher | How Referenced in MedLedger Hybrid | License / Terms |
| :--- | :--- | :--- | :--- |
| **NLM RxNorm** (RxCUIs & Public Release Generic/Brand Active-Ingredient Concepts) | U.S. National Library of Medicine (NIH) | Canonical RxCUI identifiers (`161` acetaminophen, `857005` Norco 5/325, etc.) and brand-to-generic active-ingredient mappings in [`shared/rxnorm-synonym-table.json`](shared/rxnorm-synonym-table.json). | Public Reference Standard (NLM Open RxNorm Non-Proprietary Content) |
| **FDA Drug Safety Communications & Prescribing Information** | U.S. Food and Drug Administration (HHS) | Adult 24-hour reference ceilings (e.g., 4,000 mg/day acetaminophen, 3,200 mg/day Rx ibuprofen), Boxed Warnings (opioid + benzodiazepine), anticoagulant/NSAID bleeding pairs, and metformin contrast hold references. | Public Domain (`U.S. Government Work`, 17 U.S.C. § 105) |
| **NLM DailyMed** (`dailymed.nlm.nih.gov`) | U.S. National Library of Medicine (NIH) | Structured Product Labeling (SPL) citation URLs surfaced on offline cache & live Cloud FDA Grounding alert cards. | Public Domain (`U.S. Government Work`, 17 U.S.C. § 105) |
| **HL7 FHIR R4** (`MedicationStatement` / `MedicationRequest`) | Health Level Seven International (HL7) | Conceptual domain-model alignment for structured medication records, dosing instructions (`sigRaw`), and provenance tracking. | `CC0-1.0` (FHIR Specification Public Domain) |
| **Post-Discharge Reconciliation Economics & Safety Literature** | *Journal of the American Pharmacists Association (JAPhA)*, CMS HRRP, & AHRQ Patient Safety Network | Cited quantitative context for `$206.00` manual pharmacist reconciliation net benefit, `~$39.00` pharmacist labor baseline, `50%+` post-discharge discrepancy prevalence, `$30B/yr` U.S. ADE burden, and `$528M/yr` CMS HRRP readmission penalties. | Academic Citation Only (No copyrighted text/tables reproduced) |

---

## 4. License Compatibility Summary

All third-party packages used at runtime (`Apache-2.0`, `MIT`, `ISC`, `OFL-1.1`), vendored UI primitives documented in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md), and public-domain U.S. government pharmacology standards (`CC0-1.0` / 17 U.S.C. § 105, including live openFDA SPL labels from `api.fda.gov`) are cleanly attributed alongside MedLedger Hybrid's root **[Apache License 2.0](LICENSE)**.
