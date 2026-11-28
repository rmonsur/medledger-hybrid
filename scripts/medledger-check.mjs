#!/usr/bin/env node
/**
 * MedLedger Hybrid (#BuildHybridAI 2026) — Zero-Key 30-Second Offline CLI
 *
 * Pure Node 22 ES module (ZERO API keys, ZERO browser, ZERO GPU, ZERO network egress, < 50 ms).
 *
 * Executes our exact:
 *   - Layer 1 Deterministic PII Firewall (0 B PHI guarantee)
 *   - Layer 3 Offline US / Bangladesh (BD) / Singapore (SG) WHO INN + RxNorm Engine
 *     (Paracetamol ≡ Acetaminophen, Cardiprin/Ecosprin ≡ Aspirin, Atova ≡ Lipitor, etc.)
 *   - Exact 24-hour cumulative active-ingredient ceiling arithmetic, therapeutic class
 *     duplication checks, and deterministic FDA interaction pairs
 *   - Cryptographic SHA-256 hash-chained audit receipt (`piiBytesSent: 0`, `totalBytesSent: 0`)
 *
 * Usage:
 *   node scripts/medledger-check.mjs "Norco 5/325 q6h" "Napa Extend 665 mg 2 tabs q8h"
 *   node scripts/medledger-check.mjs --demo
 *   node scripts/medledger-check.mjs --json "Norco 5/325 q6h" "Napa Extend 665 mg 2 tabs q8h"
 *   node scripts/medledger-check.mjs --demo --json
 */

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const RXNORM_TABLE_PATH = path.join(REPO_ROOT, 'shared', 'rxnorm-synonym-table.json');
const AUDIT_CHAIN_GENESIS_HASH = 'GENESIS_MEDLEDGER_2026';

// ============================================================================
// Layer 1 — Deterministic PII Firewall (mirrors web/src/lib/piiFirewall.ts)
// ============================================================================

const TEXT_PII_RULES = [
  {
    fieldType: 'SSN',
    token: '[REDACTED_SSN]',
    pattern: /\b(?:SSN\s*:?\s*)?\d{3}-\d{2}-\d{4}\b/gi,
  },
  {
    fieldType: 'EMAIL',
    token: '[REDACTED_EMAIL]',
    pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  },
  {
    fieldType: 'MRN',
    token: '[REDACTED_MRN]',
    pattern: /\bMRN-[A-Z0-9-]{3,}\b/gi,
  },
  {
    fieldType: 'MRN',
    token: '[REDACTED_MRN]',
    pattern: /(\bMRN[ \t]*[:#]?[ \t]*)(?!\[REDACTED_)([A-Z0-9][A-Z0-9-]{3,})\b/gi,
    preservePrefixGroup: 1,
  },
  {
    fieldType: 'RX_NUMBER',
    token: '[REDACTED_RX_NUMBER]',
    pattern: /\b(?:RX|OTC)-[A-Z0-9]{4,}(?:-[A-Z0-9]+)?\b/g,
  },
  {
    fieldType: 'RX_NUMBER',
    token: '[REDACTED_RX_NUMBER]',
    pattern:
      /(\b(?:Rx|RX|Prescription)[ \t]*(?:No\.?|Number|#)?[ \t]*[:#-][ \t]*)(?!\[REDACTED_)([A-Z0-9-]{4,})\b/g,
    preservePrefixGroup: 1,
  },
  {
    fieldType: 'PHONE',
    token: '[REDACTED_PHONE]',
    pattern:
      /(\b(?:Phone|Tel|Telephone|Ph|Fax|Cell|Mobile)[ \t]*:[ \t]*)(?!\[REDACTED_)((?:\+?1[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]?\d{3}[-.\s]?\d{4})\b/gi,
    preservePrefixGroup: 1,
  },
  {
    fieldType: 'PHONE',
    token: '[REDACTED_PHONE]',
    pattern: /\b(?:\+?1[-. ]?)?\(\d{3}\)[-. ]?\d{3}[-. ]?\d{4}\b/g,
  },
  {
    fieldType: 'PHONE',
    token: '[REDACTED_PHONE]',
    pattern: /\b(?:\+?1[-. ])?\d{3}[-. ]\d{3}[-. ]\d{4}\b/g,
  },
  {
    fieldType: 'DOB',
    token: '[REDACTED_DOB]',
    pattern:
      /(\b(?:DOB|Date[ \t]+of[ \t]+Birth|Birth[ \t]*Date|D\.O\.B\.)[ \t]*:[ \t]*)(?!\[REDACTED_)((?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4})|(?:\d{4}-\d{2}-\d{2})|(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?[ \t]+\d{1,2},?[ \t]+\d{4}))/gi,
    preservePrefixGroup: 1,
  },
  {
    fieldType: 'DOB',
    token: '[REDACTED_DOB]',
    pattern: /\b(?:0?[1-9]|1[0-2])[/-](?:0?[1-9]|[12]\d|3[01])[/-](?:19|20)\d{2}\b/g,
  },
  {
    fieldType: 'DOB',
    token: '[REDACTED_DOB]',
    pattern: /\b(?:19|20)\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])\b/g,
  },
  {
    fieldType: 'NAME',
    token: '[REDACTED_NAME]',
    pattern:
      /(\b(?:Patient[ \t]+Name|Patient|Pt\.?[ \t]*Name|Name|Member[ \t]+Name)[ \t]*:[ \t]*)(?!\[REDACTED_)([^\n|;]+?)(?=[ \t]*(?:\||;|DOB\b|MRN\b|RX\b|Rx\b|Prescription\b|Phone\b|Address\b|$))/gim,
    preservePrefixGroup: 1,
  },
  {
    fieldType: 'PRESCRIBER',
    token: '[REDACTED_PRESCRIBER]',
    pattern:
      /(\b(?:Prescriber|Provider|Attending|Physician|Ordered[ \t]+By|Prescribed[ \t]+By|Ref[ \t]+MD)[ \t]*:[ \t]*)(?!\[REDACTED_)([^\n|;]+?)(?=[ \t]*(?:\||;|Phone\b|NPI\b|DEA\b|$))/gim,
    preservePrefixGroup: 1,
  },
  {
    fieldType: 'PRESCRIBER',
    token: '[REDACTED_PRESCRIBER]',
    pattern:
      /\bDr\.?[ \t]+[A-Z][a-zA-Z'-]+(?:[ \t]+[A-Z]\.?)?(?:[ \t]+[A-Z][a-zA-Z'-]+)?(?:,[ \t]*(?:MD|DO|NP|PA-C|PA|PharmD|RN))?\b/g,
  },
  {
    fieldType: 'ADDRESS',
    token: '[REDACTED_ADDRESS]',
    pattern:
      /(\b(?:Home[ \t]+Address|Patient[ \t]+Address|Address|Addr\.?)[ \t]*:[ \t]*)(?!\[REDACTED_)([^\n|;]+?)(?=[ \t]*(?:\||;|Phone\b|DOB\b|$))/gim,
    preservePrefixGroup: 1,
  },
];

function sha256Hex(payload) {
  return createHash('sha256').update(String(payload)).digest('hex');
}

function detectResidualPii(payload) {
  const violations = [];
  let residualPiiBytes = 0;

  for (const rule of TEXT_PII_RULES) {
    const regex = new RegExp(rule.pattern.source, rule.pattern.flags);
    let match = regex.exec(payload);
    while (match !== null) {
      const sensitiveValue =
        rule.preservePrefixGroup !== undefined && match[2] !== undefined
          ? match[2].trim()
          : match[0].trim();

      if (sensitiveValue.length > 0 && !sensitiveValue.startsWith('[REDACTED_')) {
        violations.push(`${rule.fieldType}(${sensitiveValue.length} chars)`);
        residualPiiBytes += Buffer.byteLength(sensitiveValue, 'utf8');
      }
      if (match.index === regex.lastIndex) {
        regex.lastIndex += 1;
      }
      match = regex.exec(payload);
    }
  }

  return { violations, residualPiiBytes };
}

function redactTextPii(rawText) {
  let sanitizedText = String(rawText ?? '');
  const redactedFieldSet = new Set();

  for (const rule of TEXT_PII_RULES) {
    const regex = new RegExp(rule.pattern.source, rule.pattern.flags);
    sanitizedText = sanitizedText.replace(regex, (...args) => {
      const fullMatch = String(args[0] ?? '');
      if (rule.preservePrefixGroup !== undefined) {
        const prefix = String(args[rule.preservePrefixGroup] ?? '');
        const value = String(args[rule.preservePrefixGroup + 1] ?? '').trim();
        if (!value || value.startsWith('[REDACTED_')) {
          return fullMatch;
        }
        redactedFieldSet.add(rule.fieldType);
        return `${prefix}${rule.token}`;
      }
      if (fullMatch.includes('[REDACTED_')) {
        return fullMatch;
      }
      redactedFieldSet.add(rule.fieldType);
      return rule.token;
    });
  }

  const residual = detectResidualPii(sanitizedText);
  return {
    sanitizedText,
    redactedFields: Array.from(redactedFieldSet),
    residualPiiBytes: residual.residualPiiBytes,
    violations: residual.violations,
  };
}

// ============================================================================
// Layer 3 — Deterministic Offline US/BD/SG RxNorm Engine
// ============================================================================

const WORD_TO_NUMBER = {
  half: 0.5,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
};

const AMBIGUOUS_SIG_PATTERN =
  /q\s*\?\s*h|\?\?|\[(?:unclear|illegible|glare|smudged|handwritten[^\]]*)\]|\uFFFD/i;

const UNIT_KEYWORDS =
  '(?:tablets?|tabs?|caplets?|capsules?|caps?|softgels?|liqui-?gels?|pills?|patches?|packets?|chewables?|doses?|lozenges?|sprays?|drops?)';

function normalizeToken(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseUnitCount(sig) {
  const rangeRegex = new RegExp(
    `\\b(\\d+(?:\\.\\d+)?)\\s*(?:-|to)\\s*(\\d+(?:\\.\\d+)?)\\s*${UNIT_KEYWORDS}\\b`,
    'i',
  );
  const rangeMatch = sig.match(rangeRegex);
  if (rangeMatch) {
    const high = Number.parseFloat(rangeMatch[2]);
    if (Number.isFinite(high) && high > 0) {
      return { unitsPerDose: high, matched: true };
    }
  }

  const fracRegex = new RegExp(`\\b1\\/2\\s*${UNIT_KEYWORDS}\\b`, 'i');
  if (fracRegex.test(sig)) {
    return { unitsPerDose: 0.5, matched: true };
  }

  const numRegex = new RegExp(`\\b(\\d+(?:\\.\\d+)?)\\s*${UNIT_KEYWORDS}\\b`, 'i');
  const numMatch = sig.match(numRegex);
  if (numMatch) {
    const count = Number.parseFloat(numMatch[1]);
    if (Number.isFinite(count) && count > 0) {
      return { unitsPerDose: count, matched: true };
    }
  }

  const wordRegex = new RegExp(
    `\\b(half|one|two|three|four|five|six)\\s*${UNIT_KEYWORDS}\\b`,
    'i',
  );
  const wordMatch = sig.match(wordRegex);
  if (wordMatch) {
    const mapped = WORD_TO_NUMBER[wordMatch[1].toLowerCase()];
    if (mapped !== undefined) {
      return { unitsPerDose: mapped, matched: true };
    }
  }

  return { unitsPerDose: 1, matched: false };
}

function parseFrequencyPerDay(sig) {
  const hourlyRangeMatch = sig.match(
    /(?:\bevery\s+|\bq\s*)(\d+(?:\.\d+)?)\s*(?:-|to)\s*(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/i,
  );
  if (hourlyRangeMatch) {
    const minHours = Number.parseFloat(hourlyRangeMatch[1]);
    if (Number.isFinite(minHours) && minHours > 0 && minHours <= 24) {
      return { frequencyPerDay: Math.round((24 / minHours) * 100) / 100, matched: true };
    }
  }

  const hourlyMatch = sig.match(/(?:\bevery\s+|\bq\s*)(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/i);
  if (hourlyMatch) {
    const hours = Number.parseFloat(hourlyMatch[1]);
    if (Number.isFinite(hours) && hours > 0 && hours <= 48) {
      return { frequencyPerDay: Math.round((24 / hours) * 100) / 100, matched: true };
    }
  }

  if (/\b(?:qid|q\.i\.d\.|4\s*times\s*(?:daily|a\s*day|per\s*day)|four\s*times\s*(?:daily|a\s*day))\b/i.test(sig)) {
    return { frequencyPerDay: 4, matched: true };
  }
  if (/\b(?:tid|t\.i\.d\.|3\s*times\s*(?:daily|a\s*day|per\s*day)|three\s*times\s*(?:daily|a\s*day))\b/i.test(sig)) {
    return { frequencyPerDay: 3, matched: true };
  }
  if (/\b(?:bid|b\.i\.d\.|twice\s*(?:daily|a\s*day|per\s*day)|2\s*times\s*(?:daily|a\s*day|per\s*day)|two\s*times\s*(?:daily|a\s*day))\b/i.test(sig)) {
    return { frequencyPerDay: 2, matched: true };
  }
  if (/\b(?:qod|every\s*other\s*day)\b/i.test(sig)) {
    return { frequencyPerDay: 0.5, matched: true };
  }
  if (
    /\b(?:qd|q\.d\.|qday|qhs|q\.h\.s\.|qam|qpm|once\s*(?:daily|a\s*day|per\s*day)|daily|every\s*(?:morning|evening|night|day)|at\s*bedtime|nightly)\b/i.test(
      sig,
    )
  ) {
    return { frequencyPerDay: 1, matched: true };
  }

  return { frequencyPerDay: 1, matched: false };
}

function parseExplicitMaxDosesPerDay(sig) {
  const maxRegex = new RegExp(
    `(?:max(?:imum)?|not\\s+to\\s+exceed|do\\s+not\\s+exceed)\\s+(\\d+(?:\\.\\d+)?)\\s*${UNIT_KEYWORDS}?\\s*(?:in\\s*24\\s*(?:hours?|hrs?)|per\\s*day|\\/?day|daily)?`,
    'i',
  );
  const match = sig.match(maxRegex);
  if (match) {
    const val = Number.parseFloat(match[1]);
    if (Number.isFinite(val) && val > 0 && val <= 24) {
      return val;
    }
  }
  return null;
}

function parseSigToDosesPerDay(sig) {
  const cleaned = String(sig ?? '').trim();
  if (!cleaned) {
    return { dosesPerDay: 1, confidence: 0.5, needsHumanReview: true, reviewReason: 'Missing sig.' };
  }
  const hasAmbiguity = AMBIGUOUS_SIG_PATTERN.test(cleaned);
  const unitInfo = parseUnitCount(cleaned);
  const freqInfo = parseFrequencyPerDay(cleaned);
  const explicitMax = parseExplicitMaxDosesPerDay(cleaned);

  let dosesPerDay = Math.round(unitInfo.unitsPerDose * freqInfo.frequencyPerDay * 100) / 100;
  if (explicitMax !== null && dosesPerDay > explicitMax) {
    dosesPerDay = explicitMax;
  }

  if (hasAmbiguity) {
    return {
      dosesPerDay: Math.max(1, dosesPerDay),
      confidence: 0.48,
      needsHumanReview: true,
      reviewReason: 'Ambiguous handwritten or glare-obscured sig notation detected. Human review required.',
    };
  }
  if (!freqInfo.matched && explicitMax !== null) {
    return { dosesPerDay: explicitMax, confidence: 0.85, needsHumanReview: false };
  }
  if (!freqInfo.matched) {
    return {
      dosesPerDay: Math.max(1, unitInfo.unitsPerDose),
      confidence: 0.62,
      needsHumanReview: true,
      reviewReason: 'Unrecognized schedule; defaulted to 1 administration/day pending pharmacist check.',
    };
  }

  return {
    dosesPerDay,
    confidence: unitInfo.matched ? 0.97 : 0.92,
    needsHumanReview: false,
  };
}

function extractComboStrengths(text) {
  const comboMatch = String(text ?? '').match(/\b(\d+(?:\.\d+)?)\s*(?:mg)?\s*[/-]\s*(\d+(?:\.\d+)?)\s*(?:mg)?\b/i);
  if (!comboMatch) return null;
  const first = Number.parseFloat(comboMatch[1]);
  const second = Number.parseFloat(comboMatch[2]);
  if (Number.isFinite(first) && Number.isFinite(second) && first > 0 && second > 0) {
    return [first, second];
  }
  return null;
}

function extractSingleStrengthMg(text) {
  const src = String(text ?? '');
  const mcgMatch = src.match(/\b(\d+(?:\.\d+)?)\s*mcg\b/i);
  if (mcgMatch) {
    const val = Number.parseFloat(mcgMatch[1]);
    if (Number.isFinite(val) && val > 0) return Math.round((val / 1000) * 10000) / 10000;
  }
  const mgMatch = src.match(/\b(\d+(?:\.\d+)?)\s*mg\b/i);
  if (mgMatch) {
    const val = Number.parseFloat(mgMatch[1]);
    if (Number.isFinite(val) && val > 0) return val;
  }
  const gMatch = src.match(/\b(\d+(?:\.\d+)?)\s*(?:g|gm|grams?)\b/i);
  if (gMatch) {
    const val = Number.parseFloat(gMatch[1]);
    if (Number.isFinite(val) && val > 0) return val * 1000;
  }
  return null;
}

function buildBrandCandidates(table) {
  const candidates = [];
  for (const product of table.brandProducts) {
    candidates.push({ term: normalizeToken(product.brandName), product });
    for (const alias of product.aliases) {
      candidates.push({ term: normalizeToken(alias), product });
    }
  }
  candidates.sort((a, b) => b.term.length - a.term.length);
  return candidates;
}

function resolveProduct(text, table, brandCandidates) {
  const normalized = normalizeToken(text);
  for (const candidate of brandCandidates) {
    const rx = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(candidate.term)}(?:$|[^a-z0-9])`, 'i');
    if (rx.test(normalized)) {
      const product = candidate.product;
      let ingredients = product.defaultComponents.map((c) => ({
        name: c.genericName.toLowerCase(),
        strengthMg: c.strengthMg,
      }));
      if (ingredients.length === 2) {
        const combo = extractComboStrengths(text);
        if (combo) {
          ingredients = [
            { name: ingredients[0].name, strengthMg: combo[0] },
            { name: ingredients[1].name, strengthMg: combo[1] },
          ];
        }
      } else if (ingredients.length === 1) {
        const single = extractSingleStrengthMg(text);
        if (single !== null) {
          ingredients = [{ name: ingredients[0].name, strengthMg: single }];
        }
      }
      return {
        canonicalBrandName: product.brandName,
        ingredients,
        rxcui: product.rxcui,
        originRegion: product.region ?? 'US',
        whoInnName: product.whoInnName ?? ingredients.map((i) => i.name).join(' / '),
        equivalents: product.equivalents ?? { US: product.brandName },
        matched: true,
        confidence: 0.98,
      };
    }
  }

  // Fallback: direct generic/synonym match
  const matchedIngredients = [];
  const seen = new Set();
  const explicitSingle = extractSingleStrengthMg(text);
  for (const ing of table.ingredients) {
    const terms = [ing.genericName, ...ing.synonyms].map(normalizeToken);
    const found = terms.some((term) =>
      new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(term)}(?:$|[^a-z0-9])`, 'i').test(normalized),
    );
    if (found && !seen.has(ing.genericName.toLowerCase())) {
      seen.add(ing.genericName.toLowerCase());
      matchedIngredients.push({
        name: ing.genericName.toLowerCase(),
        strengthMg: explicitSingle ?? 0,
      });
    }
  }
  if (matchedIngredients.length > 0) {
    return {
      canonicalBrandName: text.trim(),
      ingredients: matchedIngredients,
      rxcui: null,
      originRegion: 'GLOBAL',
      whoInnName: matchedIngredients.map((i) => i.name).join(' / '),
      equivalents: {},
      matched: true,
      confidence: explicitSingle !== null ? 0.9 : 0.7,
    };
  }

  return {
    canonicalBrandName: text.trim() || 'Unrecognized Medication',
    ingredients: [],
    rxcui: null,
    originRegion: 'GLOBAL',
    whoInnName: 'unrecognized',
    equivalents: {},
    matched: false,
    confidence: 0.45,
  };
}

function stripRedactedHeaders(sanitizedText) {
  return sanitizedText
    .replace(
      /\b(?:Patient(?:\s+Name)?|Pt\.?\s*Name|Name|Member\s+Name|DOB|Date\s+of\s+Birth|Phone|Tel|Address|Prescriber|MRN|Rx(?:\s+Number)?)\s*:\s*\[REDACTED_[A-Z_]+\]/gi,
      ' ',
    )
    .replace(/\[REDACTED_[A-Z_]+\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function reconcileMedications(items, table) {
  const alerts = [];
  const totals = new Map();
  const ingredientToItems = new Map();

  for (const item of items) {
    for (const ing of item.genericIngredients) {
      const key = ing.name.toLowerCase();
      const contrib = ing.strengthMg * item.dosesPerDay;
      const prev = totals.get(key) ?? { mg: 0, itemIds: [] };
      prev.mg += contrib;
      if (!prev.itemIds.includes(item.id)) prev.itemIds.push(item.id);
      totals.set(key, prev);

      const list = ingredientToItems.get(key) ?? [];
      list.push(item);
      ingredientToItems.set(key, list);
    }
  }

  const ingredientSummaries = [];
  for (const [ingredient, agg] of totals.entries()) {
    const rule = table.ingredients.find((e) => e.genericName.toLowerCase() === ingredient);
    const ceilingMg = rule?.dailyCeilingMg ?? 4000;
    const warningThresholdMg = rule?.warningThresholdMg ?? Math.round(ceilingMg * 0.75);
    const cumulativeDailyMg = Math.round(agg.mg * 100) / 100;
    const involvedNames = items
      .filter((i) => agg.itemIds.includes(i.id))
      .map((i) => `${i.brandName} (${i.originRegion})`)
      .join(' + ');

    ingredientSummaries.push({
      ingredient,
      displayName: rule?.displayName ?? ingredient,
      cumulativeDailyMg,
      ceilingMg,
      percentOfCeiling: ceilingMg > 0 ? Math.round((cumulativeDailyMg / ceilingMg) * 100) : 0,
      itemIds: agg.itemIds,
    });

    if (cumulativeDailyMg > ceilingMg) {
      const excessMg = Math.round((cumulativeDailyMg - ceilingMg) * 100) / 100;
      alerts.push({
        severity: 'CRITICAL',
        ruleId: `RXN-CEIL-${ingredient.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`,
        activeIngredient: ingredient,
        title: `Critical Daily Ceiling Breach: ${rule?.displayName ?? ingredient} (${cumulativeDailyMg.toLocaleString()} mg / ${ceilingMg.toLocaleString()} mg max)`,
        description: `${involvedNames} delivers ${cumulativeDailyMg.toLocaleString()} mg/day of ${ingredient}, exceeding the ${ceilingMg.toLocaleString()} mg/day FDA adult ceiling by +${excessMg.toLocaleString()} mg/day (${rule?.riskCategory ?? 'TOXICITY_RISK'}).`,
        cumulativeDailyMg,
        ceilingMg,
        conflictingItemIds: agg.itemIds,
      });
    } else if (agg.itemIds.length >= 2) {
      const highRisk =
        rule?.riskCategory === 'ANTICOAGULATION_BLEEDING' ||
        rule?.riskCategory === 'OPIOID_RESPIRATORY_DEPRESSION' ||
        rule?.riskCategory === 'HEPATOTOXICITY';
      alerts.push({
        severity: highRisk ? 'CRITICAL' : 'WARNING',
        ruleId: `RXN-EXACT-DUP-${ingredient.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`,
        activeIngredient: ingredient,
        title: `Duplicate Active Ingredient: ${rule?.displayName ?? ingredient}`,
        description: `${involvedNames} share active ingredient ${ingredient} (${cumulativeDailyMg.toLocaleString()} mg/day vs ${ceilingMg.toLocaleString()} mg/day ceiling). Confirm single active bottle.`,
        cumulativeDailyMg,
        ceilingMg,
        conflictingItemIds: agg.itemIds,
      });
    } else if (warningThresholdMg > 0 && cumulativeDailyMg > warningThresholdMg) {
      alerts.push({
        severity: 'WARNING',
        ruleId: `RXN-WARN-${ingredient.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`,
        activeIngredient: ingredient,
        title: `High Daily Exposure Warning: ${rule?.displayName ?? ingredient} (${cumulativeDailyMg.toLocaleString()} mg/day)`,
        description: `${involvedNames} approaches the ${ceilingMg.toLocaleString()} mg/day ceiling for ${ingredient}.`,
        cumulativeDailyMg,
        ceilingMg,
        conflictingItemIds: agg.itemIds,
      });
    }
  }

  // Therapeutic class duplicates
  for (const classRule of table.therapeuticClassDuplicates) {
    const classSet = new Set(classRule.ingredients.map((i) => i.toLowerCase()));
    const matchingItems = items.filter((item) =>
      item.genericIngredients.some((ing) => classSet.has(ing.name.toLowerCase())),
    );
    if (matchingItems.length >= 2) {
      const involvedNames = matchingItems.map((i) => `${i.brandName} (${i.originRegion})`).join(' + ');
      alerts.push({
        severity: classRule.severity,
        ruleId: classRule.ruleId,
        activeIngredient: classRule.className,
        title: `Therapeutic Class Duplication: ${classRule.className}`,
        description: `${involvedNames}: ${classRule.summary}`,
        cumulativeDailyMg: 0,
        ceilingMg: 0,
        conflictingItemIds: matchingItems.map((i) => i.id),
      });
    }
  }

  // Deterministic drug-drug interaction pairs
  for (const pair of table.interactionPairs) {
    const itemsA = ingredientToItems.get(pair.ingredientA.toLowerCase()) ?? [];
    const itemsB = ingredientToItems.get(pair.ingredientB.toLowerCase()) ?? [];
    if (itemsA.length > 0 && itemsB.length > 0) {
      const involved = Array.from(new Set([...itemsA, ...itemsB]));
      const involvedNames = involved.map((i) => `${i.brandName} (${i.originRegion})`).join(' + ');
      alerts.push({
        severity: pair.severity,
        ruleId: pair.ruleId,
        activeIngredient: `${pair.ingredientA} + ${pair.ingredientB}`,
        title: pair.title,
        description: `${involvedNames}: ${pair.mechanismSummary} ${pair.caregiverActionPrompt}`,
        cumulativeDailyMg: 0,
        ceilingMg: 0,
        conflictingItemIds: involved.map((i) => i.id),
      });
    }
  }

  const rank = { CRITICAL: 0, WARNING: 1, INFO: 2 };
  alerts.sort((a, b) => rank[a.severity] - rank[b.severity] || b.cumulativeDailyMg - a.cumulativeDailyMg);
  ingredientSummaries.sort((a, b) => b.percentOfCeiling - a.percentOfCeiling);

  return { alerts, ingredientSummaries };
}

// ============================================================================
// CLI Entrypoint
// ============================================================================

const DEMO_REGIMEN = [
  'Patient: Eleanor Vance DOB: 04/12/1949 Phone: (555) 555-0148 NORCO 5/325 MG — Take 1 tablet every 6 hours',
  'Patient: Tariq Hasan RX NUMBER: RX-BD-44109 NAPA EXTEND 665 MG — Take 2 tablets every 8 hours',
  'COUMADIN 5 MG — Take 1 tablet once daily at bedtime',
  'CARDIPRIN 100 MG — Take 1 tablet once daily after breakfast',
];

function printUsage() {
  console.log(`MedLedger Hybrid — Zero-Key Offline Medication Reconciliation CLI (US / BD / SG)

Usage:
  node scripts/medledger-check.mjs "Norco 5/325 q6h" "Napa Extend 665 mg 2 tabs q8h"
  node scripts/medledger-check.mjs --demo
  node scripts/medledger-check.mjs --json "Norco 5/325 q6h" "Napa Extend 665 mg 2 tabs q8h"

Options:
  --demo   Run built-in cross-border demo (US Norco + BD Napa Extend + US Coumadin + SG Cardiprin)
  --json   Output machine-readable JSON (ideal for CI/CD safety pipelines)
  --help   Show this help message
`);
}

function runCli() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    printUsage();
    process.exit(0);
  }

  const jsonMode = args.includes('--json');
  const demoMode = args.includes('--demo');
  const rawInputs = demoMode
    ? DEMO_REGIMEN
    : args.filter((a) => !a.startsWith('--'));

  if (rawInputs.length === 0) {
    console.error('Error: Provide at least one medication string or pass --demo.');
    process.exit(1);
  }

  const startedAt = performance.now();
  const table = JSON.parse(fs.readFileSync(RXNORM_TABLE_PATH, 'utf8'));
  const brandCandidates = buildBrandCandidates(table);

  const allRedactedFields = new Set();
  let totalResidualPiiBytes = 0;

  const items = rawInputs.map((rawInput, idx) => {
    const pii = redactTextPii(rawInput);
    totalResidualPiiBytes += pii.residualPiiBytes;
    for (const f of pii.redactedFields) allRedactedFields.add(f);

    let clinicalText = stripRedactedHeaders(pii.sanitizedText);
    let resolved = clinicalText ? resolveProduct(clinicalText, table, brandCandidates) : null;

    // If a greedy single-line "Patient: <Name> <Drug>" scrubbed the drug token too,
    // recover strictly via the static local offline RxNorm dictionary (zero PII echoed).
    if (!resolved || !resolved.matched) {
      const dictProbe = resolveProduct(rawInput, table, brandCandidates);
      if (dictProbe.matched) {
        resolved = dictProbe;
        clinicalText = `${dictProbe.canonicalBrandName} ${clinicalText}`.trim();
      } else if (!resolved) {
        resolved = {
          canonicalBrandName: clinicalText || 'Unrecognized Medication',
          ingredients: [],
          rxcui: null,
          originRegion: 'GLOBAL',
          whoInnName: 'unrecognized',
          equivalents: {},
          matched: false,
          confidence: 0.45,
        };
      }
    }

    const sigTarget = clinicalText || pii.sanitizedText;
    const sigParsed = parseSigToDosesPerDay(sigTarget);
    const dailyTotalMg = resolved.ingredients.reduce(
      (sum, ing) => sum + Math.round(ing.strengthMg * sigParsed.dosesPerDay * 100) / 100,
      0,
    );
    const confidence = Math.round(Math.min(resolved.confidence, sigParsed.confidence) * 100) / 100;

    return {
      id: `cli-med-${idx + 1}`,
      sanitizedInput: pii.sanitizedText,
      brandName: resolved.canonicalBrandName,
      originRegion: resolved.originRegion,
      whoInnName: resolved.whoInnName,
      rxcui: resolved.rxcui,
      internationalEquivalents: resolved.equivalents,
      genericIngredients: resolved.ingredients,
      dosesPerDay: sigParsed.dosesPerDay,
      dailyTotalMg: Math.round(dailyTotalMg * 100) / 100,
      confidence,
      needsHumanReview: !resolved.matched || sigParsed.needsHumanReview || confidence < 0.75,
      reviewReason: sigParsed.reviewReason ?? (!resolved.matched ? 'Brand not in offline RxNorm table.' : undefined),
      redactedPiiFields: pii.redactedFields,
    };
  });

  if (totalResidualPiiBytes > 0) {
    console.error(`PII EGRESS FIREWALL VIOLATION: ${totalResidualPiiBytes} residual PII bytes detected.`);
    process.exit(2);
  }

  const { alerts, ingredientSummaries } = reconcileMedications(items, table);

  const timestamp = new Date().toISOString();
  const sanitizedPayloadObj = {
    mode: 'ON_DEVICE',
    engine: 'DETERMINISTIC_LOCAL_CLI',
    corpusVersion: table.version,
    redactedPiiFields: Array.from(allRedactedFields),
    items: items.map((i) => ({
      brandName: i.brandName,
      originRegion: i.originRegion,
      whoInnName: i.whoInnName,
      rxcui: i.rxcui,
      genericIngredients: i.genericIngredients,
      dosesPerDay: i.dosesPerDay,
      dailyTotalMg: i.dailyTotalMg,
    })),
    alertRuleIds: alerts.map((a) => a.ruleId),
  };
  const sanitizedPayloadJson = JSON.stringify(sanitizedPayloadObj);

  // Double-check zero PII on outbound audit payload
  const auditResidual = detectResidualPii(sanitizedPayloadJson);
  if (auditResidual.residualPiiBytes > 0) {
    console.error('PII EGRESS FIREWALL VIOLATION in audit receipt.');
    process.exit(2);
  }

  const sequenceNumber = 1;
  const previousHash = AUDIT_CHAIN_GENESIS_HASH;
  const operation = demoMode ? 'CLI_OFFLINE_CROSS_BORDER_DEMO' : 'CLI_OFFLINE_RECONCILE';
  const payloadSha256 = sha256Hex(
    `${sequenceNumber}|${previousHash}|${timestamp}|ON_DEVICE|${operation}|${sanitizedPayloadJson}`,
  );

  const executionTimeMs = Math.round((performance.now() - startedAt) * 100) / 100;

  const output = {
    tool: 'medledger-check',
    version: table.version,
    mode: 'ON_DEVICE',
    networkEgressBytes: 0,
    piiBytesSent: 0,
    redactedPiiFields: Array.from(allRedactedFields),
    executionTimeMs,
    items,
    ingredientDailyTotals: ingredientSummaries,
    alerts,
    status: alerts.some((a) => a.severity === 'CRITICAL')
      ? 'CRITICAL_ALERTS'
      : alerts.some((a) => a.severity === 'WARNING')
        ? 'WARNINGS'
        : 'SAFE_NO_CONFLICTS',
    auditReceipt: {
      sequenceNumber,
      previousHash,
      timestamp,
      mode: 'ON_DEVICE',
      operation,
      piiBytesSent: 0,
      totalBytesSent: 0,
      payloadSha256,
    },
    disclaimer:
      'Non-diagnostic informational label reconciliation check. Confirm all discrepancies with a licensed pharmacist or prescriber.',
  };

  if (jsonMode) {
    console.log(JSON.stringify(output, null, 2));
    return;
  }

  // Crisp terminal report
  console.log('========================================================================');
  console.log(' MedLedger Hybrid — Zero-Key Offline Cross-Border Reconciliation CLI');
  console.log('========================================================================');
  console.log(
    ` Mode: ON_DEVICE (0 B network egress · 0 B PHI) | Time: ${executionTimeMs.toFixed(2)} ms | PII Scrubbed: ${
      output.redactedPiiFields.length > 0 ? output.redactedPiiFields.join(', ') : 'None present'
    }`,
  );
  console.log('------------------------------------------------------------------------');
  console.log(' PARSED MEDICATIONS (US / BD / SG WHO INN -> CANONICAL RXNORM):');
  for (const item of items) {
    const ingStr =
      item.genericIngredients.length > 0
        ? item.genericIngredients.map((g) => `${g.name} ${g.strengthMg} mg`).join(' + ')
        : 'UNRECOGNIZED (Pharmacist Review Required)';
    const equivs = item.internationalEquivalents;
    const equivStr =
      equivs && (equivs.US || equivs.BD || equivs.SG)
        ? `   Equivalents -> US: ${equivs.US ?? '—'} | BD: ${equivs.BD ?? '—'} | SG: ${equivs.SG ?? '—'}`
        : '';
    console.log(
      `  • ${item.brandName} [${item.originRegion}] | WHO INN: ${item.whoInnName} | Active: ${ingStr}`,
    );
    console.log(
      `    Schedule: ${item.dosesPerDay} units/day -> ${item.dailyTotalMg.toLocaleString()} mg/day | Conf: ${Math.round(item.confidence * 100)}%${
        item.needsHumanReview ? ' [REVIEW GATE]' : ''
      }`,
    );
    if (equivStr) console.log(equivStr);
  }

  console.log('------------------------------------------------------------------------');
  console.log(' 24-HOUR CUMULATIVE ACTIVE-INGREDIENT TOTALS:');
  for (const s of ingredientSummaries) {
    const flag = s.cumulativeDailyMg > s.ceilingMg ? ' [CRITICAL BREACH]' : s.percentOfCeiling >= 75 ? ' [HIGH]' : ' [OK]';
    console.log(
      `  • ${s.displayName}: ${s.cumulativeDailyMg.toLocaleString()} mg/day / ${s.ceilingMg.toLocaleString()} mg ceiling (${s.percentOfCeiling}%)${flag}`,
    );
  }

  console.log('------------------------------------------------------------------------');
  if (alerts.length === 0) {
    console.log(' [SAFE] No ceiling breaches, duplicate classes, or deterministic FDA interactions detected.');
  } else {
    console.log(` DETERMINISTIC SAFETY ALERTS (${alerts.length}):`);
    for (const alert of alerts) {
      console.log(`  [${alert.severity}] ${alert.ruleId} — ${alert.title}`);
      console.log(`     ${alert.description}`);
    }
  }

  console.log('------------------------------------------------------------------------');
  console.log(` SHA-256 Audit Receipt : ${output.auditReceipt.payloadSha256}`);
  console.log(` Previous Chain Hash   : ${output.auditReceipt.previousHash} (seq #${output.auditReceipt.sequenceNumber})`);
  console.log('========================================================================');
}

runCli();
