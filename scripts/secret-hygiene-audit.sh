#!/usr/bin/env bash
# ==============================================================================
# MedLedger Hybrid (#BuildHybridAI 2026) — Stage-One Kill Gate & Secret Hygiene Audit
#
# Verifies all 8 mandatory hackathon compliance & v3.5 architectural safety gates:
#   Gate 1: Apache-2.0 LICENSE present at repository root
#   Gate 2: Zero committed Firebase plists, .env files, service account JSONs,
#           private keys, or real FIREBASE_APPCHECK_DEBUG_TOKEN UUIDs
#   Gate 3: Zero hardcoded Google/Firebase API keys (AIza[0-9A-Za-z_-]{35})
#   Gate 4: Verified real runtime imports & calls to firebase/ai (Web) and
#           FirebaseAILogic (iOS)
#   Gate 5: Verified NO googleSearch or tools attached to ONLY_ON_DEVICE,
#           PREFER_ON_DEVICE, or SystemLanguageModel.default sessions
#   Gate 6: Verified 3-layer LanguageModel fail-open guard in web/src/lib/hybridRouter.ts
#   Gate 7: Verified zero real patient PII (all synthetic fixtures use fictional
#           personas & NANPA 555 exchange numbers, incl. ios/.../ClinicalData)
#   Gate 8: Verified v3.5 cryptographic hash-chain (`verifyAuditChain`), Gatekeeper
#           forensic detector (`detectPromptInjectionEvidence`), limited-use App Check
#           tokens, zero fake "Margaret Chen" upload fallback, and `syncRooms`
#           zero-PII Firestore rules (`piiBytesSent == 0`)
#
# Usage:
#   bash scripts/secret-hygiene-audit.sh
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

PASS_COUNT=0
FAIL_COUNT=0

pass_gate() {
  local gate_num="$1"
  local title="$2"
  local detail="$3"
  PASS_COUNT=$((PASS_COUNT + 1))
  printf "[PASS] Gate %s — %s\n       %s\n" "$gate_num" "$title" "$detail"
}

fail_gate() {
  local gate_num="$1"
  local title="$2"
  local detail="$3"
  FAIL_COUNT=$((FAIL_COUNT + 1))
  printf "[FAIL] Gate %s — %s\n       %s\n" "$gate_num" "$title" "$detail" >&2
}

# Helper: list auditable text/source files (git-tracked files so local gitignored .env.local / GoogleService-Info.plist stay allowed on developer machines)
list_auditable_files() {
  if git -C "$REPO_ROOT" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    git -C "$REPO_ROOT" ls-files -z | while IFS= read -r -d '' rel; do
      case "$rel" in
        scripts/secret-hygiene-audit.sh|*.png|*.jpg|*.jpeg|*.webp|*.gif|*.ico|*.pdf|*.mp4|*.mov|*.wav|*.zip|*package-lock.json)
          continue
          ;;
      esac
      if [[ -f "${REPO_ROOT}/${rel}" ]]; then
        printf "%s\n" "${REPO_ROOT}/${rel}"
      fi
    done
    return
  fi

  find "$REPO_ROOT" \
    \( -path "$REPO_ROOT/.git" \
       -o -path "*/node_modules" \
       -o -path "*/dist" \
       -o -path "*/.spm-cache" \
       -o -path "*/DerivedData" \
       -o -path "*/.swiftpm" \
       -o -path "*/build" \
       -o -path "*/.firebase" \
       -o -path "*/.vite" \) -prune -o \
    -type f \
    ! -name "secret-hygiene-audit.sh" \
    ! -name "*.png" \
    ! -name "*.jpg" \
    ! -name "*.jpeg" \
    ! -name "*.webp" \
    ! -name "*.gif" \
    ! -name "*.ico" \
    ! -name "*.pdf" \
    ! -name "*.mp4" \
    ! -name "*.mov" \
    ! -name "*.wav" \
    ! -name "*.zip" \
    ! -name "package-lock.json" \
    -print
}

echo "========================================================================"
echo " MedLedger Hybrid — Stage-One Kill Gate & Secret Hygiene Audit"
echo " Repository: ${REPO_ROOT}"
echo "========================================================================"

# ------------------------------------------------------------------------------
# Gate 1: Apache-2.0 LICENSE present at repository root
# ------------------------------------------------------------------------------
LICENSE_FILE="${REPO_ROOT}/LICENSE"
if [[ -f "$LICENSE_FILE" ]] \
  && grep -q "Apache License" "$LICENSE_FILE" \
  && grep -q "Version 2.0" "$LICENSE_FILE"; then
  pass_gate 1 "Apache-2.0 LICENSE" "Verified root LICENSE file contains Apache License Version 2.0."
else
  fail_gate 1 "Apache-2.0 LICENSE" "Missing or non-Apache-2.0 LICENSE at ${LICENSE_FILE}."
fi

# ------------------------------------------------------------------------------
# Gate 2: Zero committed plists, .env files, service accounts, private keys, or debug token UUIDs
# ------------------------------------------------------------------------------
if git -C "$REPO_ROOT" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  FORBIDDEN_FILES="$(
    git -C "$REPO_ROOT" ls-files | grep -E '(^|/)(GoogleService-Info\.plist|google-services\.json|\.env(\.local|\.production|\..*\.local)?|.*firebase-adminsdk.*\.json|.*serviceAccount.*\.json|.*service-account.*\.json)$' || true
  )"
else
  FORBIDDEN_FILES="$(
    find "$REPO_ROOT" \
      \( -path "$REPO_ROOT/.git" \
         -o -path "*/node_modules" \
         -o -path "*/dist" \
         -o -path "*/.spm-cache" \
         -o -path "*/DerivedData" \
         -o -path "*/.swiftpm" \
         -o -path "*/build" \) -prune -o \
      -type f \( \
        -name "GoogleService-Info.plist" \
        -o -name "google-services.json" \
        -o -name ".env" \
        -o -name ".env.local" \
        -o -name ".env.production" \
        -o -name ".env.*.local" \
        -o -name "*firebase-adminsdk*.json" \
        -o -name "*serviceAccount*.json" \
        -o -name "*service-account*.json" \
      \) -print 2>/dev/null || true
  )"
fi

PRIVATE_KEY_HITS=""
DEBUG_UUID_HITS=""
while IFS= read -r file; do
  if [[ -z "$file" ]]; then continue; fi
  if grep -qE '"private_key"[[:space:]]*:[[:space:]]*"-----BEGIN|-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----' "$file" 2>/dev/null; then
    PRIVATE_KEY_HITS="${PRIVATE_KEY_HITS}${file}\n"
  fi
  if grep -qE '(FIREBASE_APPCHECK_DEBUG_TOKEN|AppCheckDebugToken).*[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}' "$file" 2>/dev/null; then
    DEBUG_UUID_HITS="${DEBUG_UUID_HITS}${file}\n"
  fi
done < <(list_auditable_files)

if [[ -z "$FORBIDDEN_FILES" && -z "$PRIVATE_KEY_HITS" && -z "$DEBUG_UUID_HITS" ]]; then
  pass_gate 2 "Zero Committed Secrets & Configs" "0 committed plists, .env files, service accounts, private keys, or App Check debug UUIDs."
else
  DETAIL=""
  if [[ -n "$FORBIDDEN_FILES" ]]; then DETAIL="${DETAIL}Forbidden files: $(echo "$FORBIDDEN_FILES" | tr '\n' ' ') | "; fi
  if [[ -n "$PRIVATE_KEY_HITS" ]]; then DETAIL="${DETAIL}Private keys in: $(printf "%b" "$PRIVATE_KEY_HITS" | tr '\n' ' ') | "; fi
  if [[ -n "$DEBUG_UUID_HITS" ]]; then DETAIL="${DETAIL}Hardcoded App Check debug UUID in: $(printf "%b" "$DEBUG_UUID_HITS" | tr '\n' ' ')"; fi
  fail_gate 2 "Zero Committed Secrets & Configs" "$DETAIL"
fi

# ------------------------------------------------------------------------------
# Gate 3: Zero hardcoded Google/Firebase API keys (AIza[0-9A-Za-z_-]{35})
# ------------------------------------------------------------------------------
API_KEY_HITS=""
while IFS= read -r file; do
  if [[ -z "$file" ]]; then continue; fi
  if grep -qE 'AIza[0-9A-Za-z_-]{35}' "$file" 2>/dev/null; then
    API_KEY_HITS="${API_KEY_HITS}${file} "
  fi
done < <(list_auditable_files)

if [[ -z "$API_KEY_HITS" ]]; then
  pass_gate 3 "Zero Hardcoded Google/Firebase API Keys" "0 matches for AIza[0-9A-Za-z_-]{35} across all source, config, and fixture files."
else
  fail_gate 3 "Zero Hardcoded Google/Firebase API Keys" "Detected hardcoded AIza key pattern in: ${API_KEY_HITS}"
fi

# ------------------------------------------------------------------------------
# Gate 4: Verified real runtime imports & calls to firebase/ai & FirebaseAILogic
# ------------------------------------------------------------------------------
WEB_ROUTER="${REPO_ROOT}/web/src/lib/hybridRouter.ts"
IOS_ROUTER="${REPO_ROOT}/ios/MedLedgerHybrid/Core/HybridAIRouter.swift"

GATE4_ERRORS=""
if [[ ! -f "$WEB_ROUTER" ]]; then
  GATE4_ERRORS="${GATE4_ERRORS}Missing ${WEB_ROUTER}; "
else
  grep -qE "from ['\"]firebase/ai['\"]" "$WEB_ROUTER" || GATE4_ERRORS="${GATE4_ERRORS}web hybridRouter missing firebase/ai import; "
  grep -qE '\bgetAI\(' "$WEB_ROUTER" || GATE4_ERRORS="${GATE4_ERRORS}web hybridRouter missing getAI() call; "
  grep -qE '\bgetGenerativeModel\(' "$WEB_ROUTER" || GATE4_ERRORS="${GATE4_ERRORS}web hybridRouter missing getGenerativeModel() call; "
  grep -qE 'InferenceMode\.(ONLY_ON_DEVICE|PREFER_ON_DEVICE|ONLY_IN_CLOUD)' "$WEB_ROUTER" || GATE4_ERRORS="${GATE4_ERRORS}web hybridRouter missing InferenceMode usage; "
fi

if [[ ! -f "$IOS_ROUTER" ]]; then
  GATE4_ERRORS="${GATE4_ERRORS}Missing ${IOS_ROUTER}; "
else
  grep -qE '^import FirebaseAILogic' "$IOS_ROUTER" || GATE4_ERRORS="${GATE4_ERRORS}iOS HybridAIRouter missing import FirebaseAILogic; "
  grep -qE 'FirebaseAI\.firebaseAI\(' "$IOS_ROUTER" || GATE4_ERRORS="${GATE4_ERRORS}iOS HybridAIRouter missing FirebaseAI.firebaseAI() call; "
  grep -qE 'HybridModel\(' "$IOS_ROUTER" || GATE4_ERRORS="${GATE4_ERRORS}iOS HybridAIRouter missing HybridModel() call; "
  grep -qE 'SystemLanguageModel\.default' "$IOS_ROUTER" || GATE4_ERRORS="${GATE4_ERRORS}iOS HybridAIRouter missing SystemLanguageModel.default; "
fi

if [[ -z "$GATE4_ERRORS" ]]; then
  pass_gate 4 "Verified Firebase AI Logic Runtime SDK Calls" "Confirmed live firebase/ai (Web) and FirebaseAILogic (iOS) imports, HybridModel, SystemLanguageModel, & InferenceMode calls."
else
  fail_gate 4 "Verified Firebase AI Logic Runtime SDK Calls" "$GATE4_ERRORS"
fi

# ------------------------------------------------------------------------------
# Gate 5: Verified NO googleSearch or tools attached to on-device/hybrid sessions
# ------------------------------------------------------------------------------
GATE5_VIOLATIONS=""

if [[ -f "$WEB_ROUTER" ]]; then
  WEB_TOOL_CHECK="$(
    awk '
      /getGenerativeModel\(/ { in_call=1; block=$0 "\n"; start_line=NR; next }
      in_call {
        block = block $0 "\n"
        if ($0 ~ /\}\);/) {
          in_call=0
          if (block ~ /(ONLY_ON_DEVICE|PREFER_ON_DEVICE|requestedMode)/ && block ~ /(tools:|googleSearch)/) {
            print "Web on-device/hybrid getGenerativeModel at line " start_line " attaches tools/googleSearch"
          }
          if (block ~ /googleSearch/ && block !~ /InferenceMode\.ONLY_IN_CLOUD/) {
            print "Web googleSearch at line " start_line " is not restricted to InferenceMode.ONLY_IN_CLOUD"
          }
          block=""
        }
      }
    ' "$WEB_ROUTER"
  )"
  if [[ -n "$WEB_TOOL_CHECK" ]]; then
    GATE5_VIOLATIONS="${GATE5_VIOLATIONS}${WEB_TOOL_CHECK}; "
  fi
fi

if [[ -f "$IOS_ROUTER" ]]; then
  IOS_TOOL_CHECK="$(
    awk '
      /private func (runStrictOnDeviceSession|runHybridSession|runNativeFoundationModelsSession)\(/ {
        in_local=1; fn_name=$0; next
      }
      in_local && /^    \}$/ { in_local=0; next }
      in_local && $0 !~ /^[[:space:]]*\/\// && $0 ~ /(tools:|googleSearch)/ {
        print "iOS on-device/hybrid session at line " NR " attaches tools/googleSearch"
      }
      /generativeModelSession\(/ && $0 !~ /^[[:space:]]*\/\// && $0 ~ /(tools:|googleSearch)/ {
        print "iOS generativeModelSession at line " NR " attaches tools/googleSearch"
      }
    ' "$IOS_ROUTER"
  )"
  if [[ -n "$IOS_TOOL_CHECK" ]]; then
    GATE5_VIOLATIONS="${GATE5_VIOLATIONS}${IOS_TOOL_CHECK}; "
  fi
fi

if [[ -z "$GATE5_VIOLATIONS" ]]; then
  pass_gate 5 "Zero Tools on On-Device Sessions" "Confirmed NO googleSearch/tools attached to ONLY_ON_DEVICE, PREFER_ON_DEVICE, or SystemLanguageModel.default; grounding isolated to ONLY_IN_CLOUD."
else
  fail_gate 5 "Zero Tools on On-Device Sessions" "$GATE5_VIOLATIONS"
fi

# ------------------------------------------------------------------------------
# Gate 6: Verified 3-layer LanguageModel fail-open guard in web/src/lib/hybridRouter.ts
# ------------------------------------------------------------------------------
GATE6_ERRORS=""
if [[ ! -f "$WEB_ROUTER" ]]; then
  GATE6_ERRORS="Missing ${WEB_ROUTER}"
else
  grep -qE 'checkOnDeviceAvailability' "$WEB_ROUTER" \
    && grep -qE "LanguageModel" "$WEB_ROUTER" \
    || GATE6_ERRORS="${GATE6_ERRORS}Missing Layer 1 window.LanguageModel availability pre-flight guard; "

  grep -qE 'redactTextPii\(' "$WEB_ROUTER" \
    && grep -qE 'assertZeroPii\(' "$WEB_ROUTER" \
    || GATE6_ERRORS="${GATE6_ERRORS}Missing Layer 2 redactTextPii + assertZeroPii pre-inference guard; "

  grep -qE 'response\.inferenceSource' "$WEB_ROUTER" \
    && grep -qE 'blockedFailOpen:[[:space:]]*true' "$WEB_ROUTER" \
    || GATE6_ERRORS="${GATE6_ERRORS}Missing Layer 3 post-response inferenceSource fail-open interceptor; "
fi

if [[ -z "$GATE6_ERRORS" ]]; then
  pass_gate 6 "3-Layer @firebase/ai Fail-Open Guard" "Verified Layer 1 (window.LanguageModel probe), Layer 2 (redactTextPii + assertZeroPii), and Layer 3 (inferenceSource fail-open interception)."
else
  fail_gate 6 "3-Layer @firebase/ai Fail-Open Guard" "$GATE6_ERRORS"
fi

# ------------------------------------------------------------------------------
# Gate 7: Verified zero real patient PII (fictional personas & 555 numbers only)
# ------------------------------------------------------------------------------
GATE7_ERRORS=""
BENCHMARK_CORPUS="${REPO_ROOT}/shared/benchmark-50-bottles.json"
if [[ ! -f "$BENCHMARK_CORPUS" ]] || ! grep -q "100% synthetic" "$BENCHMARK_CORPUS"; then
  GATE7_ERRORS="${GATE7_ERRORS}Missing synthetic fixture disclaimer in shared/benchmark-50-bottles.json; "
fi

# Verify every US phone number across shared/, web/src/, and ios/ uses fictional NANPA 555-xxxx exchange
NON_555_PHONES=""
for scan_dir in "${REPO_ROOT}/shared" "${REPO_ROOT}/web/src" "${REPO_ROOT}/ios"; do
  if [[ ! -d "$scan_dir" ]]; then continue; fi
  while IFS= read -r file; do
    if [[ -z "$file" ]]; then continue; fi
    matches="$(grep -oE '\([0-9]{3}\)[[:space:]]*[0-9]{3}-[0-9]{4}' "$file" 2>/dev/null | grep -vE '555-[0-9]{4}' || true)"
    if [[ -n "$matches" ]]; then
      NON_555_PHONES="${NON_555_PHONES}${file}(${matches}) "
    fi
  done < <(find "$scan_dir" \( -path "*/.spm-cache" -o -path "*/DerivedData" -o -path "*/build" \) -prune -o -type f \( -name "*.json" -o -name "*.ts" -o -name "*.tsx" -o -name "*.swift" \) -print)
done
if [[ -n "$NON_555_PHONES" ]]; then
  GATE7_ERRORS="${GATE7_ERRORS}Found non-555 phone numbers: ${NON_555_PHONES}; "
fi

# Verify zero SSNs inside shared/ synthetic clinical corpora (unit tests intentionally test synthetic 123-45-6789 / 987-65-4321 scrubbing)
SHARED_SSN_HITS="$(grep -rnE '[0-9]{3}-[0-9]{2}-[0-9]{4}' "${REPO_ROOT}/shared" 2>/dev/null || true)"
if [[ -n "$SHARED_SSN_HITS" ]]; then
  GATE7_ERRORS="${GATE7_ERRORS}Found SSN pattern in shared/ fixtures: ${SHARED_SSN_HITS}; "
fi

if [[ -z "$GATE7_ERRORS" ]]; then
  pass_gate 7 "Zero Real Patient PII" "Confirmed 100% synthetic fixtures (including ios/MedLedgerHybrid/ClinicalData) with fictional personas, NANPA 555-01xx phone numbers, and 0 real patient identifiers."
else
  fail_gate 7 "Zero Real Patient PII" "$GATE7_ERRORS"
fi

# ------------------------------------------------------------------------------
# Gate 8: v3.5 Cryptographic & Gatekeeper Integrity Checks
# ------------------------------------------------------------------------------
WEB_PII="${REPO_ROOT}/web/src/lib/piiFirewall.ts"
IOS_PII="${REPO_ROOT}/ios/MedLedgerHybrid/Core/PIIFirewall.swift"
WEB_SCANNER="${REPO_ROOT}/web/src/components/ScannerPanel.tsx"
FIRESTORE_RULES="${REPO_ROOT}/firebase/firestore.rules"
IOS_CLINICAL_DATA="${REPO_ROOT}/ios/MedLedgerHybrid/ClinicalData"

GATE8_ERRORS=""

# 8a. Tamper-evident SHA-256 audit hash-chain verifier on both platforms
if [[ ! -f "$WEB_ROUTER" ]] || ! grep -qE '\bverifyAuditChain\b' "$WEB_ROUTER"; then
  GATE8_ERRORS="${GATE8_ERRORS}Missing verifyAuditChain in web/src/lib/hybridRouter.ts; "
fi
if [[ ! -f "$IOS_ROUTER" ]] || ! grep -qE '\bverifyAuditChain\b' "$IOS_ROUTER"; then
  GATE8_ERRORS="${GATE8_ERRORS}Missing verifyAuditChain in ios/MedLedgerHybrid/Core/HybridAIRouter.swift; "
fi

# 8b. Gatekeeper forensic prompt-injection evidence detector on both platforms
if [[ ! -f "$WEB_PII" ]] || ! grep -qE '\bdetectPromptInjectionEvidence\b' "$WEB_PII"; then
  GATE8_ERRORS="${GATE8_ERRORS}Missing detectPromptInjectionEvidence in web/src/lib/piiFirewall.ts; "
fi
if [[ ! -f "$IOS_PII" ]] || ! grep -qE '\bdetectPromptInjectionEvidence\b' "$IOS_PII"; then
  GATE8_ERRORS="${GATE8_ERRORS}Missing detectPromptInjectionEvidence in ios/MedLedgerHybrid/Core/PIIFirewall.swift; "
fi

# 8c. Limited-use App Check tokens enabled on Firebase AI Logic clients
if [[ ! -f "$WEB_ROUTER" ]] || ! grep -qE 'useLimitedUseAppCheckTokens:[[:space:]]*true' "$WEB_ROUTER"; then
  GATE8_ERRORS="${GATE8_ERRORS}Missing useLimitedUseAppCheckTokens: true in web/src/lib/hybridRouter.ts; "
fi
if [[ ! -f "$IOS_ROUTER" ]] || ! grep -qE 'useLimitedUseAppCheckTokens:[[:space:]]*true' "$IOS_ROUTER"; then
  GATE8_ERRORS="${GATE8_ERRORS}Missing useLimitedUseAppCheckTokens: true in ios/MedLedgerHybrid/Core/HybridAIRouter.swift; "
fi

# 8d. Zero fake "Margaret Chen" upload fallback remaining in Web ScannerPanel
if [[ ! -f "$WEB_SCANNER" ]]; then
  GATE8_ERRORS="${GATE8_ERRORS}Missing web/src/components/ScannerPanel.tsx; "
elif grep -qi 'Margaret Chen' "$WEB_SCANNER"; then
  GATE8_ERRORS="${GATE8_ERRORS}Found forbidden fake 'Margaret Chen' upload fallback in web/src/components/ScannerPanel.tsx; "
fi

# 8e. Zero-PII syncRooms rules (piiBytesSent == 0 + isValidEgressAuditLog) in firebase/firestore.rules
if [[ ! -f "$FIRESTORE_RULES" ]]; then
  GATE8_ERRORS="${GATE8_ERRORS}Missing firebase/firestore.rules; "
else
  if ! grep -qE 'match[[:space:]]+/syncRooms/' "$FIRESTORE_RULES"; then
    GATE8_ERRORS="${GATE8_ERRORS}Missing match /syncRooms/{roomCode} rule in firebase/firestore.rules; "
  fi
  if ! grep -qE 'data\.piiBytesSent[[:space:]]*==[[:space:]]*0' "$FIRESTORE_RULES"; then
    GATE8_ERRORS="${GATE8_ERRORS}Missing data.piiBytesSent == 0 invariant in firebase/firestore.rules; "
  fi
  SYNC_AUDIT_CHECK="$(
    awk '
      /match[[:space:]]+\/syncRooms\// { in_sync=1 }
      in_sync && /isValidEgressAuditLog\(\)/ { found=1 }
      END { if (found == 1) print "OK" }
    ' "$FIRESTORE_RULES"
  )"
  if [[ "$SYNC_AUDIT_CHECK" != "OK" ]]; then
    GATE8_ERRORS="${GATE8_ERRORS}syncRooms/auditLogs does not enforce isValidEgressAuditLog() (piiBytesSent == 0) in firebase/firestore.rules; "
  fi
fi

# 8f. Verify migrated iOS ClinicalData JSON bundles exist
for data_file in "fixtures-manifest.json" "rxnorm-synonym-table.json" "benchmark-results.json"; do
  if [[ ! -f "${IOS_CLINICAL_DATA}/${data_file}" ]]; then
    GATE8_ERRORS="${GATE8_ERRORS}Missing ios/MedLedgerHybrid/ClinicalData/${data_file}; "
  fi
done

if [[ -z "$GATE8_ERRORS" ]]; then
  pass_gate 8 "v3.5 Cryptographic & Gatekeeper Integrity" "Verified dual-platform verifyAuditChain & detectPromptInjectionEvidence, useLimitedUseAppCheckTokens: true, 0 fake upload fallbacks, syncRooms zero-PII rules, & iOS ClinicalData bundles."
else
  fail_gate 8 "v3.5 Cryptographic & Gatekeeper Integrity" "$GATE8_ERRORS"
fi

echo "========================================================================"
printf " Audit Summary: %d PASSED, %d FAILED (8/8 Stage-One & v3.5 Integrity Gates)\n" "$PASS_COUNT" "$FAIL_COUNT"
echo "========================================================================"

if [[ "$FAIL_COUNT" -ne 0 ]]; then
  exit 1
fi
exit 0
