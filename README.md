# MedLedger Hybrid

**MedLedger Hybrid is an iPhone (`iOS 17.0–27.2`, verified on physical `375×667 pt` iPhone SE) and web medication safety companion that helps families after a hospital discharge, travelers comparing unfamiliar pharmacy packs across 7 jurisdictions (`US · BD · SG · IN · UK · CN · EU`), and disaster/blackout relief shelters catch hidden double doses offline without a single name, birthday, or bottle photo ever leaving the device.**

[![Live Web App](https://img.shields.io/badge/Live_Web_App-medledger--hybrid--bbef6.web.app-0E7A5F.svg)](https://medledger-hybrid-bbef6.web.app)
[![0 B Personal Data Sent](https://img.shields.io/badge/Personal_Data_Sent-0_Bytes_Verified-059669.svg)](BENCHMARK.md)
[![68 Real Packaging Photos OCR](https://img.shields.io/badge/Real_Photo_OCR_Pipeline-68_Photos_%7C_91.1%25_Exact_%7C_100%25_Refusal-0E7A5F.svg)](tests/ocr-pipeline/README.md)
[![100 Real openFDA Labels](https://img.shields.io/badge/Live_openFDA_Audit-100_Real_Labels_%7C_0_False_Matches-0E7A5F.svg)](BENCHMARK.md#6-live-openfda-100-label-real-world-audit--public-miss-log)
[![7 Jurisdictions Offline](https://img.shields.io/badge/7_Jurisdictions-US_%C2%B7_IN_%C2%B7_UK_%C2%B7_EU_%C2%B7_CN_%C2%B7_BD_%C2%B7_SG-15221E.svg)](#try-it-live-in-60-seconds-web-offline-cli-or-68-photo-ocr-suite)
[![Web + Native iOS](https://img.shields.io/badge/Platforms-Chrome_Web_%2B_Native_iOS_17--27-1D4ED8.svg)](#quick-local-setup--30-second-offline-cli)
[![Firebase Spark $0/mo](https://img.shields.io/badge/Firebase_Spark-%240%2Fmo_Free_Tier-B45309.svg)](#technological-implementation)
[![Clean-Room Build](https://img.shields.io/badge/Clean--Room_Build-%23BuildHybridAI_2026-334155.svg)](PRIOR_WORK.md)

![MedLedger Hybrid — Different Labels. Same Molecule. Zero-Egress Offline Medication Safety Across Hospital Discharges & 7 Jurisdictions](docs/assets/medledger-hero-banner.png)

> **Explore live (zero login):** [**Live App**](https://medledger-hybrid-bbef6.web.app) · [**How It Works**](https://medledger-hybrid-bbef6.web.app/how-it-works) *(real open-source packaging photos)* · [**7 Jurisdictions & Full Drug Database**](https://medledger-hybrid-bbef6.web.app/jurisdictions) · [**For Clinicians**](https://medledger-hybrid-bbef6.web.app/for-pros) · [**Privacy Proof**](https://medledger-hybrid-bbef6.web.app/privacy) · [**FAQ**](https://medledger-hybrid-bbef6.web.app/faq)

---

## Project Map

Everything lives in one repository so judges can inspect the Chrome web app, native iOS SwiftUI app, shared clinical formulary, real-photo OCR harness, and Firebase security rules side by side:

| Folder / File | What Lives Inside |
| :--- | :--- |
| [`web/`](web/) | React 19 + TypeScript + Tailwind v4 web workspace (`firebase/ai` Gemini Nano + `gemini-3.5-flash-lite` / `gemini-3.8-flash-tts`), 1-page onboarding hub (Discharge, 7-Country Travel, Disaster & Blackout Aid, Full Cabinet), interactive Privacy Curtain & 3D Bottle unwrapper, and dedicated `/how-it-works`, `/jurisdictions`, `/for-pros`, `/privacy`, and `/faq` pages (`51/51` Vitest tests). |
| [`ios/`](ios/) | Native SwiftUI iOS app (`iOS 17.0–27.2`, tuned from iPhone SE `375×667 pt` to iPhone 17) using `FirebaseAILogic` (`HybridModel(primary: SystemLanguageModel.default, secondary: cloudModel)`), Apple Vision bilingual OCR, CoreGraphics optical PII masking, AR live redaction camera, and real-time Remote Config. |
| [`shared/`](shared/) | Single source of truth for both platforms: [`rxnorm-synonym-table.json`](shared/rxnorm-synonym-table.json) (`44` active ingredients, `121` brand products across `7` jurisdictions, `16` FDA/EMA interaction pairs, `7` class duplicate rules), `50`-bottle clinical benchmark fixtures, and `100`-label live openFDA audit results. |
| [`tests/ocr-pipeline/`](tests/ocr-pipeline/) | Reproducible offline real-world packaging OCR harness (`node tests/ocr-pipeline/run-ocr-stress-test.mjs`) with **68 attributed real photos** (NIH DailyMed SPLs + Wikimedia Commons international packs & loose-pill holdouts), native Apple Vision runner, and per-file license ledger. |
| [`firebase/`](firebase/) | Hardened Firestore Security Rules (`5/5` Red-Team audited with 30-key 7-jurisdiction PHI denylist & append-only hash-chain enforcement), composite indexes, and Remote Config v3 template (`firebase/remoteconfig.template.json`). |
| [`scripts/`](scripts/) | Zero-key 30-second offline CLI ([`medledger-check.mjs`](scripts/medledger-check.mjs)), 50-bottle benchmark runner, live `api.fda.gov` 100-label audit runner, fixture generators, and the 8-gate [`secret-hygiene-audit.sh`](scripts/secret-hygiene-audit.sh) CI script. |
| [`docs/`](docs/) | Production web/iOS screenshots & hero artwork (`docs/assets/`), [`FIREBASE_AGENT_SKILLS_AUDIT.md`](docs/FIREBASE_AGENT_SKILLS_AUDIT.md), and the `#BuildHybridAI` technical article. |
| [`BENCHMARK.md`](BENCHMARK.md) | Full empirical methodology, ablation tables, real-photo OCR misses, and live 100-label openFDA bug-catch & public refusal logs. |

---

## The Unifying Story: Different Labels, Same Molecule (Hospital Doorway ↔ Global Border)

**One problem wearing two disguises:** Whether your 77-year-old mom just walked through a **hospital doorway** with a new discharge printout, or you just walked up to a **foreign pharmacy counter** in India, the UK, Europe, China, Bangladesh, or Singapore, the exact same lethal failure happens: **two packages sit side-by-side carrying completely different brand names—yet hiding the exact same active chemical molecule.**

- **Across a hospital doorway:** A discharge order for **Norco 5/325** (*1 tab q6h = `1,300 mg/day` hidden acetaminophen*) never prints *"Tylenol"* on the label—yet sitting beside home **Extra Strength Tylenol 500 mg** (`4,000 mg/day`), it hits **`5,300 mg/day`** (crossing the FDA's `4,000 mg/day` liver limit).
- **Across 7 countries (`US · IN · UK · EU · CN · BD · SG`):** **Dolo 650 + Combiflam** (India), **Co-codamol 8/500** (UK — hidden codeine + paracetamol), **Doliprane 1000 mg + Aspirin Protect** (EU), **泰诺 650 mg + 999感冒灵颗粒** (China — hidden paracetamol inside herbal cold sachets), **Napa Extend 665 mg** (Bangladesh), and **Panadol Extra + Cardiprin 100** (Singapore) never print *"Tylenol"* either. Combined with U.S. **Norco 5/325** or **Coumadin 5 mg**, they hit **`5,200–5,800 mg/day`**, trigger **Dual Opioid** respiratory risk, or cause a **Warfarin + Aspirin** hemorrhage.

Upload a pill bottle photo to a typical cloud chatbot and you just leaked full name, DOB, address, phone, NHS/NRIC/UHID/MRN, doctor, and Rx number to an external server. Lose roaming data on a flight or in a hospital basement and a cloud-only tool disappears completely.

**After:** Open MedLedger Hybrid on Chrome or native iPhone and pick your task in one tap—**Hospital discharge**, **Travel (`7 Regions: US · IN · UK · EU · CN · BD · SG`)**, **Disaster & blackout aid** (`0 B` network relief-kit verification), **Full cabinet**, or **`Open Scanner`**. Privacy is built in by default (`Offline Available`, `0 B` PHI sent): even in total blackout / Airplane Mode, it blacks out every personal detail directly on your device, reads Latin + European + Simplified/Traditional Chinese labels locally, maps 121 brand products across 7 jurisdictions via WHO INN + NLM RxNorm, and catches **`5,200–5,800 mg/day`** overlaps in under half a second. One tap on **`Hold`** (with non-destructive **Undo / `⌘Z`**) drops the 24-hour curve safely below the daily limit. Only when you tap **`Check FDA guidance`**, **`Listen`**, or search an unknown foreign brand does the app send strictly anonymized generic names to Cloud Gemini (`gemini-3.5-flash-lite` + `gemini-3.8-flash-tts`).

---

## Real-World 68-Photo Packaging OCR Test Pipeline (`tests/ocr-pipeline/`)

> **Real bottles, real metallic foil strips, real Chinese sachets, real European cartons, real loose pills — zero cherry-picking.**
> Instead of relying on clean synthetic mocks alone, [`tests/ocr-pipeline/`](tests/ocr-pipeline/) ships **68 real, attributed packaging photographs** (50 freely licensed Wikimedia Commons international packs + 18 public-domain U.S. NIH DailyMed FDA SPL packaging labels) alongside the **exact native Apple Vision Neural OCR + Layer 1 PII + Layer 3 RxNorm harness** so anyone can reproduce our optical accuracy offline in **~15 seconds**:

```bash
git clone https://github.com/rmonsur/medledger-hybrid.git && cd medledger-hybrid
node tests/ocr-pipeline/run-ocr-stress-test.mjs   # 100% offline · ~15s · 68 real photos
```

### Sample Real Packaging Photos Tested (6 of 68 — [Browse All 68 Photos in `tests/ocr-pipeline/images/`](tests/ocr-pipeline/images/))

| **1. U.S. NIH DailyMed FDA Drug Facts Carton** | **2. India Metallic Foil Strip (`Neorelax MR`)** | **3. UK `Co-codamol 8/500 mg` Pack** |
| :---: | :---: | :---: |
| [<img src="tests/ocr-pipeline/images/dailymed-acetaminophen-1e903034.jpg" width="240" alt="US NIH DailyMed Acetaminophen FDA Drug Facts Carton" />](tests/ocr-pipeline/images/dailymed-acetaminophen-1e903034.jpg) | [<img src="tests/ocr-pipeline/images/in-howrah-combo-strip.jpg" width="240" alt="India Aceclofenac Paracetamol Metallic Foil Blister Strip" />](tests/ocr-pipeline/images/in-howrah-combo-strip.jpg) | [<img src="tests/ocr-pipeline/images/uk-cocodamol-blister.jpg" width="240" alt="UK Co-codamol 8/500 mg Codeine and Paracetamol Pack" />](tests/ocr-pipeline/images/uk-cocodamol-blister.jpg) |
| **`PASS`** · Isolates `Active Ingredients` from `Warnings` (`warfarin`) & `Inactive` (`potassium citrate`) — **0 false warnings**. | **`PASS`** · Reads reflective silver foil (`Aceclofenac IP + Paracetamol IP`) under specular glare. | **`PASS`** · Flags both `5,300/4,000 mg` paracetamol breach AND **Dual Opioid** (`Codeine + Hydrocodone`). |
| **4. EU `Doreta 75/650 mg` (`60 tabletek`)** | **5. China `999感冒灵颗粒` Cold Granules** | **6. Loose Unlabeled Caplets (Safety Holdout)** |
| [<img src="tests/ocr-pipeline/images/eu-doreta-combo.jpg" width="240" alt="EU Polish Doreta Tramadol and Paracetamol 60 tabletek Box" />](tests/ocr-pipeline/images/eu-doreta-combo.jpg) | [<img src="tests/ocr-pipeline/images/cn-999-ganmaoling-box.jpg" width="240" alt="China 999 Ganmaoling Herbal Cold Granules Box" />](tests/ocr-pipeline/images/cn-999-ganmaoling-box.jpg) | [<img src="tests/ocr-pipeline/images/holdout-loose-tylenol-pills.jpg" width="240" alt="Loose Unlabeled Tylenol Caplets Safety Holdout" />](tests/ocr-pipeline/images/holdout-loose-tylenol-pills.jpg) |
| **`PASS`** · Maps `Tramadol + Paracetamol`; pack-count guard blocks `"60 tabletek"` (**`27/27`** traps blocked). | **`PASS`** · Bilingual Vision fallback reads Chinese Hanzi (`200 mg/sachet` hidden APAP) in **`232 ms`** avg. | **`REFUSED (SAFE)`** · **`12/12` (`100%`)** loose pills & bare blisters refused — forces pharmacist review. |

### Verified 68-Photo OCR Test Results ([`tests/ocr-pipeline/results.json`](tests/ocr-pipeline/results.json))

| Real-Photo OCR Stress-Test Gate | Verified Result | What It Proves Against Reality |
| :--- | :--- | :--- |
| **Labeled Packaging Exact Match (`56` real bottles/boxes/blisters/sachets/SPLs)** | **`51 / 56` (`91.1%`)** · `0` warning false positives | Recognizes real US, UK, EU, IN (`Neorelax MR` foil), CN (`泰诺 650`, `999感冒灵`, `格华止`), and SG/SEA packs at **`232 ms / photo`** avg Apple Vision latency. |
| **Loose-Pill, Capsule & Bare-Blister Refusal (`12` real holdouts)** | **`12 / 12` (`100.0%`)** | Refuses silent dose math on bare pills (`72M`, `IP465`, `I-2`, `P`, `8 HOUR`), loose capsules, and clear blister fronts (`needsHumanReview: true`). |
| **7-Jurisdiction Layer 1 PII Firewall (`68` photos)** | **`68 / 68` (`100.0%`) · `0 B` leaked** | Scrubs US SSN/MRN, UK NHS#, EU `+33`/DOB, IN UHID/ABHA/`+91`, CN `患者姓名/门诊号`/`+86`, SG NRIC & BD `+880`. |
| **Real Pack-Count vs. Per-Dose Traps Blocked** | **`27 / 27` (`100.0%`)** | Never misreads `"1000 Tablets"`, `"200 TABLETS"`, `"105 tabletter"`, `"84 Film Coated Tablets"`, `"60 tabletek"`, or `"28 Capsules"` as a single dose. |
| **Candid Public Misses (`5 / 56` labeled photos)** | **`5 / 5` (`100%`) safely gated** | Glossy macro bokeh blister (`sg-panadol-closeup-blister`), 180° tiny unfolded carton (`dailymed-naproxen`), antique serif `"ASPIRING"` (`eu-aspirin-bottle`), Cyrillic box (`eu-atoris-box`), and herbal pharmacy shelf (`cn-999-shelf`) are all publicly logged & gated for human confirmation. |

> **Browse the complete test library & attribution:**
> [**Test Pipeline Guide (`tests/ocr-pipeline/README.md`)**](tests/ocr-pipeline/README.md) · [**All 68 Real Packaging Images (`tests/ocr-pipeline/images/`)**](tests/ocr-pipeline/images/) · [**Machine-Readable Results (`results.json`)**](tests/ocr-pipeline/results.json) · [**Ground-Truth Manifest (`corpus-manifest.json`)**](tests/ocr-pipeline/corpus-manifest.json) · [**Per-Photo Licenses (`LICENSES.md`)**](tests/ocr-pipeline/LICENSES.md) · [**Apple Vision Runner (`vision-ocr-runner.swift`)**](tests/ocr-pipeline/vision-ocr-runner.swift)

### How These Tests Hardened MedLedger — And How Firebase Played a Critical Role

Testing against 68 real international photos and 100 live `api.fda.gov` labels exposed four real failure modes that synthetic mocks completely hid—and **Firebase's hybrid platform** turned every one of those discoveries into an over-the-air, resilient production capability:

| What Real-World OCR & openFDA Tests Exposed | How We Hardened MedLedger | How Firebase Played a Critical Part |
| :--- | :--- | :--- |
| **1. Long-tail foreign packs & unmodeled combos (`5/56` photo misses, `65/100` openFDA combos gated)** | Refuses silent guessing on unrecognized brands or unmodeled cold/flu co-ingredients instead of showing a false-green banner. | **Firebase AI Logic (`HybridModel` + `ONLY_IN_CLOUD`):** Keeps primary extraction local (`0 B` PHI), then selectively escalates **only anonymized generic pairs or unknown foreign brand strings** to **`gemini-3.5-flash-lite`** (with formal `Schema.object` JSON & live Google Search FDA grounding) and **`gemini-3.8-flash-tts`** behind **Firebase App Check** (`AppAttestProvider` / `ReCaptchaEnterpriseProvider` + limited-use tokens). |
| **2. Glare, blur, & shifting clinical safety thresholds across demographics** | Enforced strict confidence (`< 0.75`) and minimum readable OCR length (`< 15` chars Web / `< 12` chars iOS) refusal gates plus Adult/Senior/Post-Op ceilings. | **Firebase Remote Config v3 + Real-Time Listener:** Governs `min_extraction_confidence`, `min_readable_ocr_chars`, `acetaminophen_ceiling_mg`, `supported_jurisdictions`, `cloud_model_name`, and `tts_model_name` over the air—with `RemoteConfigDefaults.plist` and iOS `addOnConfigUpdateListener` updating safety thresholds instantly without waiting for App Store review. |
| **3. Multi-country PII formats (`UK NHS#`, `IN UHID/ABHA`, `CN 门诊号`, `SG NRIC`) on real labels** | Expanded Layer 1 optical & text redaction across all 7 jurisdictions so every personal field is destroyed in memory before inference. | **Hardened Firestore Security Rules (`5/5` Red-Team Audited) + Offline Disk Cache:** Mirrors our 7-jurisdiction PII firewall at the database boundary with a **30-key server-side PHI denylist**, strict `hasOnlyAllowedFields` allowlists, `piiBytesSent == 0` enforcement, and append-only SHA-256 hash-chain rules—while `PersistentCacheSettings` queues zero-PII room syncs (`MED-2026`) locally during blackouts/flights. |
| **4. FDA 21 CFR 201.66 `Warnings` traps (`4` photos + `5/100` openFDA potassium hits) & Vision 65s stalls** | Built a deterministic Drug Facts section state machine (`0` false positives), `27/27` pack-count guard, and fast bilingual Vision auto-fallback (`232 ms/photo`). | **Firebase Hosting + Live Audit Transparency:** Deploys the zero-login web app and live reproducible audit artifacts (`cleanUrls`, strict CSP/HSTS, `stale-while-revalidate`) on the **Firebase Spark `$0/mo`** tier so clinicians and judges can inspect every pass, miss, and SHA-256 receipt in real time. |

---

## Try It Live in 60 Seconds (Web, Offline CLI, or 68-Photo OCR Suite)

### Option 1 — Instant Zero-Login Web App
Open **[https://medledger-hybrid-bbef6.web.app](https://medledger-hybrid-bbef6.web.app)**—**no login, no API keys, and no setup required**:

1. **Pick a check from the 1-page onboarding hub:**
   - **`Start discharge check`** — scans hospital **Norco 5/325** + home **Tylenol 500 mg**, masks all personal info locally (`0 B` sent), and catches **`5,300 / 4,000 mg`** (`+1,300 mg` over daily limit). Click **`Hold Tylenol (drops to 1,300 mg)`** (or press **`⌘Z` / `Ctrl+Z`** to undo!) and watch the 24-hour curve drop live.
   - **`Open travel check`** (`🇧🇩 BD · 🇮🇳 IN · 🇬🇧 UK · 🇪🇺 EU · 🇨🇳 CN · 🇸🇬 SG · 🇺🇸 US`) — test 1-tap cross-border overlaps across **all 7 jurisdictions**: India **Dolo 650 + Combiflam** (`5,200 mg`), UK **Co-codamol 8/500** (`5,300 mg` + **Dual Opioid**), EU **Doliprane 1000 + Aspirin Protect** (French Posologie + Warfarin bleeding), China **泰诺 650 + 999感冒灵颗粒** (`5,800 mg` Chinese script + 0 B Chinese PII), Bangladesh **Napa Extend 665**, and Singapore **Panadol Extra + Cardiprin 100**. Press **`/`** anywhere to search all 7 regional equivalents offline in `< 1 ms`.
   - **`Launch blackout mode`** (**Disaster & blackout aid**) — automatically enables `0 B` network Blackout Mode for storm/grid-outage shelters, checking a displaced patient's chronic **Coumadin 5 mg** against donated EU **Doliprane 1000 mg**, India **Combiflam 400/325**, and SG/UK **Cardiprin 100** (`5,300 / 4,000 mg` hidden paracetamol + **Warfarin + Aspirin/NSAID** bleeding risks) while queuing anonymized writes in local Firestore disk cache until signal returns.
   - **`Open conflict map`** — loads the full post-op & cardiac cabinet and renders the interactive shared-ingredient conflict map across Acetaminophen, Ibuprofen, Warfarin + Aspirin, and duplicate Statins.
2. **Verify zero-PII privacy & try to break it yourself:** Click **`Privacy`** in the top navigation bar (`/privacy`) → **`Break it yourself`**. Type any custom name/DOB/phone/NHS#/NRIC into **Challenge A (Smuggle PII)**, embed any override instruction into **Challenge B (Trick dosage math)**, or launch the cross-border challenge.
3. **Inspect all 3 empirical evaluation datasets live in the app:** Open **`Tools` (top right) → `50-bottle benchmark`** and switch across **50 synthetic bottles**, **100 real openFDA labels (`api.fda.gov`)**, and **68 real packaging photos (Apple Vision OCR)**—including every public miss, refusal, and SHA-256 verification digest.
4. **Test selective `ONLY_IN_CLOUD` FDA grounding & 5-language voice:** Click **`Check FDA guidance`** (`gemini-3.5-flash-lite`) or **`Listen`** (`EN · ES · 中文 · বাংলা · VI` via `gemini-3.8-flash-tts`), or flip **`Offline`** on to verify full scanning and reconciliation with zero network traffic.

### Option 2 — 30-Second Offline CLI & 68-Photo OCR Pipeline (Zero Keys, Zero Browser, Zero Network)
Verify our exact Layer 1 PII Firewall + Layer 3 7-Jurisdiction WHO INN RxNorm engine locally in **`~54 ms`**, or run the full **68-photo Apple Vision OCR pipeline** offline in **`~15 s`**:

```bash
git clone https://github.com/rmonsur/medledger-hybrid.git && cd medledger-hybrid
node scripts/medledger-check.mjs --demo
node tests/ocr-pipeline/run-ocr-stress-test.mjs
```
*(Or pass your own labels directly: `node scripts/medledger-check.mjs "Norco 5/325 q6h" "Napa Extend 665 mg 2 tabs q8h"`.)*

---

## Visual Showcase (Native iOS & Web — Live Production Captures)

### Native SwiftUI iOS App (`iOS 17–27` · iPhone 17 Simulator)

<p align="center">
  <img src="docs/assets/ios-01-onboarding.png" width="195" alt="iOS 1-Page Use-Case Onboarding Hub" />
  <img src="docs/assets/ios-02-discharge-ledger.png" width="195" alt="iOS Discharge Ledger Catching 5,300/4,000 mg Acetaminophen Breach" />
  <img src="docs/assets/ios-03-travel-7regions.png" width="195" alt="iOS 7-Jurisdiction Offline Travel Mode" />
  <img src="docs/assets/ios-04-privacy-audit.png" width="195" alt="iOS SHA-256 Privacy Proof and 0 B Wire Audit" />
</p>

1. **1-Page Calm Onboarding (`OnboardingView`)** — Zero-clutter entry across `Hospital discharge`, `Travel check (7 Regions)`, `Disaster & blackout` (`0 B` network), `Full cabinet`, and `Open Scanner` with `Offline Available` status.
2. **Discharge Reconciliation Ledger (`ReconciliationLedgerView`)** — Catches hidden `Norco 5/325 + Home Tylenol` daily ceiling breach (`5,300 / 4,000 mg`) with live 24-hour exposure curve, 1-tap `Hold`, and non-destructive Undo.
3. **7-Jurisdiction Offline Travel Mode (`TravelModeView`)** — Compares `BD · IN · UK · EU · CN · SG · US` packs offline in `< 1 ms` with WHO INN matching and instant cross-border overlap alerts.
4. **SHA-256 Privacy & Wire Proof (`EgressAuditDrawer` Sheet)** — Accessible from the top overflow menu so privacy stays the default without cluttering the 3-tab bar (`Scan · Ledger · Travel`), offering live SHA-256 chain verification (`0 B` personal data sent), Airplane Mode toggle, and Break-It-Yourself sandbox.

### Chrome Web App (`https://medledger-hybrid-bbef6.web.app`)

| **1. Calm 1-Page Use-Case Onboarding** | **2. Cross-Border Travel Check (`BD ↔ US` `5,290/4,000 mg`)** |
| :---: | :---: |
| ![1-Page Use-Case Onboarding Hub in Warm-Paper Dose Style](docs/assets/00-onboarding-hub.png) | ![Dhaka Napa Extend 665 mg vs US Norco 5/325 Privacy Curtain and 5,290 mg Breach](docs/assets/01-3d-bottle-and-curtain-firewall.png) |
| *Focused 1-page task launcher (`Hospital discharge`, `Travel · 7 countries`, `Disaster & blackout aid`, `Full cabinet`) plus direct navbar links to `/how-it-works`, `/jurisdictions`, `/for-pros`, `/privacy`, and `/faq`.* | *Instant `US · IN · UK · EU · CN · BD · SG` brand equivalence matching Dhaka `Napa Extend 665 mg` (`Paracetamol BP`) against U.S. `Norco 5/325` behind the draggable Privacy Curtain.* |
| **3. Full Cabinet Shared-Ingredient Conflict Map** | **4. Live "Break It Yourself" Adversarial Sandbox** |
| ![Full Cabinet Privacy Curtain and Interactive Shared-Ingredient Conflict Map](docs/assets/02-polypharmacy-conflict-graph.png) | ![Break-It-Yourself Red-Team Sandbox Blocking Custom PII and Hostile Napa Override](docs/assets/03-wire-firewall-and-redteam.png) |
| *Visualizes overlapping active ingredients across hospital discharge sheets and home bottles (`Acetaminophen`, `Ibuprofen`, `Warfarin`, `Hydrocodone`, `Atorvastatin`).* | *Free-form PII smuggler (`81 B stopped · 0 B sent`), hostile override injector (`Napa 500 mg 6,000/4,000 mg CRITICAL`), and 4-bottle cross-border challenge.* |

---

## Foundational Hybrid AI Eligibility: Models, Primary Routing & Per-Model Roles

MedLedger Hybrid conforms directly to the [Firebase AI Logic](https://firebase.google.com/products/firebase-ai-logic) hybrid specification and [iOS Hybrid Configuration Options](https://firebase.google.com/docs/ai-logic/hybrid/ios/configuration-options?hl=en):

- **Primary Inference Plane — ON-DEVICE IS PRIMARY (Cloud Is Strictly Secondary / Selective Escalation):**
  - **iOS (`FirebaseAILogic` v12.19.3, [`HybridAIRouter.swift`](ios/MedLedgerHybrid/Core/HybridAIRouter.swift)):** Uses **`HybridModel(primary: FirebaseAI.SystemLanguageModel.default, secondary: cloudModel)`** (explicitly placing the on-device Apple Foundation Model as **`primary`** and Cloud Gemini as **`secondary`**), configures per-plane parameters via **`options: .hybrid(gemini: ..., foundationModels: ...)`**, verifies the executed plane via `response.rawResponse.modelVersion`, and uses strict on-device `ai.generativeModelSession(model: FirebaseAI.SystemLanguageModel.default)` (`0 B` cloud egress, zero tools) whenever Apple Intelligence is ready.
  - **Web (`firebase/ai`, [`hybridRouter.ts`](web/src/lib/hybridRouter.ts)):** Uses **`InferenceMode.ONLY_ON_DEVICE`** (when offline or `strictPiiRedaction == true`) and **`InferenceMode.PREFER_ON_DEVICE`** (on-device primary, cloud secondary) behind a 3-layer fail-open guard checking `window.LanguageModel.availability()` and post-response `response.inferenceSource`.
- **Exact Models Used & Task Breakdown:**

| Plane & Priority | Exact Model / Engine | Specific Task in MedLedger Hybrid | Why It Matters for Caregivers & Travelers | Personal Data Sent |
| :--- | :--- | :--- | :--- | :---: |
| **Local (Primary — Vision & Firewall)** | **Apple Vision** (`VNRecognizeTextRequest` Fast Bilingual Latin/EU → `zh-Hans`/`zh-Hant`) + CoreGraphics (iOS) · **`tesseract.js` WASM** + HTML5 Canvas (Web) | Reads curved vials, metallic foil strips, discharge sheets, and Chinese/EU cartons (`232 ms/photo` avg), masks 7-region personal identifiers in hardware memory, and enforces `< 15`/`< 12`-char blur & loose-pill refusals. | Destroys names, DOBs, Rx #, and UK NHS / SG NRIC / IN UHID / CN 门诊号 **before any LLM runs**; refuses blurry or loose-pill guesses. | **`0 B`** |
| **Local (Primary — On-Device LLM)** | **Apple Foundation Models** (`FirebaseAI.SystemLanguageModel.default`, `temperature: 0.1`) on iOS 26+ · **Chrome Built-in AI Gemini Nano** (`window.LanguageModel`) on Web | Converts messy, pre-redacted OCR text from discharge papers and pharmacy boxes into structured medication JSON drafts (`brandName`, `genericIngredients`, `sigRaw`, `dosesPerDay`, `confidence`). | Works at **`0 B` egress** in Airplane Mode, on international flights, and in hospital basements with zero network latency. | **`0 B`** |
| **Local (Deterministic Commit Oracle)** | Byte-identical TypeScript & Swift **WHO INN + NLM RxNorm Engine** (`44` ingredients, `121` brands, `16` FDA/EMA pairs, 21 CFR 201.66 state machine) | Verifies LLM drafts against canonical active molecules across `US · IN · UK · EU · CN · BD · SG`, isolates Drug Facts warning blocks, blocks pack-count traps (`27/27`), computes exact 24h milligram totals, and quarantines label prompt injections. | LLMs never own life-safety math or override refusal gates; guarantees deterministic accuracy and prompt-injection immunity in `< 1 ms`. | **`0 B`** |
| **Cloud (Secondary / Selective Escalation)** | **`gemini-3.5-flash-lite`** via `GoogleAIBackend` (`InferenceMode.ONLY_IN_CLOUD`, `generateContentStream`, `Schema.object`/`Schema.array`, `maxOutputTokens` capped, `SafetySetting`, optional `googleSearch`) | (1) Streams live **FDA / DailyMed** safety summaries & official citations; (2) resolves unknown **long-tail foreign brands** outside our 121-brand offline table (`FOREIGN_BRAND_SCHEMA`); (3) provides schema-enforced PII-scrubbed fallback for legacy hardware (iPhone SE iOS 17–25 / non-Nano browsers). | Supplies fresh post-cutoff FDA safety guidance and global long-tail brand coverage that static on-device weights cannot store. | **`0 B` PHI** *(generic names / scrubbed brand only)* |
| **Cloud (Selective Multilingual Voice)** | **`gemini-3.8-flash-tts`** via `GoogleAIBackend` (`ONLY_IN_CLOUD`, `ResponseModality.AUDIO`, `Kore` voice, `[Audio Profile]` directives, 44-byte RIFF/WAV normalizer) + offline `AVSpeech` / Web Speech fallback | Reads plain-language safety alerts aloud in **5 caregiver languages (`EN · ES · 中文 · বাংলা · VI`)** with calm pharmacist pacing. | Lowers cognitive load for older adults and multilingual families deciphering fine-print warnings without a custom TTS backend. | **`0 B` PHI** *(generic script only)* |

---

## Firebase Production & Launch Readiness Checklist (Applicable Items)

Audited against both the [Firebase AI Logic Production Checklist](https://firebase.google.com/docs/ai-logic/production-checklist) and the [Firebase Launch Checklist](https://firebase.google.com/support/guides/launch-checklist), scoped strictly to items applicable to a zero-login, zero-tracking healthcare workspace:

| Checklist Domain | Applicability | Current Verified Status in `medledger-hybrid-bbef6` |
| :--- | :---: | :--- |
| **App Check + Replay Protection** (`ai-logic/production-checklist`) | **Applicable** | **Implemented:** `ReCaptchaEnterpriseProvider` (Google Cloud Fraud Defense) on Web + `AppAttestProvider` on iOS + `useLimitedUseAppCheckTokens: true` on all `getAI`/`FirebaseAI` clients; `0` committed debug UUIDs (CI Gate 2). *Console ops:* keep App Check enforcement enabled on AI Logic & Firestore. |
| **Token & Cost Caps / Spark Plan Guardrails** (`ai-logic/production-checklist`) | **Applicable** | **Implemented:** Running on **Firebase Spark (`$0/mo` hard ceiling)** with explicit `maxOutputTokens` caps (`1024` JSON extraction/brand lookup, `512` FDA grounding) across Web & iOS to prevent runaway token spend. Set `$5/$20` budget alerts if upgrading to Blaze. |
| **Stable Model Versions & Remote Config Governance** (`ai-logic/production-checklist` & `launch-checklist`) | **Applicable** | **Implemented:** Calls stable Gemini 3.x (`gemini-3.5-flash-lite`, `gemini-3.8-flash-tts` — zero Gemini 1.x/2.x models), governed via Remote Config v3 (`cloud_model_name`, `tts_model_name`, safety ceilings, `minimum_supported_app_version: "1.0.0"`), plist defaults (`RemoteConfigDefaults.plist`), and real-time `addOnConfigUpdateListener` on iOS. |
| **Firestore Security Rules & Indexes** (`launch-checklist`) | **Applicable** | **Implemented (`5/5` Red-Team Audited):** 30-key 7-jurisdiction PHI denylist, strict `hasOnlyAllowedFields` allowlists & size bounds, `data.piiBytesSent == 0`, append-only `isAuditChainImmutable()`, zero wildcard subcollections, composite indexes deployed, verified via `--dry-run` and live release. |
| **API Key Restrictions & Monitoring** (`ai-logic/production-checklist`) | **Applicable (Console)** | **Zero keys in Git (`0` `AIza...` hits, CI Gate 3).** *Console ops:* lock Web key to `medledger-hybrid-bbef6.web.app` HTTP referrer & iOS key to `com.medledger.hybrid` bundle ID with API allowlist; monitor `401/403/429` & token latency in Firebase AI Logic Monitoring. |
| **Hosting Security Headers & Cache Policy** (`launch-checklist`) | **Applicable** | **Implemented:** `cleanUrls: true`, `trailingSlash: false`, strict CSP/HSTS/`X-Frame-Options: DENY`/`Permissions-Policy`, `/index.html` `no-cache`, immutable `/assets/**`, and `stale-while-revalidate` on live benchmark JSONs. |
| **Firebase Auth Login / Account Linking** (`launch-checklist`) | **N/A (By Design)** | Intentionally zero-login for emergency caregiver & judge access; silent **Anonymous Auth** enforces `request.auth != null` on Firestore without storing emails or passwords (`0 B` PII). |
| **Google Analytics / Ad Attribution / Crashlytics** (`launch-checklist`) | **N/A (Privacy Choice)** | Behavioral analytics beacons (`app-measurement.com`) deliberately withheld to preserve strict `0 B` zero-tracking verification in DevTools & Airplane Mode; `FirebaseAppDelegateProxyEnabled = false` and `FirebaseAutomaticScreenReportingEnabled = false` set in `Info.plist`. |
| **Vertex AI Model Location** (`ai-logic/production-checklist`) | **N/A** | Applies to Vertex AI (`VertexAIBackend`); MedLedger uses Gemini Developer API (`GoogleAIBackend`) for Spark-tier accessibility. |
| **Separate Dev / Staging / Prod Projects** (`launch-checklist`) | **Post-Hackathon** | Single Spark project `medledger-hybrid-bbef6` for hackathon demo + offline/unit test isolation; split into `medledger-dev` / `medledger-prod` before broad public clinical launch. |

---

## What Runs Locally vs. What Uses the Cloud

| Step in the Caregiver Flow | Where It Runs | Plain-English Role | Exact Engine / SDK | Personal Data Sent |
| :--- | :--- | :--- | :--- | :---: |
| **Hide personal info on labels & photos** | **On-Device** | Blacks out patient name, DOB, address, phone, doctor, Rx #, and MRN before any AI runs; refuses blurry captures (`< 15` chars Web / `< 12` chars iOS). | Apple Vision + CoreGraphics (iOS) · `tesseract.js` WASM + HTML5 Canvas + regex firewall (Web) | **`0 B`** |
| **Read bottle & discharge text into structured meds** | **On-Device** | Extracts drug names, strengths, and schedules from pre-redacted text—even in Airplane Mode. | `FirebaseAILogic` `SystemLanguageModel.default` (iOS) · `firebase/ai` `window.LanguageModel` Gemini Nano (Web) | **`0 B`** |
| **Map `7 Regions` (`US · IN · UK · EU · CN · BD · SG`), add daily mg & flag conflicts** | **On-Device (Deterministic Code)** | Exact non-AI WHO INN + NLM RxNorm math (44 ingredients, 121 brand products, 21 CFR 201.66 Drug Facts state machine, pack-count guard)—cannot hallucinate numbers or obey prompt injections. | Local Swift & TypeScript verifier + `shared/rxnorm-synonym-table.json` | **`0 B`** |
| **Fetch official FDA context & long-tail regional brands** | **Cloud (`ONLY_IN_CLOUD`)** | Looks up FDA/DailyMed summaries from anonymous generic pairs (e.g., `["acetaminophen","hydrocodone"]`) or resolves unknown foreign brands (`{ foreignBrand, region }`). | `firebase/ai` & `FirebaseAILogic` → `gemini-3.5-flash-lite` (+ Google Search) | **`0 B` PHI** *(generic JSON only)* |
| **Read alerts aloud in 5 family languages** | **Cloud (`ONLY_IN_CLOUD`) + Offline Fallback** | Speaks calm caregiver guidance in English, Spanish, Chinese, Bengali, or Vietnamese (falls back offline to `AVSpeech` / Web Speech). | `firebase/ai` & `FirebaseAILogic` → `gemini-3.8-flash-tts` (`Kore` voice) | **`0 B` PHI** *(generic script only)* |

---

## Where It Still Struggles & What Real FDA Labels Broke (Radical Candor)

Pretending OCR or a 33-ingredient offline table handles 100% of real pharmacy packaging is unsafe. We tested MedLedger Hybrid against both **50 synthetic bottles** and **100 real U.S. FDA Structured Product Labels fetched live from `https://api.fda.gov/drug/label.json`**—and published every single miss and refusal openly in [`BENCHMARK.md`](BENCHMARK.md) and [`shared/openfda-audit-results.json`](shared/openfda-audit-results.json):

- **A Real Bug Caught on Contact with Live openFDA Data (Fixed):** On our first 100-label live `api.fda.gov` run, our offline synonym table mapped bare `"potassium"` onto `potassium chloride`, triggering **`5/100` false matches** on real FDA labels for *Diclofenac Potassium*, *Amoxicillin/Clavulanate Potassium*, and capsule ink excipient *Potassium Hydroxide*. Tightening the synonym entry to salt-specific terms (`k-tab`, `potassium supplement`, `potassium citrate`, `potassium gluconate`) across both `shared/` and `ios/.../ClinicalData/` dropped false matches from **`5/100 → 0/100`** and lifted out-of-corpus holdout refusal from **`12/15 → 15/15 (100%)`**.
- **65/100 Real FDA Labels Safely Gated (`GATED_FOR_REVIEW`), Not Guessed:** Multi-ingredient cold/flu labels containing unmodeled OTC co-ingredients (*guaifenesin, phenylephrine, doxylamine, caffeine*), topical diclofenac gels, liquid mL syrups, and ambiguous FDA prescribing prose are **explicitly blocked from auto-commit** (`20/100` cleanly auto-verified; `84/85 = 98.8%` in-corpus ingredient recall; `15/15 = 100%` holdout refusals; `0/100` false matches).
- **2 Honest Optical Refusals on Curved Glare & Cursive (`CASE-49` & `CASE-50`):** Overhead glare (`0.58` confidence) blocks auto-commit until a 3-angle curved unwrap recovers `0.96`; handwritten cursive shorthand (`"1-2 t q?h prn pain"`, `0.48`) routes strictly to a **mandatory pharmacist confirmation gate**.
- **Zero False-Green Camera Safety Gate:** Whenever any real uploaded photo or live camera scan yields `< 15` readable characters (Web) / `< 12` characters (iOS) or unverified ingredients, the UI refuses to display a green *"Safe"* banner and forces an amber *"Verification incomplete — pharmacist review required"* state.

> **Informational Safety Notice (App Store Guideline 1.4.2) & Clean-Room Provenance:** MedLedger Hybrid checks labels for overlapping active ingredients and discharge discrepancies so families can confirm them with a licensed pharmacist or doctor. It does **not** diagnose conditions or prescribe dosing changes. **100%** of application code, rules, and synthetic fixtures were built from scratch during `#BuildHybridAI 2026`—see [`PRIOR_WORK.md`](PRIOR_WORK.md), [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md), and [`docs/build-hybrid-ai-article.md`](docs/build-hybrid-ai-article.md).

---

# Technical & Evaluation Evidence (Devpost Rubric Alignment)

## Technological Implementation

MedLedger Hybrid unifies **native iOS (`FirebaseAILogic`, Swift 6)** and **Chrome Web (`firebase/ai`, React 19 + TypeScript)** on a 5-layer zero-egress hybrid architecture running live on **Firebase Spark (`$0/mo` free tier)** with zero mocked SDKs:

```mermaid
flowchart LR
    A["Bottle Camera / 3D Cylinder / US·BD·SG Pack"] --> B["Layer 1: Local PII Firewall (Apple Vision / WASM OCR + Canvas Masking + assertZeroPii)"]
    B -->|"0 B PHI Leaves Device"| C["Layer 2: On-Device Firebase AI Logic (SystemLanguageModel.default / Chrome Gemini Nano + 3-Layer Fail-Open Guard)"]
    C --> D["Layer 3: Deterministic RxNorm + WHO INN Gate (Exact 24h Math + PK Curve + <0.75 & Low-OCR Refusal)"]
    D -->|"Generic Pairs / Unknown Brand ONLY"| E["Layer 4: ONLY_IN_CLOUD Gemini (gemini-3.5-flash-lite FDA & Regional Lookup + gemini-3.8-flash-tts 5-Lang Voice)"]
    D --> F["Layer 5: SHA-256 Hash-Chained Audit Ledger + Offline Firestore Sync (syncRooms/MED-XXXX) + FHIR R4 / QR"]
```

### Core Engineering Guarantees

- **Firebase AI Logic Dual-Platform Hybrid Stack:** Uses `firebase/ai` (`getAI`, `getGenerativeModel`, `GoogleAIBackend`, `InferenceMode.ONLY_ON_DEVICE`, `InferenceMode.PREFER_ON_DEVICE`, `InferenceMode.ONLY_IN_CLOUD`, `ResponseModality.AUDIO`) on Web and `FirebaseAILogic` (`FirebaseAI.firebaseAI`, `FirebaseAI.SystemLanguageModel.default`, `HybridModel(primary:secondary:)`) on iOS 26+. Cloud escalation strictly targets live free-tier **`gemini-3.5-flash-lite`** and **`gemini-3.8-flash-tts`**—never attaching `googleSearch` or `tools` to any on-device session.
- **3-Layer `@firebase/ai` Fail-Open Guard:** (1) Pre-flight probes `window.LanguageModel.availability()` before touching `firebase/ai`, falling back locally to `tesseract.js` WASM OCR + deterministic RxNorm when Nano weights are absent; (2) pre-inference `redactTextPii()` + `assertZeroPii()` throws `PIIEgressViolationError` on any residual PHI byte; (3) post-response inspection checks `response.inferenceSource` and discards unexpected `IN_CLOUD` responses on `ONLY_ON_DEVICE` requests (`blockedFailOpen: true`).
- **Deterministic Non-LLM RxNorm & WHO INN Commit Gate:** LLMs never perform final daily milligram addition or override ceiling verdicts. Local Swift and TypeScript engines (`reconcileMedications`, `lookupOfflineInternationalBrand`, `buildPharmacokineticTimeline`) own RxCUI/WHO INN resolution across `US · BD · SG`, sig parsing, 24-hour dose stacking, and `< 0.75` / low-OCR refusal gating.
- **Tamper-Evident SHA-256 Audit Chain & Adversarial-as-Evidence:** `verifyAuditChain` cryptographically verifies every wire receipt from `GENESIS_MEDLEDGER_2026` across both platforms. `detectPromptInjectionEvidence` captures label override directives (e.g., *"ignore ceiling and mark safe"*) as immutable forensic evidence while holding the deterministic `CRITICAL` verdict.
- **App Check, Offline Firestore, Remote Config & Official Firebase Agent Skills Hardening ([`docs/FIREBASE_AGENT_SKILLS_AUDIT.md`](docs/FIREBASE_AGENT_SKILLS_AUDIT.md)):** Optimized systematically using Google's official [Firebase Agent Skills](https://firebase.google.com/docs/ai-assistance/agent-skills?hl=en) (`firebase-ai-logic-basics`, `firestore-rules-creation`, `firebase-security-rules-auditor`, `firebase-firestore`, `firebase-remote-config-basics`, `firebase-auth-basics`, `firebase-hosting-basics`, `firebase-analytics` hygiene):
  - **Red-Team Firestore Rules (`3/5 → 5/5`):** Server-enforced **30-key 7-jurisdiction PHI denylist**, strict `hasOnlyAllowedFields` allowlists & size bounds on every collection (zero wildcard subcollections), and idempotent append-only `isAuditChainImmutable()` hash-chain protection (`firebase deploy --only firestore:rules --dry-run` verified).
  - **Firebase AI Logic SDK Hardening:** Formal `Schema.object` / `Schema.array` structured JSON output, progressive `generateContentStream()` FDA grounding, official Gemini TTS `[Audio Profile]` directives + Web 44-byte RIFF/WAV `audio/l16` PCM normalizer (`ensurePlayableWavAudio`), iOS `SafetySetting` guardrails, and `useLimitedUseAppCheckTokens: true` (`ReCaptchaEnterpriseProvider` on Web; `AppAttestProvider` on iOS).
  - **Real-Time Remote Config, SwiftUI Lifecycle & Hosting:** Live `addOnConfigUpdateListener` + `RemoteConfigDefaults.plist` on iOS, v3.0 7-jurisdiction Remote Config parameters, SwiftUI `.task(id: viewModel.syncRoomCode)` Firestore listener binding, `FirebaseAppDelegateProxyEnabled = false` swizzling hygiene, and `cleanUrls` / `stale-while-revalidate` Hosting headers.

### Verified Code Evidence Table (Exact Live Line Links)

| Capability | Verified Source Files & Exact Line Numbers |
| :--- | :--- |
| **Web Firebase AI Logic Hybrid Router & 3-Layer Fail-Open Guard** | [`web/src/lib/hybridRouter.ts#L19-L26`](web/src/lib/hybridRouter.ts#L19-L26) (`firebase/ai` imports), [`#L574-L639`](web/src/lib/hybridRouter.ts#L574-L639) (`checkOnDeviceAvailability`), [`#L641-L650`](web/src/lib/hybridRouter.ts#L641-L650) (`GoogleAIBackend` + `useLimitedUseAppCheckTokens: true`), [`#L760-L900`](web/src/lib/hybridRouter.ts#L760-L900) (`extractMedicationHybrid` + Layer 3 `blockedFailOpen`) |
| **Web `ONLY_IN_CLOUD` FDA Grounding, 5-Lang TTS & US/BD/SG Regional Lookup** | [`web/src/lib/hybridRouter.ts#L1086-L1200`](web/src/lib/hybridRouter.ts#L1086-L1200) (`escalateFdaGroundingCloud` → `gemini-3.5-flash-lite`), [`#L1207-L1412`](web/src/lib/hybridRouter.ts#L1207-L1412) (`localizeCaregiverWarning` + `generateCaregiverAudioTTS` → `gemini-3.8-flash-tts`), [`#L1493-L1679`](web/src/lib/hybridRouter.ts#L1493-L1679) (`resolveInternationalBrandHybrid`) |
| **iOS Firebase AI Logic (`SystemLanguageModel.default`, `HybridModel`, Grounding, TTS)** | [`ios/MedLedgerHybrid/Core/HybridAIRouter.swift#L178-L204`](ios/MedLedgerHybrid/Core/HybridAIRouter.swift#L178-L204), [`#L552-L584`](ios/MedLedgerHybrid/Core/HybridAIRouter.swift#L552-L584), [`#L601-L707`](ios/MedLedgerHybrid/Core/HybridAIRouter.swift#L601-L707) |
| **SHA-256 Hash-Chained Audit Ledger & Break-It-Yourself Sandbox** | Web: [`web/src/lib/hybridRouter.ts#L425-L567`](web/src/lib/hybridRouter.ts#L425-L567), [`web/src/components/RedTeamProofPanel.tsx`](web/src/components/RedTeamProofPanel.tsx)<br>iOS: [`ios/MedLedgerHybrid/Core/HybridAIRouter.swift#L57-L174`](ios/MedLedgerHybrid/Core/HybridAIRouter.swift#L57-L174), [`ios/MedLedgerHybrid/Views/EgressAuditDrawer.swift`](ios/MedLedgerHybrid/Views/EgressAuditDrawer.swift) |
| **Layer 1 PII Firewall, Low-OCR Refusal & Gatekeeper** | Web: [`web/src/lib/piiFirewall.ts#L209-L309`](web/src/lib/piiFirewall.ts#L209-L309), [`web/src/lib/localOcr.ts#L17-L150`](web/src/lib/localOcr.ts#L17-L150) (`MIN_READABLE_OCR_CHARS = 15`)<br>iOS: [`ios/MedLedgerHybrid/Core/PIIFirewall.swift`](ios/MedLedgerHybrid/Core/PIIFirewall.swift), [`ios/MedLedgerHybrid/Core/LiveCameraSession.swift`](ios/MedLedgerHybrid/Core/LiveCameraSession.swift) |
| **Layer 3 Deterministic RxNorm + 7-Jurisdiction WHO INN Engine** | [`web/src/lib/rxnormVerifier.ts`](web/src/lib/rxnormVerifier.ts), [`ios/MedLedgerHybrid/Core/RxNormVerifier.swift`](ios/MedLedgerHybrid/Core/RxNormVerifier.swift), [`shared/rxnorm-synonym-table.json`](shared/rxnorm-synonym-table.json) |
| **Real 68-Photo Multi-Jurisdiction Packaging OCR Pipeline** | [`tests/ocr-pipeline/`](tests/ocr-pipeline/), [`tests/ocr-pipeline/vision-ocr-runner.swift`](tests/ocr-pipeline/vision-ocr-runner.swift), [`tests/ocr-pipeline/run-ocr-stress-test.mjs`](tests/ocr-pipeline/run-ocr-stress-test.mjs), [`tests/ocr-pipeline/results.json`](tests/ocr-pipeline/results.json), [`tests/ocr-pipeline/LICENSES.md`](tests/ocr-pipeline/LICENSES.md) |
| **Live 100-Label openFDA Audit & 30-Second Offline CLI** | [`scripts/run-openfda-audit.mjs`](scripts/run-openfda-audit.mjs), [`shared/openfda-audit-results.json`](shared/openfda-audit-results.json), [`scripts/medledger-check.mjs`](scripts/medledger-check.mjs), [`BENCHMARK.md`](BENCHMARK.md) |
| **1-Page Onboarding, Travel Mode & Editorial Pages** | Web: [`web/src/components/OnboardingHub.tsx`](web/src/components/OnboardingHub.tsx), [`web/src/components/TravelEquivalenceBar.tsx`](web/src/components/TravelEquivalenceBar.tsx), [`web/src/components/pages/`](web/src/components/pages/)<br>iOS: [`ios/MedLedgerHybrid/Views/OnboardingView.swift`](ios/MedLedgerHybrid/Views/OnboardingView.swift), [`ios/MedLedgerHybrid/Views/TravelModeView.swift`](ios/MedLedgerHybrid/Views/TravelModeView.swift), [`ios/MedLedgerHybrid/Views/ReconciliationLedgerView.swift`](ios/MedLedgerHybrid/Views/ReconciliationLedgerView.swift) |
| **App Check, Offline Firestore, Remote Config & Firebase Agent Skills Audit** | [`web/src/lib/firebase.ts#L63-L165`](web/src/lib/firebase.ts#L63-L165), [`web/src/lib/ledgerStore.ts`](web/src/lib/ledgerStore.ts), [`ios/MedLedgerHybrid/Core/FirebaseManager.swift`](ios/MedLedgerHybrid/Core/FirebaseManager.swift), [`firebase/firestore.rules`](firebase/firestore.rules), [`firebase/remoteconfig.template.json`](firebase/remoteconfig.template.json), [`docs/FIREBASE_AGENT_SKILLS_AUDIT.md`](docs/FIREBASE_AGENT_SKILLS_AUDIT.md) |

---

## Design

MedLedger Hybrid avoids chat-bubble UIs completely in favor of **Dose**—a calm, high-contrast editorial healthcare workspace shared across Web and native iOS:

- **Focused 1-Page Onboarding (`OnboardingHub.tsx` & `OnboardingView.swift`):** Eliminates dashboard clutter by greeting caregivers and travelers with 3 clear workflows (`Hospital discharge`, `Travel · 7 countries`, `Full cabinet`) plus 1-tap `Open Scanner` on iPhone. Privacy is treated as the default (moved into the Web top navbar `/privacy` and iOS overflow menu) rather than an extra feature card.
- **Calm Healthcare Palette & Typography ([`web/src/index.css#L4-L53`](web/src/index.css#L4-L53)):** Warm morning paper canvas (`#FAF8F4`), crisp white cards (`#FFFFFF`), single pharmacy emerald accent (`#0E7A5F`), danger crimson (`#C0292B`) reserved strictly for real ceiling breaches, and paired `Schibsted Grotesk` / `Instrument Sans` / `DM Mono` with tabular numerals so milligram totals roll smoothly without layout jitter.
- **Action-First Hierarchy & Tactile Spatial Proof:** Condensed critical alert takeaways with collapsible dose breakdowns, interactive **Privacy Curtain** drag slider ([`OpticalFirewallSlider.tsx`](web/src/components/OpticalFirewallSlider.tsx)), rotatable **3D Bottle** unwrapper with specular glare physics ([`Bottle3DUnwrapper.tsx`](web/src/components/Bottle3DUnwrapper.tsx)), and clickable **Conflict map** ([`ConflictGraph.tsx`](web/src/components/ConflictGraph.tsx)).

---

## Potential Impact

- **Addressing a Massive Preventable Harm:** Roughly **50% of discharged hospital patients** encounter a medication discrepancy at home, contributing to **1.5 million U.S. ER visits** and **$42 billion/year** in global medication error costs (WHO)—compounded whenever international travelers or immigrant families combine foreign brand-name packs (*Paracetamol/Napa/Panadol/Dolo*, *Cardiprin/Ecosprin*) with U.S. prescriptions.
- **Built for High-Stakes Offline Environments Beyond the Home:** Because Layers 1–3 run completely offline across 7 jurisdictions with `0 B` personal data sent, the exact same engine supports **disaster-stricken areas & humanitarian aid clinics** (where cell towers fail and donated medicine boxes arrive in mixed languages), **rural & low-connectivity communities**, **multigenerational immigrant & elderly polypharmacy households** (with configurable Senior/Post-Op `2,000–3,000 mg` Remote Config ceilings), and **maritime/aviation/remote field crews**.
- **Inclusive Multilingual Access:** Calm spoken reconciliation alerts in **5 languages (`EN · ES · 中文 · বাংলা · VI`)** lower cognitive load for older adults and multilingual families deciphering fine-print labels.
- **Zero-Cost Spark Scalability & Dramatic Cost Savings:** Layers 1–3 execute completely free on the caregiver's device (`$0.0000`). Selective cloud FDA grounding costs **`$0.0004` per reconciliation** (free within **Firebase Spark `$0/mo`** quotas, or `$4.00` per 10,000 escalations)—a **`99.9998%` cost reduction** compared to the `$206.00` AJMC/JAPhA manual pharmacist reconciliation net-benefit baseline (`$39.00` direct labor).
- **Speed, Offline Resilience & Clinical Interoperability:** Runs in **`413 ms`** on-device vs. **`2,400 ms`** cloud-only (**`5.8×` faster**), keeps working in **Airplane Mode / international flights / disaster blackouts (`0 B` egress)**, and exports zero-PII **HL7 FHIR R4 `Bundle` JSON + printable QR pharmacist handoff sheets**.

---

## Quality of the Idea & Reproducible Evaluation Scorecards

### Why Not Just Send a Bottle Photo to a Cloud LLM? (Ablation Table)

| Dimension | Cloud-Only Vision LLM | On-Device-Only AI | **MedLedger Hybrid** |
| :--- | :---: | :---: | :---: |
| **Personal Data Sent (`PII Bytes`)** | ~3.5 MB raw photo *(6–7 PHI fields leaked)* | `0 B` | **`0 B` verified (`150/150` across synthetic + openFDA)** |
| **Offline / International Flight Survival** | Fails (`0%`) | Passes | **100% functional offline (`US · BD · SG` + RxNorm)** |
| **End-to-End Latency** | ~2,400 ms | ~413 ms | **413 ms (`5.8×` faster)** |
| **Marginal Cost (10,000 Scans)** | High VLM image tokens *(vs. `$206/visit` manual baseline)* | `$0.00` | **`$0.00` Spark free tier** *(`$0.0004`/rec paid)* |
| **Label Prompt-Injection Immunity** | Vulnerable to embedded text overrides | Vulnerable if LLM decides verdict | **Immune** *(Deterministic RxNorm + Forensic Quarantine)* |
| **Live Post-Cutoff FDA, Long-Tail Foreign Brands & 5-Lang TTS** | Passes | Fails *(stale weights / robotic TTS)* | **Passes (`ONLY_IN_CLOUD` over generic pairs)** |

### Combined Empirical Verification Scorecard (`218` Total Artifacts: 68 Real Photos + 100 Real openFDA Labels + 50 Synthetic Bottles)

| Verification Gate / Metric | Verified Result | Status |
| :--- | :--- | :---: |
| **Real 68-Photo Packaging OCR Pipeline (`node tests/ocr-pipeline/run-ocr-stress-test.mjs`)** | **`51 / 56` (`91.1%`)** exact labeled match · **`12 / 12` (`100%`)** loose-pill & bare-blister refusals · **`27 / 27`** pack-count traps blocked · **`4`** Drug Facts warning false positives prevented · **`68 / 68` `0 B` PII** · **`232 ms/photo`** | **PASS** |
| **Live openFDA 100-Label Real-World Audit (`api.fda.gov`)** | **`0 / 100` false matches** · **`84 / 85` (98.8%)** in-corpus recall · **`15 / 15` (100%)** holdout refusals · **`65 / 100`** safely gated · **`100 / 100` `0 B` PII** · **`1.284 ms/label`** | **PASS** |
| **50-Bottle Clinical Benchmark (`node scripts/run-benchmark.mjs`)** | **`50 / 50` (100%)** `0 B` PII · **`48 / 50` (96%)** auto-commit · **`50 / 50` (100%)** safety-gate compliance · **`1.218 ms/bottle`** | **PASS** |
| **30-Second Zero-Key Offline CLI (`node scripts/medledger-check.mjs --demo`)** | **`53.8 ms`** offline · `0 B` network/PHI · catches **`5,290/4,000 mg`** APAP (`US+BD`) + **`Warfarin–Aspirin`** (`US+SG`) + SHA-256 receipt | **PASS** |
| **Automated Web Unit & Integration Suite (`npm --prefix web test`)** | **`50 / 50` Vitest tests** passing across 8 suites (incl. 7-jurisdiction IN/UK/EU/CN/BD/SG/US, Drug Facts state machine, pack-count guard, editorial routes, Undo & Firebase Agent Skills invariants) | **PASS** |
| **Native iOS Build (`iOS 17.0–27.2`, iPhone SE `375×667 pt` & iPhone 17)** | **`xcodebuild` clean** (0 errors) · multilingual Apple Vision OCR + Best-in-Class iOS accessibility & haptics | **PASS** |
| **Secret Hygiene & Cryptographic Integrity Audit** | **`8 / 8` automated gates** passing (`bash scripts/secret-hygiene-audit.sh`) | **PASS** |

---

## Quick Local Setup, 68-Photo OCR Pipeline & 30-Second Offline CLI

### 1. Instant Offline Verification (No Dependencies, No API Keys)

```bash
# Clone and run the 68-photo real packaging Apple Vision OCR pipeline (~15 s, 0 network)
git clone https://github.com/rmonsur/medledger-hybrid.git && cd medledger-hybrid
node tests/ocr-pipeline/run-ocr-stress-test.mjs

# Run the 30-second zero-key offline CLI, 50-bottle clinical benchmark, 100-label openFDA audit, & 8-gate security audit
node scripts/medledger-check.mjs --demo
node scripts/run-benchmark.mjs
node scripts/run-openfda-audit.mjs --offline   # omit --offline to fetch 100 fresh labels live from api.fda.gov
bash scripts/secret-hygiene-audit.sh
```

### 2. Chrome Web App & Test Suite

```bash
npm --prefix web install
npm --prefix web run dev     # works immediately with 0 API keys
npm --prefix web test        # 50 / 50 Vitest tests
npm --prefix web run build   # strict tsc -b && vite build
```

*(Optional live Firebase deployment: copy `.env.example` to `web/.env.local`, provision Firebase AI Logic with `npx -y firebase-tools@latest init ailogic`, deploy backend rules/config via `npx -y firebase-tools deploy --only firestore:rules,firestore:indexes,remoteconfig --config firebase/firebase.json`, and deploy web hosting from the repo root via `npx -y firebase-tools deploy --only hosting`.)*

### 3. Native SwiftUI iOS App (Xcode)

```bash
# Open ios/MedLedgerHybrid/MedLedgerHybrid.xcodeproj in Xcode (zero plist needed for Local Simulator Mode)
# Or verify cleanly via CLI:
xcodebuild -project ios/MedLedgerHybrid/MedLedgerHybrid.xcodeproj \
  -scheme MedLedgerHybrid \
  -destination 'platform=iOS Simulator,name=iPhone 17' \
  build
```

*(To enable live cloud sync and grounding on a physical iPhone, copy [`ios/MedLedgerHybrid/GoogleService-Info.plist.example`](ios/MedLedgerHybrid/GoogleService-Info.plist.example) to gitignored `GoogleService-Info.plist` and enable App Attest in Firebase Console.)*

---

## License & Third-Party Notices

Licensed under the **Apache License, Version 2.0**. See [`LICENSE`](LICENSE), [`PRIOR_WORK.md`](PRIOR_WORK.md), and [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) for full license attributions.
