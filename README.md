# MedLedger

**MedLedger is an iPhone (`iOS 17.0` to `27.2`) and web medication safety app that catches hidden double doses and maps international drug equivalents across 7 jurisdictions offline. No patient name, date of birth, or unredacted bottle photo leaves the device.**

[![Live Web App](https://img.shields.io/badge/Live_Web_App-medledger--hybrid--bbef6.web.app-0E7A5F.svg)](https://medledger-hybrid-bbef6.web.app)
[![0 B Personal Data Sent](https://img.shields.io/badge/Personal_Data_Sent-0_Bytes_Verified-059669.svg)](BENCHMARK.md)
[![68 Real Packaging Photos OCR](https://img.shields.io/badge/Real_Photo_OCR_Pipeline-68_Photos_%7C_91.1%25_Exact_%7C_100%25_Refusal-0E7A5F.svg)](tests/ocr-pipeline/README.md)
[![100 Real openFDA Labels](https://img.shields.io/badge/Live_openFDA_Audit-100_Real_Labels_%7C_0_False_Matches-0E7A5F.svg)](BENCHMARK.md#6-live-openfda-100-label-real-world-audit--public-miss-log)
[![7 Jurisdictions Offline](https://img.shields.io/badge/Offline_Coverage-7_Jurisdictions-15221E.svg)](#try-it-live-in-60-seconds)
[![Web + Native iOS](https://img.shields.io/badge/Platforms-Chrome_Web_%2B_Native_iOS_17--27-1D4ED8.svg)](#quick-local-setup-and-offline-cli)
[![Firebase Spark $0/mo](https://img.shields.io/badge/Firebase_Spark-%240%2Fmo_Free_Tier-B45309.svg)](#hybrid-ai-how-different-models-play-a-role-together)
[![Clean-Room Build](https://img.shields.io/badge/Clean--Room_Build-%23BuildHybridAI_2026-334155.svg)](PRIOR_WORK.md)

![MedLedger. Different Labels. Same Molecule. Catch hidden double doses across hospital discharges, 7 jurisdictions, and blackout zones offline with 0 B personal data leaving your device.](docs/assets/medledger-hero-banner.png)

> **Explore live with no login:** [**Live App**](https://medledger-hybrid-bbef6.web.app) · [**How It Works**](https://medledger-hybrid-bbef6.web.app/how-it-works) · [**7 Jurisdictions & Drug Database**](https://medledger-hybrid-bbef6.web.app/jurisdictions) · [**For Clinicians**](https://medledger-hybrid-bbef6.web.app/for-pros) · [**Privacy Proof**](https://medledger-hybrid-bbef6.web.app/privacy) · [**FAQ**](https://medledger-hybrid-bbef6.web.app/faq)

---

## Live hardware demo (physical iPhone SE in Airplane Mode)

Both clips below were recorded on a physical iPhone SE with Airplane Mode enabled, testing a real handwritten 6-drug cardiologist prescription and a reflective red metallic antibiotic blister strip (`Fimoxyl 500`, Amoxycillin BP 500 mg).

| **1. Handwritten 6-drug prescription decoded offline (`17 s`)** | **2. Red metallic `Fimoxyl 500` strip to 7 jurisdictions (`17 s`)** |
| :---: | :---: |
| ![Physical iPhone SE in Airplane Mode scanning a handwritten 6-drug cardiologist prescription and triggering a critical alert with local voice guidance](docs/assets/demo-handwritten-rx.gif) | ![Physical iPhone SE scanning a red metallic Fimoxyl 500 antibiotic strip and resolving Amoxicillin equivalents across 7 jurisdictions offline](docs/assets/demo-antibiotic-equivalents.gif) |
| *Toggles Airplane Mode on, photographs a real handwritten clinic prescription (`Ibuprofen`, `Naproxen`, `Metformin`, `Jardian`, `Amlodipine`, `Bisoprolol`), decodes all 6 entries locally via Apple Vision OCR plus fuzzy recovery, triggers the critical overlap banner, and plays spoken guidance.* | *Photographs a reflective red foil `Fimoxyl 500` (`Amoxycillin BP 500 mg`) strip in Travel mode and maps Amoxicillin equivalents across all 7 jurisdictions offline in under 1 ms.* |

---

## Project map

This repository contains the Chrome web app, the native iOS SwiftUI app, the shared clinical formulary, the real-photo OCR test suite, and the Firebase security rules.

| Folder or file | Contents |
| :--- | :--- |
| [`web/`](web/) | React 19, TypeScript, and Tailwind v4 web app with Firebase AI Logic, flexible multi-photo capture (`1+` photos), a draggable Privacy Curtain, a 3D bottle unwrapper, and `54/54` passing Vitest tests. |
| [`ios/`](ios/) | Native SwiftUI app (`iOS 17.0` to `27.2`, tested from iPhone SE to iPhone 17) with Firebase AI Logic, Apple Foundation Models, Apple Vision bilingual OCR, CoreGraphics PII masking, AR live redaction, and Remote Config. |
| [`shared/`](shared/) | Shared offline clinical data in [`rxnorm-synonym-table.json`](shared/rxnorm-synonym-table.json) (`76` active ingredients, `170` brand and fixed-dose combination products across `7` jurisdictions, `46` drug interaction pairs, and `13` duplicate-class rules), plus the 50-bottle benchmark and 100-label openFDA audit results. |
| [`tests/ocr-pipeline/`](tests/ocr-pipeline/) | Reproducible offline OCR harness (`node tests/ocr-pipeline/run-ocr-stress-test.mjs`) containing **68 attributed real packaging photos**, the native Apple Vision runner, and per-file license records. |
| [`firebase/`](firebase/) | Firestore security rules (30-key PHI denylist and append-only hash-chain enforcement), composite indexes, and the Remote Config template ([`remoteconfig.template.json`](firebase/remoteconfig.template.json)). |
| [`scripts/`](scripts/) | Zero-key offline CLI ([`medledger-check.mjs`](scripts/medledger-check.mjs)), 50-bottle benchmark runner, live `api.fda.gov` 100-label audit script, and the 8-gate [`secret-hygiene-audit.sh`](scripts/secret-hygiene-audit.sh) check. |
| [`docs/`](docs/) | Production screenshots, live iPhone hardware clips, hero banner, editorial architecture diagrams ([`docs/diagrams/`](docs/diagrams/)), and [`FIREBASE_AGENT_SKILLS_AUDIT.md`](docs/FIREBASE_AGENT_SKILLS_AUDIT.md). |
| [`BENCHMARK.md`](BENCHMARK.md) | Empirical test methodology, ablation results, real-photo OCR misses, and live openFDA audit logs. |

---

## Why MedLedger exists and why Firebase and Apple Foundation Models matter

Patients run into the same medication hazard in four everyday settings: **hospital discharges**, **international travel**, **multi-drug handwritten clinic prescriptions**, and **disaster blackout shelters**. Two packages carry different brand names, yet hide the same active molecule. Sending a raw prescription photo to a cloud chatbot leaks patient identity fields, and any cloud-only tool stops working when cell networks fail.

- **Four real-world safety workflows with flexible capture.** MedLedger scans a single multi-drug prescription sheet or multiple bottles side by side (`1+` photos, no mandatory 2-photo lock) to catch hidden overlaps. Examples include Norco plus Tylenol (`5,300 / 4,000 mg` acetaminophen), handwritten double NSAIDs (`Ibuprofen 800 mg TDS` plus `Naproxen 500 mg BID`), foreign painkillers and antibiotics (`Fimoxyl 500` Amoxicillin BP mapped across 7 jurisdictions), cardiology and diabetes combinations (`Comet` plus `Janumet`, `Amdocal` plus `Bizoran`, dual RAAS blockade), and donated shelter packs with Wi-Fi disabled. One tap on **Hold** recalculates the 24-hour curve immediately.
- **Why Apple Foundation Models and on-device iOS frameworks are necessary.** Apple Vision (`VNRecognizeTextRequest`) reads Latin, European, and Chinese labels on-device, and CoreGraphics paints opaque masks over personal fields (including the top 11% header of handwritten prescriptions) in memory before any language model runs. On iOS 26 and newer, Apple Foundation Models (`SystemLanguageModel.default`) parses the redacted label text into structured JSON with zero network traffic and zero tools attached. Even in Airplane Mode, `AVSpeechSynthesizer` and `NWPathMonitor` keep voice alerts and blackout detection working without cell signal.
- **Why Firebase is essential to the hybrid stack.** Firebase AI Logic unifies on-device primary inference (`HybridModel` on iOS and `PREFER_ON_DEVICE` / `ONLY_ON_DEVICE` on Web) with selective cloud escalation to Gemini 3.5 Flash Lite and Gemini 3.8 Flash TTS for live FDA citations, long-tail foreign brands, header-masked handwriting reads, and 5-language spoken warnings. Firebase App Check protects those endpoints with hardware attestation, Firebase Remote Config updates daily limits and model names over the air, and Firestore caches zero-PII sync rooms locally during outages while its security rules reject any payload containing personal identifiers.

---

## Hybrid AI: How different Models play a role together

MedLedger places on-device models first and reserves cloud models for tasks that require live web grounding, handwritten image reading after local top-11% header masking, or natural multilingual voice.

![MedLedger hybrid inference and privacy boundary](docs/assets/medledger-hybrid-architecture.png)

*Interactive source: [`docs/diagrams/medledger-hybrid-architecture.html`](docs/diagrams/medledger-hybrid-architecture.html)*

![How on-device and cloud models hand off work](docs/assets/medledger-model-routing.png)

*Interactive source: [`docs/diagrams/medledger-model-routing.html`](docs/diagrams/medledger-model-routing.html)*

### Model roles and privacy boundaries

| Plane and priority | Model or engine | Role in MedLedger | Why it is needed | Personal data sent |
| :--- | :--- | :--- | :--- | :---: |
| **Local (Primary vision and firewall)** | **Apple Vision** and **CoreGraphics** (iOS) · **`tesseract.js` WASM** and **HTML5 Canvas** (Web) | Reads vials, metallic blister strips, handwritten sheets, and foreign cartons (`232 ms/photo` average), masks personal fields across 7 jurisdictions plus top-11% Rx headers in memory, and refuses blurry or loose-pill photos. | Removes names, dates of birth, phone numbers, and regional medical IDs before any model runs, and blocks low-legibility guesses. | **`0 B`** |
| **Local (Primary on-device AI)** | **Apple Foundation Models** (iOS 26+) · **Chrome Gemini Nano** (Web) | Parses redacted OCR text from prescriptions and bottles into structured medication JSON (brand, generic ingredients, schedule, daily doses, and confidence). | Runs offline in Airplane Mode, on flights, and in blackout zones with zero network traffic. | **`0 B`** |
| **Local (Deterministic safety gate)** | **RxNorm and WHO INN Engine** (Swift and TypeScript) | Maps 76 ingredients, 170 brands across 7 jurisdictions, 46 interaction pairs, and 13 duplicate-class rules, parses `1+0+1`, `OD`, `BD`, `TDS`, `BID`, `8 hourly`, `12 hourly`, `Morning`, and `Night` schedules, recovers noisy OCR tokens (`<= 2` edits, prefix-3 locked), attaches split-line strengths, isolates Drug Facts warnings, blocks pack-count traps (`27/27`), calculates 24-hour milligram totals, and flags prompt injections. | Language models never own final dose math or override safety thresholds. Deterministic code guarantees exact arithmetic in under 1 ms. | **`0 B`** |
| **Cloud (Secondary selective escalation)** | **Gemini 3.5 Flash Lite** | Streams live FDA and DailyMed safety summaries, resolves unknown foreign brands outside the offline table, reads handwritten prescriptions after local header masking, and backs up older devices without on-device AI weights. | Supplies post-cutoff FDA guidance, handwritten Rx reading, and long-tail global brand coverage that static on-device weights cannot store. | **`0 B` PHI** *(generic names or header-masked image only)* |
| **Cloud (Selective multilingual voice)** | **Gemini 3.8 Flash TTS** (with local `AVSpeech` and Web Speech fallback) | Reads plain-language safety alerts aloud in 5 caregiver languages (English, Spanish, Mandarin, Bengali, and Vietnamese). | Helps older adults and multilingual families understand dosage warnings without building a custom TTS backend. | **`0 B` PHI** *(generic script only)* |

### Verified Code Evidence Table (Exact Live Line Links)

| Capability | Verified source files and line links |
| :--- | :--- |
| **Web Firebase AI Logic router, 3-layer fail-open guard, and masked handwriting reader** | [`web/src/lib/hybridRouter.ts#L19-L27`](web/src/lib/hybridRouter.ts#L19-L27) (`firebase/ai` imports), [`#L736-L812`](web/src/lib/hybridRouter.ts#L736-L812) (`checkOnDeviceAvailability` and `getFirebaseAIInstance`), [`#L950-L1215`](web/src/lib/hybridRouter.ts#L950-L1215) (`extractMedicationHybrid` and fail-open guard), [`#L1223-L1360`](web/src/lib/hybridRouter.ts#L1223-L1360) (`extractRedactedPrescriptionImageHybrid`) |
| **Web cloud FDA grounding, 5-language TTS, and 7-jurisdiction brand lookup** | [`web/src/lib/hybridRouter.ts#L1428-L1530`](web/src/lib/hybridRouter.ts#L1428-L1530) (`escalateFdaGroundingCloud`), [`#L1667-L1850`](web/src/lib/hybridRouter.ts#L1667-L1850) (`generateCaregiverAudioTTS`), [`#L1867-L2050`](web/src/lib/hybridRouter.ts#L1867-L2050) (`resolveInternationalBrandHybrid`) |
| **iOS Firebase AI Logic (`SystemLanguageModel`, `HybridModel`, masked handwriting, grounding, TTS)** | [`ios/MedLedgerHybrid/Core/HybridAIRouter.swift#L178-L205`](ios/MedLedgerHybrid/Core/HybridAIRouter.swift#L178-L205), [`#L209-L440`](ios/MedLedgerHybrid/Core/HybridAIRouter.swift#L209-L440), [`#L668-L828`](ios/MedLedgerHybrid/Core/HybridAIRouter.swift#L668-L828) |
| **SHA-256 hash-chained audit ledger and Break-It-Yourself sandbox** | Web: [`web/src/lib/hybridRouter.ts#L587-L735`](web/src/lib/hybridRouter.ts#L587-L735), [`web/src/components/RedTeamProofPanel.tsx`](web/src/components/RedTeamProofPanel.tsx)<br>iOS: [`ios/MedLedgerHybrid/Core/HybridAIRouter.swift#L57-L174`](ios/MedLedgerHybrid/Core/HybridAIRouter.swift#L57-L174), [`ios/MedLedgerHybrid/Views/EgressAuditDrawer.swift`](ios/MedLedgerHybrid/Views/EgressAuditDrawer.swift) |
| **Layer 1 PII firewall, top-11% header mask, low-OCR refusal gate, and prompt-injection detector** | Web: [`web/src/lib/piiFirewall.ts#L248-L355`](web/src/lib/piiFirewall.ts#L248-L355), [`web/src/lib/localOcr.ts#L31-L150`](web/src/lib/localOcr.ts#L31-L150)<br>iOS: [`ios/MedLedgerHybrid/Core/PIIFirewall.swift`](ios/MedLedgerHybrid/Core/PIIFirewall.swift), [`ios/MedLedgerHybrid/Core/LiveCameraSession.swift`](ios/MedLedgerHybrid/Core/LiveCameraSession.swift) |
| **Layer 3 deterministic RxNorm, fuzzy OCR recovery, and 7-jurisdiction WHO INN verifier** | [`web/src/lib/rxnormVerifier.ts`](web/src/lib/rxnormVerifier.ts), [`ios/MedLedgerHybrid/Core/RxNormVerifier.swift`](ios/MedLedgerHybrid/Core/RxNormVerifier.swift), [`shared/rxnorm-synonym-table.json`](shared/rxnorm-synonym-table.json) |
| **Real 68-photo multi-jurisdiction packaging OCR pipeline** | [`tests/ocr-pipeline/`](tests/ocr-pipeline/), [`tests/ocr-pipeline/vision-ocr-runner.swift`](tests/ocr-pipeline/vision-ocr-runner.swift), [`tests/ocr-pipeline/run-ocr-stress-test.mjs`](tests/ocr-pipeline/run-ocr-stress-test.mjs), [`tests/ocr-pipeline/results.json`](tests/ocr-pipeline/results.json), [`tests/ocr-pipeline/LICENSES.md`](tests/ocr-pipeline/LICENSES.md) |
| **Live 100-label openFDA audit and 30-second offline CLI** | [`scripts/run-openfda-audit.mjs`](scripts/run-openfda-audit.mjs), [`shared/openfda-audit-results.json`](shared/openfda-audit-results.json), [`scripts/medledger-check.mjs`](scripts/medledger-check.mjs), [`BENCHMARK.md`](BENCHMARK.md) |
| **Flexible multi-photo capture, onboarding, and travel views** | Web: [`web/src/components/DualPrescriptionCompareStage.tsx`](web/src/components/DualPrescriptionCompareStage.tsx), [`web/src/components/OnboardingHub.tsx`](web/src/components/OnboardingHub.tsx), [`web/src/components/TravelEquivalenceBar.tsx`](web/src/components/TravelEquivalenceBar.tsx)<br>iOS: [`ios/MedLedgerHybrid/Views/ScannerView.swift`](ios/MedLedgerHybrid/Views/ScannerView.swift), [`ios/MedLedgerHybrid/Views/OnboardingView.swift`](ios/MedLedgerHybrid/Views/OnboardingView.swift), [`ios/MedLedgerHybrid/Views/TravelModeView.swift`](ios/MedLedgerHybrid/Views/TravelModeView.swift) |
| **App Check, offline Firestore, Remote Config, and security rules** | [`web/src/lib/firebase.ts#L63-L165`](web/src/lib/firebase.ts#L63-L165), [`web/src/lib/ledgerStore.ts`](web/src/lib/ledgerStore.ts), [`ios/MedLedgerHybrid/Core/FirebaseManager.swift`](ios/MedLedgerHybrid/Core/FirebaseManager.swift), [`firebase/firestore.rules`](firebase/firestore.rules), [`firebase/remoteconfig.template.json`](firebase/remoteconfig.template.json) |

---

## What Runs Locally vs. What Uses the Cloud

| Step in the caregiver flow | Where it runs | Plain-English role | Engine or SDK | Personal data sent |
| :--- | :--- | :--- | :--- | :---: |
| **Hide personal info on labels and photos** | **On-device** | Blacks out patient name, date of birth, address, phone, doctor, Rx number, regional medical IDs, and top-11% handwritten Rx headers before any model runs. Refuses blurry captures. | Apple Vision and CoreGraphics (iOS) · `tesseract.js` WASM and HTML5 Canvas (Web) | **`0 B`** |
| **Read bottle and prescription text into structured meds** | **On-device** | Extracts drug names, strengths, and schedules from redacted text, including in Airplane Mode. | Apple Foundation Models (iOS) · Chrome Gemini Nano (Web) | **`0 B`** |
| **Map 7 jurisdictions, sum daily mg, and flag conflicts** | **On-device (deterministic code)** | Runs non-AI WHO INN and RxNorm math across 76 ingredients, 170 brands, 46 interaction pairs, and 13 duplicate-class rules, recovers fuzzy OCR tokens, blocks pack-count traps, and ignores label prompt injections. | Local Swift and TypeScript verifier with `shared/rxnorm-synonym-table.json` | **`0 B`** |
| **Fetch FDA context, unknown regional brands, or read masked handwriting** | **Cloud (selective)** | Retrieves FDA and DailyMed summaries for anonymous generic pairs, looks up unlisted foreign brands, or reads handwritten prescriptions after local header masking. | Gemini 3.5 Flash Lite via Firebase AI Logic | **`0 B` PHI** *(generic JSON or header-masked image only)* |
| **Read alerts aloud in 5 family languages** | **Cloud (with offline fallback)** | Speaks plain-language caregiver warnings in English, Spanish, Mandarin, Bengali, or Vietnamese. Falls back offline to native device speech. | Gemini 3.8 Flash TTS via Firebase AI Logic (plus `AVSpeech` and Web Speech) | **`0 B` PHI** *(generic script only)* |

---

## Real-world 68-photo packaging OCR test pipeline (`tests/ocr-pipeline/`)

Instead of relying on synthetic mocks alone, [`tests/ocr-pipeline/`](tests/ocr-pipeline/) includes **68 real, attributed packaging photographs** (50 Wikimedia Commons international packs and 18 public-domain U.S. NIH DailyMed FDA labels) along with the native Apple Vision and Layer 3 RxNorm test harness. Anyone can reproduce the results offline in about 15 seconds:

```bash
git clone https://github.com/rmonsur/medledger-hybrid.git && cd medledger-hybrid
node tests/ocr-pipeline/run-ocr-stress-test.mjs
```

### Sample real packaging photos tested (6 of 68, [browse all 68 in `tests/ocr-pipeline/images/`](tests/ocr-pipeline/images/))

| **1. U.S. NIH DailyMed FDA Drug Facts carton** | **2. India metallic foil strip (`Neorelax MR`)** | **3. UK `Co-codamol 8/500 mg` pack** |
| :---: | :---: | :---: |
| [<img src="tests/ocr-pipeline/images/dailymed-acetaminophen-1e903034.jpg" width="240" alt="US NIH DailyMed Acetaminophen FDA Drug Facts Carton" />](tests/ocr-pipeline/images/dailymed-acetaminophen-1e903034.jpg) | [<img src="tests/ocr-pipeline/images/in-howrah-combo-strip.jpg" width="240" alt="India Aceclofenac Paracetamol Metallic Foil Blister Strip" />](tests/ocr-pipeline/images/in-howrah-combo-strip.jpg) | [<img src="tests/ocr-pipeline/images/uk-cocodamol-blister.jpg" width="240" alt="UK Co-codamol 8/500 mg Codeine and Paracetamol Pack" />](tests/ocr-pipeline/images/uk-cocodamol-blister.jpg) |
| **`PASS`**: Isolates `Active Ingredients` from `Warnings` (`warfarin`) and `Inactive` (`potassium citrate`) with zero false warnings. | **`PASS`**: Reads reflective silver foil (`Aceclofenac IP` and `Paracetamol IP`) under glare. | **`PASS`**: Flags both the `5,300 / 4,000 mg` paracetamol breach and the dual opioid conflict (`Codeine` plus `Hydrocodone`). |
| **4. EU `Doreta 75/650 mg` (`60 tabletek`)** | **5. China `999感冒灵颗粒` cold granules** | **6. Loose unlabeled caplets (safety holdout)** |
| [<img src="tests/ocr-pipeline/images/eu-doreta-combo.jpg" width="240" alt="EU Polish Doreta Tramadol and Paracetamol 60 tabletek Box" />](tests/ocr-pipeline/images/eu-doreta-combo.jpg) | [<img src="tests/ocr-pipeline/images/cn-999-ganmaoling-box.jpg" width="240" alt="China 999 Ganmaoling Herbal Cold Granules Box" />](tests/ocr-pipeline/images/cn-999-ganmaoling-box.jpg) | [<img src="tests/ocr-pipeline/images/holdout-loose-tylenol-pills.jpg" width="240" alt="Loose Unlabeled Tylenol Caplets Safety Holdout" />](tests/ocr-pipeline/images/holdout-loose-tylenol-pills.jpg) |
| **`PASS`**: Maps `Tramadol` and `Paracetamol` while blocking the `"60 tabletek"` pack-count trap (`27/27` traps blocked). | **`PASS`**: Bilingual Vision fallback reads Chinese Hanzi (`200 mg/sachet` hidden acetaminophen) at `232 ms` average latency. | **`REFUSED (SAFE)`**: Refuses `12/12` (`100%`) loose pills and bare blisters and requires pharmacist review. |

### Verified 68-photo OCR results ([`tests/ocr-pipeline/results.json`](tests/ocr-pipeline/results.json))

| Test gate | Verified result | What it proves |
| :--- | :--- | :--- |
| **Labeled packaging exact match (`56` bottles, boxes, blisters, sachets, and SPLs)** | **`51 / 56` (`91.1%`)** with `0` warning false positives | Recognizes real packaging across 7 jurisdictions at `232 ms/photo` average Apple Vision latency. |
| **Loose-pill, capsule, and bare-blister refusal (`12` holdouts)** | **`12 / 12` (`100.0%`)** | Refuses silent dose math on bare pills, loose capsules, and clear blister fronts (`needsHumanReview: true`). |
| **7-jurisdiction Layer 1 PII firewall (`68` photos)** | **`68 / 68` (`100.0%`)**, `0 B` leaked | Scrubs regional personal identifiers and medical IDs across all 7 jurisdictions. |
| **Pack-count vs. per-dose traps blocked** | **`27 / 27` (`100.0%`)** | Blocks counts like `"1000 Tablets"`, `"105 tabletter"`, `"84 Film Coated Tablets"`, and `"60 tabletek"` from entering dose math. |
| **Public misses safely gated (`5 / 56` labeled photos)** | **`5 / 5` (`100%`)** gated for human review | Glossy macro bokeh blister, inverted unfolded carton, antique serif bottle, Cyrillic box, and distant shelf photo all trigger manual confirmation. |

> **Full test library and attribution:** [**Pipeline Guide**](tests/ocr-pipeline/README.md) · [**All 68 Images**](tests/ocr-pipeline/images/) · [**Results JSON**](tests/ocr-pipeline/results.json) · [**Manifest**](tests/ocr-pipeline/corpus-manifest.json) · [**Licenses**](tests/ocr-pipeline/LICENSES.md) · [**Apple Vision Runner**](tests/ocr-pipeline/vision-ocr-runner.swift)

### How these tests hardened MedLedger and how Firebase supported each fix

| Failure mode exposed by real tests | Engineering fix in MedLedger | Role of Firebase |
| :--- | :--- | :--- |
| **1. Long-tail foreign packs and unmodeled combos (`5/56` photo misses, `65/100` openFDA combos gated)** | Refuses silent guessing on unrecognized brands or unmodeled cold/flu co-ingredients instead of showing a green safe banner. | **Firebase AI Logic and App Check:** Keeps primary parsing on-device (`0 B` PHI), then escalates only anonymized generic pairs or unknown brand strings to Gemini 3.5 Flash Lite and Gemini 3.8 Flash TTS behind App Attest and reCAPTCHA Enterprise. |
| **2. Glare, blur, and varying safety limits across patient groups** | Enforces strict confidence (`< 0.75`) and minimum character length refusal gates plus configurable Adult, Senior, and Post-Op ceilings. | **Firebase Remote Config:** Updates confidence thresholds, daily ceilings, and model versions over the air without waiting for an App Store release. |
| **3. Multi-country personal IDs and handwritten Rx headers** | Expands Layer 1 optical and text redaction across all 7 jurisdictions and masks the top 11% header of handwritten sheets before any fallback call. | **Firestore Security Rules and Offline Cache:** Enforces a 30-key server-side PHI denylist, field allowlists, and append-only SHA-256 chain rules while caching zero-PII sync rooms locally during blackouts. |
| **4. FDA 21 CFR 201.66 `Warnings` traps (`4` photos, `5/100` openFDA potassium hits) and noisy handwritten OCR** | Adds a deterministic Drug Facts section state machine (`0` false positives), a `27/27` pack-count guard, bounded Levenshtein fuzzy token recovery (`<= 2` edits), split-line strength attachment, and fast bilingual Vision fallback (`232 ms/photo`). | **Firebase Hosting:** Serves the zero-login web app and live audit views on the Firebase Spark `$0/mo` tier with strict CSP/HSTS headers. |

---

## Try it live in 60 seconds

### Option 1: Zero-login web app

Open [**https://medledger-hybrid-bbef6.web.app**](https://medledger-hybrid-bbef6.web.app) with no login and no API keys required.

1. Pick a workflow from the onboarding hub:
   - **Start discharge check:** Compares hospital **Norco 5/325** and home **Tylenol 500 mg**, masks personal details locally (`0 B` sent), and flags `5,300 / 4,000 mg`. Click **Hold Tylenol** (or press `Cmd+Z` / `Ctrl+Z` to undo) to see the 24-hour curve drop below the limit.
   - **Open travel check:** Compares foreign pharmacy packs and antibiotics (such as `Fimoxyl 500` Amoxycillin BP) across 7 jurisdictions offline in under 1 ms, catching hidden paracetamol stacking, dual opioids, and warfarin bleeding pairs. Press `/` anywhere to search equivalents offline.
   - **Launch blackout mode:** Enables `0 B` network mode for storm and grid-outage shelters, checking a chronic **Coumadin 5 mg** prescription against mixed-country donated relief packs while queuing anonymized writes locally.
   - **Upload or snap 1 or more real photos:** Capture a single multi-drug handwritten prescription sheet (supporting `1+0+1`, `OD`, `BD`, `TDS`, `BID`, `8 hourly`, `12 hourly`, `Morning`, and `Night` schedules) or add extra bottles anytime. Every extracted drug shows its double-dose check and 7-jurisdiction equivalents immediately.
2. Open **Privacy** in the top navigation bar (`/privacy`) and run the **Break it yourself** sandbox to test custom PII smuggling and hostile dose-override text.
3. Open **Tools > 50-bottle benchmark** to inspect all three datasets live: 50 synthetic bottles, 100 real openFDA labels, and 68 real packaging photos.
4. Click **Check FDA guidance** or **Listen** to test selective cloud escalation, or switch **Offline** on to verify full scanning and reconciliation with zero network traffic.

### Option 2: 30-second offline CLI and 68-photo OCR suite

Run the Layer 1 PII firewall and Layer 3 7-jurisdiction RxNorm engine locally with zero API keys and zero network access:

```bash
git clone https://github.com/rmonsur/medledger-hybrid.git && cd medledger-hybrid
node scripts/medledger-check.mjs --demo
node tests/ocr-pipeline/run-ocr-stress-test.mjs
```

You can also pass your own label text directly:

```bash
node scripts/medledger-check.mjs "Norco 5/325 q6h" "Napa Extend 665 mg 2 tabs q8h"
```

---

## App screenshots (native iOS and Web)

### Native SwiftUI iOS app (`iOS 17` to `27`, iPhone 17 Simulator)

<p align="center">
  <img src="docs/assets/ios-01-onboarding.png" width="195" alt="iOS 1-Page Use-Case Onboarding Hub" />
  <img src="docs/assets/ios-02-discharge-ledger.png" width="195" alt="iOS Discharge Ledger Catching 5,300/4,000 mg Acetaminophen Breach" />
  <img src="docs/assets/ios-03-travel-7regions.png" width="195" alt="iOS 7-Jurisdiction Offline Travel Mode" />
  <img src="docs/assets/ios-04-privacy-audit.png" width="195" alt="iOS SHA-256 Privacy Proof and 0 B Wire Audit" />
</p>

1. **Onboarding (`OnboardingView`):** Single-screen entry for Hospital discharge, Travel check (7 jurisdictions), Disaster and blackout (`0 B` network), Full cabinet, and Open Scanner with an `Offline Available` indicator.
2. **Reconciliation ledger (`ReconciliationLedgerView`):** Displays flexible multi-photo captures (`1+` photos), hidden ceiling breaches (`5,300 / 4,000 mg` or `CRITICAL Double NSAID Dosage: Ibuprofen + Naproxen`), per-drug 7-jurisdiction equivalents, the 24-hour exposure curve, 1-tap **Hold**, and Undo.
3. **Offline travel mode (`TravelModeView`):** Elevates the 7-jurisdiction equivalents grid above the verdict card, resolves WHO INN equivalents across 7 jurisdictions offline in under 1 ms, and flags cross-border overlaps.
4. **SHA-256 privacy proof (`EgressAuditDrawer`):** Opens from the top overflow menu with live hash-chain verification (`0 B` personal data sent), Airplane Mode toggle, and the adversarial sandbox.

### Chrome web app (`https://medledger-hybrid-bbef6.web.app`)

| **1. One-page onboarding hub** | **2. Cross-border travel check (`5,290 / 4,000 mg`)** |
| :---: | :---: |
| ![One-page onboarding hub](docs/assets/00-onboarding-hub.png) | ![Cross-border travel check behind Privacy Curtain](docs/assets/01-3d-bottle-and-curtain-firewall.png) |
| *Task launcher for Hospital discharge, Travel across 7 jurisdictions, Disaster and blackout aid, and Full cabinet, with top navbar links to `/how-it-works`, `/jurisdictions`, `/for-pros`, `/privacy`, and `/faq`.* | *Matches foreign paracetamol packs against U.S. `Norco 5/325` behind the draggable Privacy Curtain.* |
| **3. Shared-ingredient conflict map** | **4. Live adversarial sandbox** |
| ![Full cabinet shared-ingredient conflict map](docs/assets/02-polypharmacy-conflict-graph.png) | ![Break-It-Yourself Red-Team Sandbox](docs/assets/03-wire-firewall-and-redteam.png) |
| *Maps overlapping active molecules across discharge orders and home bottles (`Acetaminophen`, `Ibuprofen`, `Warfarin`, `Hydrocodone`, and `Atorvastatin`).* | *Blocks custom PII smuggling (`81 B` stopped, `0 B` sent), resists hostile dosage overrides, and runs the 4-bottle cross-border test.* |

---

## Potential impact

- **Preventable discharge and travel medication errors.** About 50% of discharged hospital patients face a medication discrepancy at home, contributing to 1.5 million U.S. ER visits and $42 billion per year in global medication error costs (WHO). The same risk repeats whenever travelers or multilingual families combine unfamiliar local brands with home prescriptions.
- **Offline resilience in high-stakes environments.** Because Layers 1 through 3 run on-device across 7 jurisdictions with `0 B` personal data sent, MedLedger works in disaster shelters after cell outages, rural clinics, multigenerational households (with Senior and Post-Op Remote Config ceilings), and remote field settings.
- **Multilingual voice access.** Spoken safety guidance in 5 languages (English, Spanish, Mandarin, Bengali, and Vietnamese) lowers the barrier for older adults and caregivers reading dense pharmacy warnings.
- **Cost and latency efficiency.** On-device verification completes in `413 ms` compared to `2,400 ms` for a cloud-only vision round-trip (`5.8x` faster) at `$0.00` marginal cost. Selective cloud FDA grounding costs `$0.0004` per escalation on paid tiers and runs inside Firebase Spark `$0/mo` quotas, compared to the `$206.00` AJMC/JAPhA manual pharmacist reconciliation baseline.
- **Clinical handoff interoperability.** Exports zero-PII HL7 FHIR R4 `Bundle` JSON and printable QR pharmacist handoff sheets.

---

## Evaluation scorecards

### Why not send a bottle photo directly to a cloud LLM?

| Dimension | Cloud-only vision LLM | On-device-only AI | **MedLedger** |
| :--- | :---: | :---: | :---: |
| **Personal data sent (`PII bytes`)** | ~3.5 MB raw photo (6 to 7 PHI fields exposed) | `0 B` | **`0 B` verified (`150/150` synthetic and openFDA)** |
| **Offline and blackout survival** | Fails (`0%`) | Passes | **100% functional offline (7 jurisdictions and RxNorm)** |
| **End-to-end latency** | ~2,400 ms | ~413 ms | **413 ms (`5.8x` faster)** |
| **Marginal cost (10,000 scans)** | High vision token spend | `$0.00` | **`$0.00` Spark free tier** (`$0.0004`/escalation paid) |
| **Label prompt-injection immunity** | Vulnerable to embedded text overrides | Vulnerable if LLM decides verdict | **Immune** (deterministic RxNorm commit gate) |
| **Live FDA guidance, long-tail brands, and 5-language TTS** | Passes | Fails (static weights) | **Passes** (selective cloud calls over anonymized inputs) |

### Empirical verification scorecard (`218` artifacts: 68 real photos, 100 openFDA labels, 50 synthetic bottles)

| Verification gate | Verified result | Status |
| :--- | :--- | :---: |
| **Real 68-photo packaging OCR pipeline (`node tests/ocr-pipeline/run-ocr-stress-test.mjs`)** | `51 / 56` (`91.1%`) exact match · `12 / 12` (`100%`) holdout refusals · `27 / 27` pack-count traps blocked · `4` Drug Facts false positives prevented · `68 / 68` `0 B` PII · `232 ms/photo` | **PASS** |
| **Live openFDA 100-label audit (`api.fda.gov`)** | `0 / 100` false matches · `85 / 85` (`100%`) in-corpus recall · `15 / 15` (`100%`) holdout refusals · `65 / 100` safely gated · `100 / 100` `0 B` PII · `1.284 ms/label` | **PASS** |
| **50-bottle clinical benchmark (`node scripts/run-benchmark.mjs`)** | `50 / 50` (`100%`) `0 B` PII · `48 / 50` (`96%`) auto-commit · `50 / 50` (`100%`) safety-gate compliance · `1.218 ms/bottle` | **PASS** |
| **30-second offline CLI (`node scripts/medledger-check.mjs --demo`)** | `53.8 ms` offline · `0 B` network/PHI · catches `5,290 / 4,000 mg` APAP and `Warfarin + Aspirin` with SHA-256 receipt | **PASS** |
| **Automated web test suite (`npm --prefix web test`)** | `54 / 54` Vitest tests passing across 8 suites (including 7 jurisdictions, handwritten cardiologist Rx fuzzy OCR recovery, `Fimoxyl 500` antibiotic mapping, Drug Facts isolation, Undo, and Firebase guard invariants) | **PASS** |
| **Native iOS build (`iOS 17.0` to `27.2`)** | `xcodebuild` clean with `0` errors and `0` warnings | **PASS** |
| **Secret hygiene and cryptographic audit (`bash scripts/secret-hygiene-audit.sh`)** | `8 / 8` automated gates passing | **PASS** |

---

## Quick local setup and offline CLI

### 1. Offline verification (no dependencies, no API keys)

```bash
git clone https://github.com/rmonsur/medledger-hybrid.git && cd medledger-hybrid
node tests/ocr-pipeline/run-ocr-stress-test.mjs
node scripts/medledger-check.mjs --demo
node scripts/run-benchmark.mjs
node scripts/run-openfda-audit.mjs --offline
bash scripts/secret-hygiene-audit.sh
```

Omit `--offline` on `run-openfda-audit.mjs` to fetch 100 fresh labels live from `api.fda.gov`.

### 2. Chrome web app and test suite

```bash
npm --prefix web install
npm --prefix web run dev     # starts with 0 API keys
npm --prefix web test        # 54 / 54 Vitest tests
npm --prefix web run build   # tsc -b && vite build
```

For optional Firebase deployment, copy `.env.example` to `web/.env.local`, run `npx -y firebase-tools@latest init ailogic`, deploy backend rules and config with `npx -y firebase-tools deploy --only firestore:rules,firestore:indexes,remoteconfig --config firebase/firebase.json`, and deploy hosting from the repository root with `npx -y firebase-tools deploy --only hosting`.

### 3. Native SwiftUI iOS app (Xcode)

```bash
xcodebuild -project ios/MedLedgerHybrid/MedLedgerHybrid.xcodeproj \
  -scheme MedLedgerHybrid \
  -destination 'platform=iOS Simulator,name=iPhone 17' \
  build
```

Local Simulator Mode runs without a plist. To enable cloud sync and live grounding on a physical iPhone, copy [`ios/MedLedgerHybrid/GoogleService-Info.plist.example`](ios/MedLedgerHybrid/GoogleService-Info.plist.example) to the gitignored `GoogleService-Info.plist` and enable App Attest in Firebase Console.

---

## Informational notice, license, and third-party notices

MedLedger checks medication labels for overlapping active ingredients and discharge discrepancies so patients and caregivers can verify them with a licensed pharmacist or physician. It does not diagnose medical conditions or prescribe dosing changes (App Store Guideline 1.4.2).

Licensed under the **Apache License, Version 2.0**. See [`LICENSE`](LICENSE), [`PRIOR_WORK.md`](PRIOR_WORK.md), and [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) for clean-room provenance and full third-party attributions.
