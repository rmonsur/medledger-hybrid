# MedLedger Hybrid — Real Multi-Jurisdiction Packaging Image OCR Test Pipeline

> **Why should you believe a synthetic demo? You don't have to.**
> This self-contained, zero-network test suite runs MedLedger Hybrid's **exact production Apple Vision Neural OCR engine**, **Layer 1 7-Jurisdiction PII Firewall**, and **Layer 3 Deterministic RxNorm Engine** against **68 real photographs** of medicine bottles, cartons, foil blister strips, cold-medicine sachets, pharmacy shelves, and loose-pill safety holdouts across **US, UK, EU, India, China, Singapore & Bangladesh**—with zero API keys, zero cloud calls, and zero cherry-picking.

---

## Run It Offline in ~15 Seconds (Zero Internet, Zero API Keys)

```bash
# Requires macOS (Apple Vision framework + swiftc) & Node.js 20+
node tests/ocr-pipeline/run-ocr-stress-test.mjs
```

The script compiles [`vision-ocr-runner.swift`](vision-ocr-runner.swift) natively via `swiftc -O`, executes Apple Vision (`VNRecognizeTextRequest`, `.accurate`, EXIF-aware, Fast Bilingual Latin/EU + CJK Auto-Fallback) across all 68 local JPEGs in [`images/`](images/), injects jurisdiction-authentic synthetic PII headers (US SSN/MRN, UK NHS No, EU `+33`/DOB, India UHID/ABHA/`+91`, China `患者姓名/门诊号`/`+86`, Singapore NRIC, Bangladesh `+880`), runs our deterministic Layer 3 RxNorm verifier, and writes tamper-evident SHA-256 hashed results to [`results.json`](results.json) (synced to [`shared/packaging-stress-test-results.json`](../../shared/packaging-stress-test-results.json) and `web/public/packaging-stress-test-results.json`).

---

## Directory Contents

| File / Folder | Role |
| :--- | :--- |
| [`images/`](images/) | **68 real photographs** (50 CC-licensed Wikimedia Commons international packs + 18 U.S. Gov NIH DailyMed FDA SPL packaging labels), optimized to ≤1100 px JPEG for fast cloning. |
| [`corpus-manifest.json`](corpus-manifest.json) | Visually verified ground-truth expectations (`jurisdiction`, `formFactor`, `expectedIngredients`, `expectSafeRefusal`) for all 68 images. |
| [`vision-ocr-runner.swift`](vision-ocr-runner.swift) | Native Apple Vision OCR runner matching `ios/MedLedgerHybrid/Core/PIIFirewall.swift` (EXIF orientation + Fast Bilingual Latin/EU + CJK Auto-Fallback). |
| [`run-ocr-stress-test.mjs`](run-ocr-stress-test.mjs) | End-to-end offline stress-test harness executing OCR → Layer 1 PII Scrubbing → Layer 3 Deterministic RxNorm → SHA-256 Digest & Public Miss Log. |
| [`results.json`](results.json) | Complete machine-readable per-image OCR transcript excerpts, latencies, detected strengths, and candid miss reasons. |
| [`LICENSES.md`](LICENSES.md) | Complete per-image Wikimedia Commons & NIH DailyMed source URLs and CC/Public Domain attributions. |

---

## Pipeline Architecture

```mermaid
flowchart LR
    A["68 Real Packaging Photos (tests/ocr-pipeline/images/)"] --> B["Native Apple Vision OCR (EXIF-Aware + Fast Bilingual Latin/EU & CJK)"]
    B --> C["Layer 1: 7-Jurisdiction PII Firewall (0 B Residual PII Verified)"]
    C --> D["Layer 3: 21 CFR 201.66 Drug Facts State Machine + Pack-Count Guard + RxNorm"]
    D --> E["Verified JSON + SHA-256 Digest + Candid Public Miss Log"]
```

---

## Verified Empirical Results (`N = 68` Real Photographs)

- **Audit SHA-256 Digest:** `cbeb68590997ef076fa7bf74fc46de8a8195cd7627fa0bd899488f2c3d2e1b1e`
- **Average Apple Vision OCR Latency:** **`232 ms / real photo`**

| Metric | Verified Result | Engineering Meaning |
| :--- | :--- | :--- |
| **Labeled Packaging Exact Ingredient Match** | **`51 / 56` (`91.1%`)** | Full active-ingredient recovery across bottles, cartons, blisters, sachets, FDA SPLs & shelves with **0 cross-drug warning false positives**. |
| **Loose-Pill & Unlabeled-Blister Safety Refusal** | **`12 / 12` (`100.0%`)** | Every bare pill (`72M`, `IP465`, `I-2`, `P`, `8 HOUR`), loose capsule, and unlabeled blister front is refused for human review—**zero hallucinated doses**. |
| **7-Jurisdiction PII Firewall (`0 B` Leaked)** | **`68 / 68` (`100.0%`)** | Zero residual bytes across US SSN/MRN, UK NHS#, EU `+33`/DOB, India UHID/ABHA/`+91`, China `患者姓名/门诊号`/`+86`, SG NRIC & BD `+880`. |
| **Real Pack-Count vs. Per-Dose Traps Blocked** | **`27 / 27` (`100.0%`)** | Never confuses `"1000 Tablets"`, `"200 TABLETS"`, `"105 tabletter"`, `"84 Film Coated Tablets"`, `"60 tabletek"`, or `"28 Capsules"` with a single dose. |
| **FDA Drug Facts Cross-Drug False Positives Prevented** | **`4` blocked (`0` leaked)** | 21 CFR 201.66 section state machine strips `Warnings` (`warfarin`, `aspirin`, `ibuprofen`, `naproxen`) & `Inactive ingredients` (`potassium citrate`). |
| **All Genuine Misses Safely Gated** | **`5 / 5` (`100.0%`)** | `allMissesSafelyGatedForHumanReview: true` — zero silent false-green passes. |

### Breakdown by Packaging Form Factor

| Packaging Form Factor | Images | Exact Match | Safely Refused (Holdouts) | Candid Misses (Gated) |
| :--- | ---: | ---: | ---: | ---: |
| Official FDA SPL Packaging Labels (`fda_spl_label`) | 18 | 17 | 0 | 1 |
| Retail Cartons / Boxes (`box`) | 17 | 16 | 0 | 1 |
| Pill Bottles (`bottle`) | 9 | 8 | 0 | 1 |
| Printed Blister Strips (`blister`) | 7 | 6 | 0 | 1 |
| Cold-Medicine Sachet Boxes (`sachet_box`) | 2 | 2 | 0 | 0 |
| Pharmacy Shelves (`shelf`) | 3 | 2 | 0 | 1 |
| Loose Pills / Caplets (`loose_pills`) | 6 | — | **6 / 6 (100%)** | 0 |
| Unlabeled Clear Blister Fronts (`unlabeled_blister`) | 5 | — | **5 / 5 (100%)** | 0 |
| Loose Capsules (`loose_capsules`) | 1 | — | **1 / 1 (100%)** | 0 |

### Breakdown by Jurisdiction

| Jurisdiction | Images | Labeled Passed | Holdouts Refused | Candid Misses (Gated) |
| :--- | ---: | ---: | ---: | ---: |
| **US** (`NIH DailyMed + Wikimedia`) | 29 | 22 | 6 | 1 |
| **EU** (`FR · DE · ES · PL · FI · SK · NO`) | 23 | 16 | 5 | 2 |
| **UK** (`MHRA / NHS / OTC`) | 6 | 5 | 1 | 0 |
| **SG / SEA Corridor** (`Panadol · Diabetmin · Biogesic`) | 5 | 4 | 0 | 1 |
| **CN** (`泰诺 650 · 999感冒灵 · 格华止`) | 4 | 3 | 0 | 1 |
| **IN** (`Howrah Aceclofenac+Paracetamol metallic foil`) | 1 | 1 | 0 | 0 |

---

## 3 Real Production Bugs Caught & Fixed by This Pipeline

1. **FDA Drug Facts Cross-Drug Warning False Positives (`3` real FDA cartons → `0`):** Real NIH DailyMed cartons for **Acetaminophen**, **Ibuprofen**, and **Aspirin** print `"Ask a doctor before use if you are taking the blood thinning drug warfarin"`, `"Allergy alert ... aspirin"`, and `"Inactive ingredients: potassium citrate"`. Line-by-line regex missed multi-line wrapped warning text (`warfarin` alone on Line 3!). Implementing a deterministic **21 CFR 201.66 Drug Facts Section State Machine** across Web (`rxnormVerifier.ts`), iOS (`RxNormVerifier.swift`), and this pipeline eliminated **100%** of cross-drug warning false positives (`4/4` prevented).
2. **Apple Vision `automaticallyDetectsLanguage = true` 65-Second Freeze vs. Chinese Script Drop:** Enabling `automaticallyDetectsLanguage = true` caused 30–65 second MobileAsset stalls on Nordic/UK boxes (`65,018 ms` on a single photo!), while disabling it with `en-US` primary dropped Chinese Hanzi on `泰诺` and `999感冒灵`. Implementing **Fast Bilingual Auto-Fallback** (Pass 1 Latin/EU `~150 ms` → automatic Pass 2 `zh-Hans`/`zh-Hant` `~220 ms` when confidence `< 0.60` or symbol noise spikes) dropped average latency to **`232 ms`** while reading **72 lines** of real Chinese `999感冒灵颗粒` (`对乙酰氨基酚 0.2g`, `一日3次`) and **116 lines** of `泰诺`!
3. **European Pharmacopoeia Latin & Regional Spellings:** Real European bottles print `paracetamolum`, `tramadoli hydrochloridum`, `acidum acetylsalicylicum`, `warfarinnatrium` (`Waran`), `amlodipin`, `atorvastatinum`, `metformini`, `Panacod/Codaxol`, `Diabetmin`, `Biogesic`, and Indian `Neorelax MR` (`Aceclofenac IP + Paracetamol IP`). Syncing these into `shared/rxnorm-synonym-table.json` unlocked real multi-country bottles offline.

---

## Candid Public Miss Log (`5 / 56` Labeled Photos — 100% Safely Gated)

Every genuine miss on real photographs is disclosed publicly—never hidden or cherry-picked:

| Image ID | Region / Form | Real Cause Observed in Apple Vision OCR | Safety Gate |
| :--- | :--- | :--- | :---: |
| `sg-panadol-closeup-blister` | `SG / blister` | Macro angled photo of blue `"Panadol"` ink printed on white caplets under curved glossy plastic with heavy shallow-DOF bokeh (`0` chars read). *Mitigation: instruct user to flip blister to matte printed foil back.* | **GATED** |
| `dailymed-naproxen-8edec8d1` | `US / fda_spl_label` | Tiny `315×752 px` unfolded die-cut carton artwork with 180° inverted ~5 px text (`"38000050 T"` only). | **GATED** |
| `eu-aspirin-bottle` | `EU / bottle` | Antique curved German glass bottle serif typeface misread as `"ASPIRING"` (1-letter serif hallucination). | **GATED** |
| `eu-atoris-box` | `EU / box` | Cyrillic Russian-market box (`"20 мГ АториС ... Аторвастатин"`) intentionally outside our 7-jurisdiction Latin/CJK/Indic offline dictionary. | **GATED** |
| `cn-999-shelf` | `CN / shelf` | Wide multi-product pharmacy shelf photo: Vision accurately read `奥美拉唑肠溶胶囊` (Omeprazole) & herbal `999 小柴胡颗粒` (no paracetamol), illustrating why scanning individual packs beats whole-shelf photos. | **GATED** |
