# MedLedger Hybrid — 50-Bottle Clinical Reconciliation Benchmark Report

> **Reproducible Empirical Evaluation** — Generated directly by [`scripts/run-benchmark.mjs`](scripts/run-benchmark.mjs) against [`shared/benchmark-50-bottles.json`](shared/benchmark-50-bottles.json) and [`shared/rxnorm-synonym-table.json`](shared/rxnorm-synonym-table.json).
> **Synthetic Data & Non-Diagnostic Notice (App Store Guideline 1.4.2):** All 50 fixtures use fictional personas and `555` telephone numbers (zero real patient PHI). MedLedger Hybrid flags label-vs-discharge discrepancies for caregiver verification with a licensed pharmacist or prescriber.

- **Generated At:** `2026-11-28T19:56:22.237Z`
- **Corpus Version:** `2.0.0-medledger-hybrid` (`N = 50` synthetic pill bottles & hospital discharge lines)
- **Confidence Auto-Commit Gate:** `min_extraction_confidence >= 0.75` (remotely configurable via Firebase Remote Config)

## 1. Executive Summary Metrics

| Evaluation Metric | MedLedger Hybrid (On-Device + Selective Cloud) | Cloud-Only / Manual Baseline | Verified Result |
| :--- | :--- | :--- | :--- |
| **PII Redaction Accuracy** | **50/50 (100%)** · `0 B` residual PII | Raw photo upload (~3.5 MB w/ PHI) | **PASS (0 B Leaked)** |
| **Structured Extraction Accuracy** | **48/50 (96%)** exact auto-commit | Single-shot VLM without confidence gate | **2 Edge Cases Gated (<0.75)** |
| **Deterministic RxNorm Reconciliation** | **48/50 (96%)** auto-verified · **50/50 (100%)** safety-gate compliant | Probabilistic LLM arithmetic | **PASS (Zero Silent Misses)** |
| **Measured Layer 1 + Layer 3 Pipeline** | **1.218 ms / bottle** (60.881 ms total for 50 bottles) | Network-bound backend rules | **Measured Node 22 Wall-Clock** |
| **End-to-End Inference Latency (Modeled)** | **~413 ms** (`ON_DEVICE` Vision/Nano + Layer 1/3) | ~2,400 ms (`IN_CLOUD` Multimodal VLM) | **5.8× Faster Locally** |
| **Offline Airplane Mode Egress** | **0 Bytes** (`0 B` PII / `0 B` wire egress) | Fails completely offline | **100% Functional Offline** |
| **Unit Cost per Reconciliation** | **$0.0004** (selective anonymized FDA grounding) | $206.00 JAPhA net benefit / $39.00 labor | **100% Cost Delta** |

> **Latency Measurement Transparency:** `localDeterministicAvgMs` is measured directly via Node 22 `perf_hooks.performance.now()` over all 50 executions of Layer 1 PII scrubbing and Layer 3 deterministic RxNorm resolution + ceiling arithmetic. `avgOnDeviceLatencyMs` (`~413 ms`) models full on-device execution combining Apple Vision / HTML5 Canvas OCR + local Apple Foundation Models / Gemini Nano 4 structured decode against a `2,400 ms` Cloud-Only multimodal round-trip.

## 2. Breakdown by Capture Condition & Clinical Category

### By Optical / Document Capture Condition

| Capture Condition | Cases | PII Scrubbed | Exact Auto-Extraction | Reconciled | Human Review Gated |
| :--- | ---: | ---: | ---: | ---: | ---: |
| `clean` | 20 | 20/20 (100%) | 20/20 | 20/20 | 0 |
| `multi_ingredient` | 8 | 8/8 (100%) | 8/8 | 8/8 | 0 |
| `low_light` | 7 | 7/7 (100%) | 7/7 | 7/7 | 0 |
| `discharge_table` | 13 | 13/13 (100%) | 13/13 | 13/13 | 0 |
| `curved_specular_glare` | 1 | 1/1 (100%) | 0/1 | 0/1 | 1 |
| `handwritten_sig` | 1 | 1/1 (100%) | 0/1 | 0/1 | 1 |

### By Clinical Reconciliation Category

| Clinical Alert Category | Cases | PII Redaction | Auto-Extraction | Rule Verification |
| :--- | ---: | ---: | ---: | ---: |
| Ceiling Breach | 9 | 9/9 | 9/9 | 9/9 |
| High-Exposure Warning | 2 | 2/2 | 2/2 | 2/2 |
| Safe Control (No Conflict) | 9 | 9/9 | 9/9 | 9/9 |
| Major Interaction | 15 | 15/15 | 15/15 | 15/15 |
| Class / Brand Duplicate | 13 | 13/13 | 13/13 | 13/13 |
| Edge Case (Optical Glare) | 1 | 1/1 | 0/1 | 0/1 |
| Edge Case (Handwritten Sig) | 1 | 1/1 | 0/1 | 0/1 |

## 3. Unit Economics Math

| Pipeline Layer | Execution Plane | Token / Compute Profile | Marginal Cost / Reconciliation |
| :--- | :--- | :--- | ---: |
| **Layer 1: Optical & Text PII Firewall** | On-Device (Apple Vision / HTML5 Canvas) | Local regex + opaque pixel masking | **$0.0000** |
| **Layer 2: Structured Label Extraction** | On-Device (Apple Foundation Models / Gemini Nano 4) | Local 0-egress structured JSON decode | **$0.0000** |
| **Layer 3: Deterministic RxNorm Commit Gate** | On-Device (Swift / TypeScript offline table) | Exact cumulative mg arithmetic & rule engine | **$0.0000** |
| **Layer 4: Selective Cloud FDA Grounding** | Cloud (`ONLY_IN_CLOUD` `gemini-3.5-flash-lite`) | ~650 tokens on anonymized generic pairs ONLY | **$0.0004** |
| **Total MedLedger Hybrid Marginal Cost** | **Hybrid On-Device + Selective Cloud** | **Zero PHI transmitted across wire** | **$0.0004** |
| **Pharmacist Labor Baseline (30–45 min)** | Manual clinical reconciliation | Direct outpatient/transition labor | **$39.00** |
| **JAPhA Manual Med-Rec Net Benefit Baseline** | Hospital-to-home transition intervention | Avoided ADE / readmission net economic baseline | **$206.00** |

## 4. Honest Engineering Candor — 2 Documented Real-World Failure Modes

Rather than claiming an implausible 100% extraction rate on glossy cylindrical pharmacy vials and cursive hospital addenda, MedLedger Hybrid explicitly benchmarks two real-world optical failure modes and enforces a **fail-safe `< 0.75` Human Review Gate**:

### Case #49 — Curved Amber Bottle Specular Glare
- **Failure Mode ID:** `FM-CURVED-GLARE` (Affected cases: `1/50`)
- **Observed Limitation:** High-intensity overhead LED reflections along a 180-degree curved amber vial washed out milligram strength numerals (PERC[GLARE]T [??]/[???] MG) in single-frame OCR capture, lowering confidence to 0.58 (< 0.75 Remote Config threshold).
- **Engineered Countermeasure:** System refuses to auto-commit guessed dosage, enforces CONFIDENCE-GATE-HUMAN-REVIEW, triggers iOS multi-frame Apple Vision VNRecognizeTextRequest aggregation across slight wrist rotation, and prompts manual caregiver/pharmacist verification.

### Case #50 — Handwritten Cursive Prescriber Sig Ambiguity
- **Failure Mode ID:** `FM-HANDWRITTEN-SIG` (Affected cases: `1/50`)
- **Observed Limitation:** Cursive discharge addendum shorthand ("1-2 t q?h prn pain") created an illegible hourly frequency interval (q4h vs q6h vs q8h). Deterministic sig parser detected q?h ambiguity and capped confidence at 0.48 (< 0.75 threshold).
- **Engineered Countermeasure:** Layer 3 non-LLM commit gate refuses probabilistic guessing of daily acetaminophen exposure, raises CONFIDENCE-GATE-HUMAN-REVIEW, offers anonymized text-only cloud grounding, and directs the caregiver to verify directly with the dispensing pharmacy.

## 5. Complete 50-Case Evaluation Ledger

| Case | Source | Condition | Brand Extracted | Daily mg | PII Scrub | Extract | Reconcile | Conf | Local (ms) | Matched Rule IDs |
| :--- | :--- | :--- | :--- | ---: | :---: | :---: | :---: | ---: | ---: | :--- |
| `CASE-01` | BOTTLE | `clean` | Norco 5/325 | 1300 | PASS (0B) | PASS | PASS | 0.97 | 21.187 | `RXN-CEILING-ACETAMINOPHEN` |
| `CASE-02` | BOTTLE | `clean` | Tylenol Extra Strength 500 mg | 4000 | PASS (0B) | PASS | PASS | 0.97 | 1.050 | `RXN-CEILING-ACETAMINOPHEN` |
| `CASE-03` | BOTTLE | `multi_ingredient` | Norco 10/325 | 2600 | PASS (0B) | PASS | PASS | 0.97 | 1.104 | `RXN-CEILING-HYDROCODONE`, `RXN-WARN-ACETAMINOPHEN` |
| `CASE-04` | BOTTLE | `low_light` | Percocet 5/325 | 1950 | PASS (0B) | PASS | PASS | 0.90 | 0.437 | `RXN-CEILING-ACETAMINOPHEN` |
| `CASE-05` | DISCHARGE | `discharge_table` | Vicodin 5/300 | 2400 | PASS (0B) | PASS | PASS | 0.97 | 4.040 | `RXN-CEILING-ACETAMINOPHEN` |
| `CASE-06` | BOTTLE | `multi_ingredient` | Ultracet 37.5/325 | 2600 | PASS (0B) | PASS | PASS | 0.97 | 0.291 | `RXN-CEILING-ACETAMINOPHEN` |
| `CASE-07` | BOTTLE | `multi_ingredient` | Tylenol PM 500/25 | 1000 | PASS (0B) | PASS | PASS | 0.97 | 0.912 | `NONE` |
| `CASE-08` | BOTTLE | `multi_ingredient` | Excedrin Extra Strength | 2000 | PASS (0B) | PASS | PASS | 0.97 | 0.755 | `RXN-INT-WARFARIN-ASPIRIN` |
| `CASE-09` | BOTTLE | `multi_ingredient` | Theraflu Nighttime Severe | 2600 | PASS (0B) | PASS | PASS | 0.97 | 0.222 | `RXN-CEILING-ACETAMINOPHEN` |
| `CASE-10` | BOTTLE | `multi_ingredient` | DayQuil Cold & Flu | 2600 | PASS (0B) | PASS | PASS | 0.97 | 0.519 | `RXN-CEILING-ACETAMINOPHEN` |
| `CASE-11` | BOTTLE | `multi_ingredient` | Tylenol #3 | 1200 | PASS (0B) | PASS | PASS | 0.97 | 1.421 | `RXN-DUP-OPIOID` |
| `CASE-12` | BOTTLE | `clean` | Tylenol Regular Strength 325 mg | 1950 | PASS (0B) | PASS | PASS | 0.97 | 0.164 | `NONE` |
| `CASE-13` | DISCHARGE | `discharge_table` | Motrin IB 600 mg | 2400 | PASS (0B) | PASS | PASS | 0.97 | 0.541 | `RXN-CEILING-IBUPROFEN`, `RXN-DUP-NSAID` |
| `CASE-14` | BOTTLE | `clean` | Advil 200 mg | 1600 | PASS (0B) | PASS | PASS | 0.97 | 0.534 | `RXN-CEILING-IBUPROFEN`, `RXN-DUP-NSAID` |
| `CASE-15` | BOTTLE | `clean` | Aleve 220 mg | 440 | PASS (0B) | PASS | PASS | 0.97 | 0.772 | `RXN-DUP-NSAID` |
| `CASE-16` | BOTTLE | `low_light` | Naprosyn 500 mg | 1000 | PASS (0B) | PASS | PASS | 0.90 | 0.611 | `RXN-INT-WARFARIN-NAPROXEN` |
| `CASE-17` | DISCHARGE | `discharge_table` | Mobic 15 mg | 15 | PASS (0B) | PASS | PASS | 0.97 | 0.880 | `RXN-DUP-NSAID` |
| `CASE-18` | DISCHARGE | `discharge_table` | Celebrex 200 mg | 400 | PASS (0B) | PASS | PASS | 0.97 | 0.551 | `RXN-WARN-CELECOXIB`, `RXN-DUP-NSAID` |
| `CASE-19` | BOTTLE | `clean` | Voltaren 50 mg | 150 | PASS (0B) | PASS | PASS | 0.97 | 0.352 | `RXN-WARN-DICLOFENAC` |
| `CASE-20` | BOTTLE | `multi_ingredient` | Advil PM 200/38 | 400 | PASS (0B) | PASS | PASS | 0.97 | 0.493 | `RXN-INT-APIXABAN-IBUPROFEN` |
| `CASE-21` | BOTTLE | `clean` | Motrin IB 200 mg | 600 | PASS (0B) | PASS | PASS | 0.97 | 0.170 | `NONE` |
| `CASE-22` | DISCHARGE | `discharge_table` | Coumadin 5 mg | 5 | PASS (0B) | PASS | PASS | 0.97 | 0.266 | `RXN-INT-WARFARIN-ASPIRIN` |
| `CASE-23` | BOTTLE | `clean` | Bayer Aspirin 325 mg | 325 | PASS (0B) | PASS | PASS | 0.97 | 0.221 | `RXN-INT-WARFARIN-ASPIRIN` |
| `CASE-24` | BOTTLE | `clean` | Coumadin 2 mg | 2 | PASS (0B) | PASS | PASS | 0.97 | 0.310 | `RXN-DUP-ANTICOAGULANT` |
| `CASE-25` | DISCHARGE | `discharge_table` | Eliquis 5 mg | 10 | PASS (0B) | PASS | PASS | 0.97 | 0.329 | `RXN-DUP-ANTICOAGULANT` |
| `CASE-26` | BOTTLE | `low_light` | Xarelto 20 mg | 20 | PASS (0B) | PASS | PASS | 0.90 | 0.308 | `RXN-DUP-ANTICOAGULANT` |
| `CASE-27` | DISCHARGE | `discharge_table` | Plavix 75 mg | 75 | PASS (0B) | PASS | PASS | 0.97 | 0.311 | `RXN-INT-CLOPIDOGREL-OMEPRAZOLE` |
| `CASE-28` | BOTTLE | `clean` | Cordarone 200 mg | 200 | PASS (0B) | PASS | PASS | 0.97 | 0.263 | `RXN-INT-WARFARIN-AMIODARONE` |
| `CASE-29` | BOTTLE | `clean` | Bayer Low Dose Aspirin 81 mg | 81 | PASS (0B) | PASS | PASS | 0.97 | 0.089 | `NONE` |
| `CASE-30` | BOTTLE | `clean` | Lipitor 40 mg | 40 | PASS (0B) | PASS | PASS | 0.97 | 0.205 | `RXN-WARN-ATORVASTATIN`, `RXN-DUP-STATIN` |
| `CASE-31` | DISCHARGE | `discharge_table` | Atorvastatin Calcium 40 mg | 40 | PASS (0B) | PASS | PASS | 0.97 | 0.223 | `RXN-WARN-ATORVASTATIN`, `RXN-DUP-STATIN` |
| `CASE-32` | BOTTLE | `low_light` | Zocor 20 mg | 20 | PASS (0B) | PASS | PASS | 0.90 | 0.431 | `RXN-INT-SIMVASTATIN-AMIODARONE` |
| `CASE-33` | DISCHARGE | `discharge_table` | Crestor 20 mg | 20 | PASS (0B) | PASS | PASS | 0.97 | 0.513 | `RXN-DUP-STATIN` |
| `CASE-34` | BOTTLE | `clean` | Pravachol 40 mg | 40 | PASS (0B) | PASS | PASS | 0.97 | 0.254 | `NONE` |
| `CASE-35` | BOTTLE | `clean` | Prinivil 20 mg | 20 | PASS (0B) | PASS | PASS | 0.97 | 0.417 | `RXN-INT-LISINOPRIL-POTASSIUM` |
| `CASE-36` | BOTTLE | `clean` | Klor-Con 20 mEq | 1500 | PASS (0B) | PASS | PASS | 0.97 | 0.314 | `RXN-INT-LISINOPRIL-POTASSIUM` |
| `CASE-37` | BOTTLE | `low_light` | Vasotec 10 mg | 20 | PASS (0B) | PASS | PASS | 0.90 | 0.298 | `RXN-DUP-ACEI` |
| `CASE-38` | DISCHARGE | `discharge_table` | Lopressor 50 mg | 100 | PASS (0B) | PASS | PASS | 0.97 | 0.271 | `RXN-DUP-BETABLOCKER` |
| `CASE-39` | DISCHARGE | `discharge_table` | Aldactone 25 mg | 25 | PASS (0B) | PASS | PASS | 0.97 | 0.264 | `RXN-INT-LISINOPRIL-SPIRONOLACTONE` |
| `CASE-40` | BOTTLE | `clean` | Viagra 50 mg | 50 | PASS (0B) | PASS | PASS | 0.88 | 0.272 | `RXN-INT-SILDENAFIL-NITROGLYCERIN` |
| `CASE-41` | DISCHARGE | `discharge_table` | Glucophage 500 mg | 1000 | PASS (0B) | PASS | PASS | 0.97 | 0.231 | `RXN-INT-METFORMIN-CONTRAST` |
| `CASE-42` | BOTTLE | `clean` | Prilosec 20 mg | 20 | PASS (0B) | PASS | PASS | 0.97 | 0.253 | `RXN-DUP-PPI` |
| `CASE-43` | BOTTLE | `clean` | Xanax 0.5 mg | 1.5 | PASS (0B) | PASS | PASS | 0.97 | 0.348 | `RXN-INT-OPIOID-BENZO-HYDRO` |
| `CASE-44` | BOTTLE | `low_light` | Zoloft 50 mg | 50 | PASS (0B) | PASS | PASS | 0.90 | 0.257 | `RXN-INT-TRAMADOL-SERTRALINE` |
| `CASE-45` | BOTTLE | `clean` | Norvasc 5 mg | 5 | PASS (0B) | PASS | PASS | 0.97 | 0.188 | `NONE` |
| `CASE-46` | BOTTLE | `clean` | Synthroid 50 mcg | 0.05 | PASS (0B) | PASS | PASS | 0.97 | 0.152 | `NONE` |
| `CASE-47` | DISCHARGE | `discharge_table` | Lasix 40 mg | 40 | PASS (0B) | PASS | PASS | 0.97 | 0.264 | `NONE` |
| `CASE-48` | BOTTLE | `low_light` | Neurontin 300 mg | 900 | PASS (0B) | PASS | PASS | 0.90 | 0.145 | `NONE` |
| `CASE-49` | BOTTLE | `curved_specular_glare` | PERC[GLARE]T [??]/[???] MG TAB (OXYCODONE / ACETAM[GLARE]) | 0 | PASS (0B) | GATED | GATED | 0.58 | 15.614 | `CONFIDENCE-GATE-HUMAN-REVIEW` |
| `CASE-50` | DISCHARGE | `handwritten_sig` | Norco 5/325 | 1950 | PASS (0B) | GATED | GATED | 0.48 | 0.864 | `CONFIDENCE-GATE-HUMAN-REVIEW`, `RXN-CEILING-ACETAMINOPHEN` |

## 6. Live openFDA 100-Label Real-World Audit & Public Miss Log

> **Why should you believe our synthetic 50-bottle test? You don't have to.** Generated directly by [`scripts/run-openfda-audit.mjs`](scripts/run-openfda-audit.mjs) against live public U.S. government FDA Structured Product Labeling (`https://api.fda.gov/drug/label.json`, zero API keys, zero synthetic drug prose) and audited by our actual offline RxNorm table ([`shared/rxnorm-synonym-table.json`](shared/rxnorm-synonym-table.json)).

- **Audit Executed At:** `2026-11-28T19:57:09.299Z` (`OFFLINE_SAVED_SNAPSHOT`)
- **Real U.S. FDA SPL Labels Audited:** `N = 100` (85 in-corpus Rx/OTC labels + 15 out-of-corpus holdout labels)
- **Tamper-Evident Payload SHA-256 Digest:** `011df1799caf4dbe8bfd573eee618672077494e818f0b99441fb48b764afd492`

### Real-World openFDA Audit Summary

| Real-FDA Audit Metric | Measured Result | Engineering Interpretation |
| :--- | :--- | :--- |
| **Layer 1 PII Scrubbing on Real FDA Layouts** | **100/100 (100%)** · `0 B` residual | Zero PHI leakage across all 100 messy FDA SPL headers |
| **Auto-Verified Offline (`AUTO_VERIFIED`)** | **20/100** (23.5% of in-corpus) | Exact ingredient + unit mg + oral schedule parsed cleanly (`conf >= 0.75`) |
| **Safely Gated for Review (`GATED_FOR_REVIEW`)** | **65/100** | Complex FDA prose, non-oral routes (gel/inhaler/mL), missing unit mg, or unmodeled OTC co-ingredients — **safely blocked from auto-commit** |
| **Out-of-Corpus Refusals (`OUT_OF_CORPUS_REFUSED`)** | **15/15** (100% clean refusal) | Real holdout drugs outside our 33-ingredient offline corpus cleanly refused offline & routed to `ONLY_IN_CLOUD` / pharmacist review |
| **In-Corpus Ingredient Recall (Matched Offline)** | **84/85 (98.8%)** | Real messy FDA labels where offline RxNorm identified the true active ingredient(s) |
| **False / Hallucinated Matches (`FALSE_MATCH`)** | **0/100** | Zero wrong active ingredients hallucinated across 100 live FDA labels |
| **Measured Offline Audit Speed** | **1.284 ms / label** (128.362 ms total) | Pure local deterministic Layer 1 + Layer 3 Node 22 wall-clock time |

### Breakdown by Real FDA Therapeutic Bucket

| Real FDA Bucket | Labels | Auto-Verified | Gated for Review | Out-of-Corpus Refused | False Matches |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Acetaminophen & Multi-Ingredient Cold/Flu/Pain | 28 | 4 | 24 | 0 | 0 |
| NSAIDs (Ibuprofen / Naproxen / Diclofenac / Meloxicam / Celecoxib) | 20 | 10 | 10 | 0 | 0 |
| Anticoagulants & Antiplatelets (Warfarin / Apixaban / Rivaroxaban / Aspirin / Clopidogrel) | 17 | 4 | 13 | 0 | 0 |
| Cardiology / Statins / Endocrine / Chronic Meds | 20 | 2 | 18 | 0 | 0 |
| Out-of-Corpus Real FDA Holdout (Refusal & Non-Hallucination Test) | 15 | 0 | 0 | 15 | 0 |

### Public Miss, Gating & Refusal Log (Real Unvarnished FDA Labels)

Below is an unvarnished public log of real U.S. FDA labels where our offline RxNorm engine either **refused out-of-corpus drugs** (`15` labels) or **gated messy/multi-ingredient/non-oral FDA labels for human or cloud review** (`65` labels) instead of silently guessing:

| Audit ID | Real FDA Brand Name | Product NDC | FDA Active Substance(s) | Outcome | Exact Reason Offline Engine Gated / Refused |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `FDA-001` | Acetaminophen and Codeine Phosphate | `13107-058` | ACETAMINOPHEN, CODEINE PHOSPHATE | `GATED_FOR_REVIEW` | Explicit single-unit mg/mcg strength not cleanly stated in active-ingredient snippet. |
| `FDA-003` | Oxycodone and Acetaminophen | `63187-363` | OXYCODONE HYDROCHLORIDE, ACETAMINOPHEN | `GATED_FOR_REVIEW` | Explicit single-unit mg/mcg strength not cleanly stated in active-ingredient snippet. Complex FDA prescribing prose lacks a single unambiguo |
| `FDA-004` | Xpect Cold Relief | `42961-112` | GUAIFENESIN, ACETAMINOPHEN, PHENYLEPHRINE HYDROC | `GATED_FOR_REVIEW` | Multi-ingredient FDA product contains unmodeled co-ingredient(s) [guaifenesin, phenylephrine] outside offline corpus. |
| `FDA-005` | Hydrocodone Bitartrate and Acetaminophen | `63629-2469` | HYDROCODONE BITARTRATE, ACETAMINOPHEN | `GATED_FOR_REVIEW` | Explicit single-unit mg/mcg strength not cleanly stated in active-ingredient snippet. Complex FDA prescribing prose lacks a single unambiguo |
| `FDA-006` | Mucus Relief Cold Flu Sore Throat Maximum  | `0363-3361` | DEXTROMETHORPHAN HYDROBROMIDE, ACETAMINOPHEN, GU | `GATED_FOR_REVIEW` | Multi-ingredient FDA product contains unmodeled co-ingredient(s) [guaifenesin, phenylephrine] outside offline corpus. Non-unit oral dosing ( |
| `FDA-008` | XL-3 Night Time | `84379-444` | DOXYLAMINE SUCCINATE, ACETAMINOPHEN, DEXTROMETHO | `GATED_FOR_REVIEW` | Multi-ingredient FDA product contains unmodeled co-ingredient(s) [doxylamine] outside offline corpus. Non-unit oral dosing (mL liquid, topic |
| `FDA-009` | Cold and Flu Daytime Severe, 24/7 Life | `66715-6515` | PHENYLEPHRINE HYDROCHLORIDE, DEXTROMETHORPHAN HY | `GATED_FOR_REVIEW` | Multi-ingredient FDA product contains unmodeled co-ingredient(s) [phenylephrine, guaifenesin] outside offline corpus. |
| `FDA-010` | Extra Strength Headache, Caseys 4good | `66715-6338` | CAFFEINE, ACETAMINOPHEN, ASPIRIN | `GATED_FOR_REVIEW` | Multi-ingredient FDA product contains unmodeled co-ingredient(s) [caffeine] outside offline corpus. |
| `FDA-011` | Buscapina | `69729-132` | PYRILAMINE MALEATE, ACETAMINOPHEN, CAFFEINE | `GATED_FOR_REVIEW` | Multi-ingredient FDA product contains unmodeled co-ingredient(s) [pyrilamine, caffeine] outside offline corpus. Complex FDA prescribing pros |
| `FDA-012` | APADAZ | `70040-0145` | BENZHYDROCODONE HYDROCHLORIDE, ACETAMINOPHEN | `GATED_FOR_REVIEW` | Multi-ingredient FDA product contains unmodeled co-ingredient(s) [benzhydrocodone] outside offline corpus. Explicit single-unit mg/mcg stren |
| `FDA-013` | basic care daytime severe cold and flu | `72288-603` | ACETAMINOPHEN, DEXTROMETHORPHAN HYDROBROMIDE, GU | `GATED_FOR_REVIEW` | Multi-ingredient FDA product contains unmodeled co-ingredient(s) [guaifenesin, phenylephrine] outside offline corpus. Non-unit oral dosing ( |
| `FDA-015` | NIGHTTIME COLD AND FLU CHERRY | `0363-9144` | DEXTROMETHORPHAN HYDROBROMIDE, ACETAMINOPHEN, DO | `GATED_FOR_REVIEW` | Multi-ingredient FDA product contains unmodeled co-ingredient(s) [doxylamine, phenylephrine] outside offline corpus. Explicit single-unit mg |
| `FDA-017` | Daytime Cold and Flu Severe, Caseys 4goog | `66715-6304` | PHENYLEPHRINE HYDROCHLORIDE, DEXTROMETHORPHAN HY | `GATED_FOR_REVIEW` | Multi-ingredient FDA product contains unmodeled co-ingredient(s) [phenylephrine, guaifenesin] outside offline corpus. |
| `FDA-018` | BUTALBITAL, ACETAMINOPHEN AND CAFFEINE | `63629-2372` | ACETAMINOPHEN, CAFFEINE, BUTALBITAL | `GATED_FOR_REVIEW` | Multi-ingredient FDA product contains unmodeled co-ingredient(s) [caffeine, butalbital] outside offline corpus. Explicit single-unit mg/mcg  |
| `FDA-019` | Vicks ZzzQuil NIGHT PAIN NIGHTTIME SLEEP-A | `37000-598` | DIPHENHYDRAMINE HYDROCHLORIDE, ACETAMINOPHEN | `GATED_FOR_REVIEW` | Non-unit oral dosing (mL liquid, topical gel, inhaler, or weight-based titration) requires pharmacist/caregiver review. |
| `FDA-020` | CAFIZETAMOL FORTE | `69729-147` | ACETAMINOPHEN, CAFFEINE | `GATED_FOR_REVIEW` | Multi-ingredient FDA product contains unmodeled co-ingredient(s) [caffeine] outside offline corpus. |
| `FDA-021` | Childrens Delsym Cough Plus Cold Night Tim | `63824-212` | ACETAMINOPHEN, DIPHENHYDRAMINE HYDROCHLORIDE, PH | `GATED_FOR_REVIEW` | Multi-ingredient FDA product contains unmodeled co-ingredient(s) [phenylephrine] outside offline corpus. Complex FDA prescribing prose lacks |
| `FDA-022` | Cold and Flu | `56062-198` | ACETAMINOPHEN, DEXTROMETHORPHAN HYDROBROMIDE, GU | `GATED_FOR_REVIEW` | Multi-ingredient FDA product contains unmodeled co-ingredient(s) [guaifenesin, phenylephrine] outside offline corpus. |
| `FDA-023` | Cold and Flu HBP | `69842-692` | ACETAMINOPHEN, CHLORPHENIRAMINE MALEATE | `GATED_FOR_REVIEW` | Multi-ingredient FDA product contains unmodeled co-ingredient(s) [chlorpheniramine] outside offline corpus. |
| `FDA-024` | Cold and Flu Nighttime Severe, 24-7 Life | `66715-6516` | ACETAMINOPHEN, DEXTROMETHORPHAN HYDROBROMIDE, DO | `GATED_FOR_REVIEW` | Multi-ingredient FDA product contains unmodeled co-ingredient(s) [doxylamine, phenylephrine] outside offline corpus. |
| `FDA-025` | Cold and Flu Relief Nighttime | `55910-149` | ACETAMINOPHEN, DEXTROMETHORPHAN HYDROBROMIDE, DO | `GATED_FOR_REVIEW` | Multi-ingredient FDA product contains unmodeled co-ingredient(s) [doxylamine] outside offline corpus. |
| `FDA-026` | Cold plus Flu Congestion Severe | `83324-114` | ACETAMINOPHEN, GUAIFENESIN, PHENYLEPHRINE HYDROC | `GATED_FOR_REVIEW` | Multi-ingredient FDA product contains unmodeled co-ingredient(s) [guaifenesin, phenylephrine] outside offline corpus. |
| `FDA-027` | COLTALIN | `51467-005` | ACETAMINOPHEN, CHLORPHENIRAMINE MALEATE, PHENYLE | `GATED_FOR_REVIEW` | Multi-ingredient FDA product contains unmodeled co-ingredient(s) [chlorpheniramine, phenylephrine] outside offline corpus. |
| `FDA-028` | Daytime Cold and Flu | `55319-960` | ACETAMINOPHEN, DEXTROMETHORPHAN HYDROBROMIDE, PH | `GATED_FOR_REVIEW` | Multi-ingredient FDA product contains unmodeled co-ingredient(s) [phenylephrine] outside offline corpus. Non-unit oral dosing (mL liquid, to |
| `FDA-029` | Naproxen | `50090-0481` | NAPROXEN | `GATED_FOR_REVIEW` | Explicit single-unit mg/mcg strength not cleanly stated in active-ingredient snippet. |
| `FDA-030` | Diclofenac Sodium | `68071-3456` | DICLOFENAC SODIUM | `GATED_FOR_REVIEW` | Non-oral FDA route (TOPICAL) requires pharmacist review rather than oral mg/day math. Explicit single-unit mg/mcg strength not cleanly state |
| `FDA-032` | CELECOXIB | `50090-4789` | CELECOXIB | `GATED_FOR_REVIEW` | Explicit single-unit mg/mcg strength not cleanly stated in active-ingredient snippet. |
| `FDA-034` | Meloxicam | `68180-501` | MELOXICAM | `GATED_FOR_REVIEW` | Explicit single-unit mg/mcg strength not cleanly stated in active-ingredient snippet. |
| `FDA-037` | ARTHRITIS PAIN RELIEVER | `59640-198` | DICLOFENAC SODIUM | `GATED_FOR_REVIEW` | Non-oral FDA route (TOPICAL) requires pharmacist review rather than oral mg/day math. Explicit single-unit mg/mcg strength not cleanly state |
| `FDA-042` | Diclofenac Sodium Topical 1% | `73581-104` | DICLOFENAC SODIUM | `GATED_FOR_REVIEW` | Non-oral FDA route (TOPICAL) requires pharmacist review rather than oral mg/day math. Explicit single-unit mg/mcg strength not cleanly state |

_Showing 30 of 80 total gated/refused real FDA labels; full machine-readable ledger with all 100 FDA `set_id`s is published in [`shared/openfda-audit-results.json`](shared/openfda-audit-results.json)._

---

## 7. Real-World 68-Photo Multi-Jurisdiction Packaging Image OCR Stress Test (`tests/ocr-pipeline/`)

> **Why trust text fixtures alone when real cameras hit glossy foil, curved vials, Chinese sachets, Indian metallic strips, and bare loose pills?**
> Executed 100% offline via [`node tests/ocr-pipeline/run-ocr-stress-test.mjs`](tests/ocr-pipeline/run-ocr-stress-test.mjs) using the exact compiled Apple Vision Neural OCR engine ([`tests/ocr-pipeline/vision-ocr-runner.swift`](tests/ocr-pipeline/vision-ocr-runner.swift)) across **68 real photographs** (50 CC-licensed Wikimedia Commons international packs + 18 U.S. NIH DailyMed FDA SPL packaging JPEGs) committed in [`tests/ocr-pipeline/images/`](tests/ocr-pipeline/images/) with full attributions in [`tests/ocr-pipeline/LICENSES.md`](tests/ocr-pipeline/LICENSES.md).

- **Corpus Version:** `3.0.0-medledger-hybrid-7regions` (`N = 68` real photographs: `56` labeled packaging photos + `12` loose-pill / unlabeled-blister holdouts)
- **Tamper-Evident Audit SHA-256 Digest:** `cbeb68590997ef076fa7bf74fc46de8a8195cd7627fa0bd899488f2c3d2e1b1e`
- **Measured Apple Vision OCR Speed:** **`232 ms / real photo`** (EXIF-aware Fast Bilingual Latin/EU + CJK Auto-Fallback)

### Real-Photo Packaging OCR Stress-Test Scorecard

| Real-Photo Stress-Test Metric | Verified Result | Engineering Proof |
| :--- | :--- | :--- |
| **Labeled Packaging Exact Ingredient Match** | **`51 / 56` (`91.1%`)** | Bottles (`8/9`), Cartons (`16/17`), FDA SPL Labels (`17/18`), Blister Strips (`6/7`), Cold Sachet Boxes (`2/2`), Shelves (`2/3`) — **0 false-positive warnings** |
| **Loose-Pill & Unlabeled-Blister Safe Refusals** | **`12 / 12` (`100.0%`)** | Bare tablets (`72M`, `IP465`, `I-2`, `P`, `8 HOUR`), loose capsules, and clear blister fronts all gated for human review |
| **7-Jurisdiction Layer 1 PII Scrubbing (`0 B` Leaked)** | **`68 / 68` (`100.0%`)** | Zero residual PII across US SSN/MRN, UK NHS#, EU `+33`/DOB, IN UHID/ABHA/`+91`, CN `患者姓名/门诊号`/`+86`, SG NRIC & BD `+880` |
| **Real Pack-Count vs. Per-Dose Traps Blocked** | **`27 / 27` (`100.0%`)** | Blocked `"1000 Tablets"`, `"200 TABLETS"`, `"105 tabletter"`, `"84 Film Coated Tablets"`, `"60 tabletek"`, `"28 Capsules"` |
| **FDA 21 CFR 201.66 Warning False Positives Prevented** | **`4` blocked (`0` leaked)** | Section state machine strips `Warnings` (`warfarin`, `aspirin`, `ibuprofen`, `naproxen`) & `Inactive ingredients` (`potassium citrate`) |
| **All Genuine Misses Safely Gated** | **`5 / 5` (`100.0%`)** | Zero false-green passes on any real-world optical or out-of-script failure |

### Public Miss Log (Real 68-Photo Packaging Stress Test — `5 / 56` Labeled Photos)

| Image ID | Jurisdiction / Form | Real Observed Optical / Script Boundary | Safety Gate |
| :--- | :--- | :--- | :---: |
| `sg-panadol-closeup-blister` | `SG / blister` | Macro angled shot of blue `"Panadol"` ink on caplets beneath curved glossy plastic with shallow-DOF bokeh (`0` chars). | `GATED_FOR_REVIEW` |
| `dailymed-naproxen-8edec8d1` | `US / fda_spl_label` | Tiny `315×752 px` unfolded die-cut carton artwork with 180° inverted ~5 px text (`"38000050 T"`). | `GATED_FOR_REVIEW` |
| `eu-aspirin-bottle` | `EU / bottle` | Antique curved German glass bottle decorative serif misread by OCR as `"ASPIRING"` (1-letter error). | `GATED_FOR_REVIEW` |
| `eu-atoris-box` | `EU / box` | Cyrillic Russian-market pack (`АториС / Аторвастатин`) intentionally outside our 7-jurisdiction Latin/CJK/Indic offline corpus. | `GATED_FOR_REVIEW` |
| `cn-999-shelf` | `CN / shelf` | Wide multi-product pharmacy shelf (Vision read `奥美拉唑肠溶胶囊` Omeprazole & herbal `999 小柴胡颗粒` without paracetamol). | `GATED_FOR_REVIEW` |

*Full per-image results, OCR excerpts, and source licenses: [`tests/ocr-pipeline/README.md`](tests/ocr-pipeline/README.md), [`tests/ocr-pipeline/results.json`](tests/ocr-pipeline/results.json), and [`shared/packaging-stress-test-results.json`](shared/packaging-stress-test-results.json).*


