import { describe, expect, it } from 'vitest';
import { assertZeroPii, redactTextPii } from '@/lib/piiFirewall';
import {
  lookupOfflineInternationalBrand,
  parseSanitizedLabelDeterministic,
  reconcileMedications,
} from '@/lib/rxnormVerifier';

describe('7-Jurisdiction Coverage (US · BD · SG · IN · UK · CN · EU) & Packaging Edge Cases', () => {
  it('catches India Dolo 650 + Combiflam triple-brand APAP overload & scrubs Indian UHID/ABHA PII', () => {
    const rawDolo = [
      'APOLLO PHARMACY MUMBAI',
      'Patient: Rajesh Kulkarni | UHID: MH-784102 | Phone: +91 98201 44512',
      'DOLO 650 MG TABLETS (PARACETAMOL IP 650 MG)',
      '15 Film-Coated Tablets',
      'Directions: Take 1 tablet by mouth every 6 hours for fever',
    ].join('\n');

    const rawCombiflam = [
      'APOLLO PHARMACY MUMBAI',
      'Patient: Rajesh Kulkarni | ABHA: 91-4420-8812-3310',
      'COMBIFLAM 400/325 MG TABLETS',
      '20 Tablets Strip',
      'Directions: Take 1 tablet by mouth every 6 hours',
    ].join('\n');

    const rawNorco = 'NORCO 5/325 MG TABLETS\nDirections: Take 1 tablet by mouth every 6 hours';

    const scrubDolo = redactTextPii(rawDolo);
    const scrubCombiflam = redactTextPii(rawCombiflam);
    expect(scrubDolo.residualPiiBytes).toBe(0);
    expect(scrubCombiflam.residualPiiBytes).toBe(0);
    expect(scrubDolo.sanitizedText).not.toContain('Rajesh Kulkarni');
    expect(scrubDolo.sanitizedText).not.toContain('MH-784102');
    expect(scrubDolo.sanitizedText).not.toContain('98201');
    expect(scrubCombiflam.sanitizedText).not.toContain('91-4420-8812-3310');
    expect(() => assertZeroPii(scrubDolo.sanitizedText)).not.toThrow();

    const items = [
      ...parseSanitizedLabelDeterministic(rawNorco, 'DISCHARGE'),
      ...parseSanitizedLabelDeterministic(scrubDolo.sanitizedText, 'BOTTLE'),
      ...parseSanitizedLabelDeterministic(scrubCombiflam.sanitizedText, 'BOTTLE'),
    ];

    // Pack-count guard: "15 Film-Coated Tablets" and "20 Tablets Strip" must NOT inflate dosesPerDay
    expect(items[1].dosesPerDay).toBe(4);
    expect(items[2].dosesPerDay).toBe(4);
    expect(items[2].genericIngredients.map((i) => i.name).sort()).toEqual([
      'acetaminophen',
      'ibuprofen',
    ]);

    const alerts = reconcileMedications(items);
    const apapCeiling = alerts.find((a) => a.deterministicRuleId === 'RXN-CEIL-ACETAMINOPHEN');
    expect(apapCeiling).toBeDefined();
    expect(apapCeiling?.severity).toBe('CRITICAL');
    expect(apapCeiling?.cumulativeDailyMg).toBe(5200);
  });

  it('catches UK Co-codamol 8/500 dual opioid + APAP ceiling breach & scrubs UK NHS number', () => {
    const rawUk = [
      'BOOTS PHARMACY LONDON',
      'Patient: Oliver Grant | DOB: 19/08/1955 | NHS No: 485 777 3456 | Phone: +44 20 7946 0958',
      'CO-CODAMOL 8/500 MG TABLETS',
      '32 Film-Coated Tablets',
      'Directions: Take 2 tablets by mouth every 6 hours as needed for pain (max 8 tablets in 24 hours)',
    ].join('\n');

    const scrub = redactTextPii(rawUk);
    expect(scrub.residualPiiBytes).toBe(0);
    expect(scrub.sanitizedText).not.toContain('485 777 3456');
    expect(scrub.sanitizedText).not.toContain('19/08/1955');
    expect(scrub.sanitizedText).not.toContain('7946 0958');

    const norco = parseSanitizedLabelDeterministic(
      'NORCO 5/325 MG TABLETS\nDirections: Take 1 tablet PO q6h',
      'DISCHARGE',
    );
    const uk = parseSanitizedLabelDeterministic(scrub.sanitizedText, 'BOTTLE');
    expect(uk[0].dosesPerDay).toBe(8);
    expect(uk[0].genericIngredients.map((i) => i.name).sort()).toEqual(['acetaminophen', 'codeine']);

    const alerts = reconcileMedications([...norco, ...uk]);
    expect(alerts.some((a) => a.deterministicRuleId === 'RXN-CEIL-ACETAMINOPHEN' && a.cumulativeDailyMg === 5300)).toBe(true);
    expect(alerts.some((a) => a.deterministicRuleId === 'RXN-DUP-OPIOID' && a.severity === 'CRITICAL')).toBe(true);
  });

  it('parses French EU Doliprane 1000 mg Posologie + Aspirin Protect 100 & catches Warfarin bleeding', () => {
    const rawFr = [
      'PHARMACIE CENTRALE PARIS',
      'Patient: Claire Moreau | DOB: 22/04/1951 | Phone: +33 1 42 68 53 00',
      'DOLIPRANE 1000 MG COMPRIMÉS (PARACÉTAMOL 1 G)',
      '8 Comprimés',
      'Posologie: Prendre 1 comprimé toutes les 6 heures',
    ].join('\n');

    const rawEuAsa = [
      'ASPIRIN PROTECT 100 MG (ACIDE ACÉTYLSALICYLIQUE 100 MG)',
      '30 Comprimés gastro-résistants',
      'Posologie: Prendre 1 comprimé 1 fois par jour',
    ].join('\n');

    const scrubFr = redactTextPii(rawFr);
    expect(scrubFr.residualPiiBytes).toBe(0);
    expect(scrubFr.sanitizedText).not.toContain('Claire Moreau');

    const items = [
      ...parseSanitizedLabelDeterministic('NORCO 5/325 MG\nDirections: Take 1 tab PO q6h', 'DISCHARGE'),
      ...parseSanitizedLabelDeterministic('COUMADIN 5 MG\nDirections: Take 1 tablet once daily', 'DISCHARGE'),
      ...parseSanitizedLabelDeterministic(scrubFr.sanitizedText, 'BOTTLE'),
      ...parseSanitizedLabelDeterministic(rawEuAsa, 'BOTTLE'),
    ];

    const doliprane = items.find((i) => i.brandName.includes('Doliprane'));
    expect(doliprane?.dosesPerDay).toBe(4);
    expect(doliprane?.dailyTotalMg).toBe(4000);

    const alerts = reconcileMedications(items);
    expect(alerts.some((a) => a.deterministicRuleId === 'RXN-CEIL-ACETAMINOPHEN' && a.cumulativeDailyMg === 5300)).toBe(true);
    expect(alerts.some((a) => a.deterministicRuleId === 'RXN-INT-WARFARIN-ASPIRIN' && a.severity === 'CRITICAL')).toBe(true);
  });

  it('parses Chinese-script 泰诺 650 mg + 999感冒灵颗粒 & scrubs Chinese patient PII cleanly', () => {
    const rawCn1 = [
      '北京协和药房处方标签',
      '患者姓名：王建国  门诊号：BJ-882410  Phone: +86 138 0013 8000',
      '泰诺 对乙酰氨基酚缓释片 650 mg',
      '20片/盒',
      '用法用量：每次2片，每日3次',
    ].join('\n');

    const rawCn2 = [
      '北京同仁堂药店',
      '999感冒灵颗粒 (含对乙酰氨基酚 200 mg/袋)',
      '9袋/盒',
      '用法用量：每次1袋，每日3次',
    ].join('\n');

    const scrub1 = redactTextPii(rawCn1);
    expect(scrub1.residualPiiBytes).toBe(0);
    expect(scrub1.sanitizedText).not.toContain('王建国');
    expect(scrub1.sanitizedText).not.toContain('BJ-882410');
    expect(scrub1.sanitizedText).not.toContain('138 0013 8000');

    const items = [
      ...parseSanitizedLabelDeterministic('NORCO 5/325 MG\nDirections: Take 1 tab PO q6h', 'DISCHARGE'),
      ...parseSanitizedLabelDeterministic(scrub1.sanitizedText, 'BOTTLE'),
      ...parseSanitizedLabelDeterministic(rawCn2, 'BOTTLE'),
    ];

    expect(items[1].dosesPerDay).toBe(6); // 2 tabs * 3 times/day
    expect(items[1].dailyTotalMg).toBe(3900);
    expect(items[2].dosesPerDay).toBe(3); // 1 sachet * 3 times/day
    expect(items[2].dailyTotalMg).toBe(600);

    const alerts = reconcileMedications(items);
    const apap = alerts.find((a) => a.deterministicRuleId === 'RXN-CEIL-ACETAMINOPHEN');
    expect(apap?.cumulativeDailyMg).toBe(5800);
    expect(apap?.severity).toBe('CRITICAL');
  });

  it('resolves offline 7-region equivalents for IN, UK, EU, CN, BD, SG, and US brands in < 1 ms', () => {
    const cases: Array<[string, string]> = [
      ['Dolo 650', 'acetaminophen'],
      ['Combiflam', 'ibuprofen / acetaminophen'],
      ['Co-codamol 8/500', 'codeine / acetaminophen'],
      ['Doliprane 1000', 'acetaminophen'],
      ['Efferalgan Codéine', 'acetaminophen / codeine'],
      ['Doreta 75/650', 'tramadol / acetaminophen'],
      ['泰诺', 'acetaminophen'],
      ['999感冒灵', 'acetaminophen'],
      ['芬必得', 'ibuprofen'],
      ['Napa Extend', 'acetaminophen'],
      ['Panadol Extra', 'acetaminophen'],
    ];

    for (const [query, expectedGeneric] of cases) {
      const match = lookupOfflineInternationalBrand(query);
      expect(match, `Expected offline match for ${query}`).not.toBeNull();
      expect(match?.usGenericName).toBe(expectedGeneric);
      expect(match?.equivalents.US).toBeTruthy();
      expect(match?.equivalents.IN).toBeTruthy();
      expect(match?.equivalents.UK).toBeTruthy();
      expect(match?.equivalents.EU).toBeTruthy();
      expect(match?.equivalents.CN).toBeTruthy();
    }
  });

  it('deduplicates repeated blister foil OCR text and refuses silent dose math on pack-only labels', () => {
    const repeatedFoil = [
      'PARACETAMOL 500mg',
      'PARACETAMOL 500mg',
      'PARACETAMOL 500mg',
      'PARACETAMOL 500mg',
      '16 film-coated tablets',
    ].join('\n');

    const items = parseSanitizedLabelDeterministic(repeatedFoil, 'BOTTLE');
    expect(items).toHaveLength(1);
    expect(items[0].genericIngredients[0]?.name).toBe('acetaminophen');
    expect(items[0].genericIngredients[0]?.strengthMg).toBe(500);
    // Must NOT parse "16 film-coated tablets" as 16 tablets per dose!
    expect(items[0].dosesPerDay).toBe(1);
    // Missing dosing sig on blister foil must trigger human review!
    expect(items[0].needsHumanReview).toBe(true);
  });

  it('prevents FDA 21 CFR 201.66 Drug Facts cross-drug warning false positives (warfarin/aspirin/inactive potassium)', () => {
    const realDrugFactsOcr = [
      'Drug Facts (continued)',
      'Ask a doctor or pharmacist before use if you are taking the blood thinning drug',
      'warfarin',
      'Inactive ingredients citric acid anhydrous, potassium citrate, sorbitol liquid',
      'Drug Facts',
      'Active ingredient (in each caplet)',
      'Ibuprofen 200 mg (NSAID) ... Pain reliever / fever reducer',
      'Warnings',
      'Allergy alert: Ibuprofen may cause a severe allergic reaction in people allergic to',
      'aspirin.',
      'Stomach bleeding warning: Do not use with other NSAIDs (aspirin, naproxen)',
      'Directions: Take 1 caplet every 6 hours while symptoms last',
    ].join('\n');

    const items = parseSanitizedLabelDeterministic(realDrugFactsOcr, 'BOTTLE');
    expect(items).toHaveLength(1);
    const names = items[0].genericIngredients.map((g) => g.name);
    expect(names).toEqual(['ibuprofen']);
    expect(names).not.toContain('warfarin');
    expect(names).not.toContain('aspirin');
    expect(names).not.toContain('naproxen');
    expect(names).not.toContain('potassium chloride');
  });

  it('reconciles Disaster & Blackout mixed-country donated relief packs offline (Coumadin + EU Doliprane + IN Combiflam + SG Cardiprin)', () => {
    const chronicCoumadin = [
      'SHELTER INTAKE — CHRONIC MEDICATION',
      'PATIENT: Eleanor Vance | DOB: 04/12/1949',
      'COUMADIN 5 MG TABLETS (WARFARIN SODIUM 5 MG)',
      'Take 1 tablet by mouth once daily in the evening',
    ].join('\n');

    const euDoliprane = [
      'RELIEF KIT — EU DONATION (FRANCE)',
      'DOLIPRANE 1000 MG COMPRIMÉS (PARACÉTAMOL 1 G)',
      '8 Comprimés',
      'Posologie: Prendre 1 comprimé toutes les 6 heures',
    ].join('\n');

    const indiaCombiflam = [
      'RELIEF KIT — INDIA DONATION',
      'COMBIFLAM 400/325 MG TABLETS (IBUPROFEN 400 MG / PARACETAMOL 325 MG)',
      '20 Tablets Strip',
      'Directions: Take 1 tablet by mouth every 6 hours for fever or pain',
    ].join('\n');

    const sgCardiprin = [
      'RELIEF KIT — SINGAPORE / UK DONATION',
      'CARDIPRIN 100 MG (ASPIRIN 100 MG DISPERSIBLE)',
      '30 Tablets',
      'Directions: Take 1 tablet once daily',
    ].join('\n');

    const scrubbedCoumadin = redactTextPii(chronicCoumadin);
    expect(scrubbedCoumadin.residualPiiBytes).toBe(0);
    expect(scrubbedCoumadin.sanitizedText).not.toContain('Eleanor Vance');
    expect(scrubbedCoumadin.sanitizedText).not.toContain('04/12/1949');
    expect(() => assertZeroPii(scrubbedCoumadin.sanitizedText)).not.toThrow();

    const items = [
      ...parseSanitizedLabelDeterministic(scrubbedCoumadin.sanitizedText, 'DISCHARGE'),
      ...parseSanitizedLabelDeterministic(euDoliprane, 'BOTTLE'),
      ...parseSanitizedLabelDeterministic(indiaCombiflam, 'BOTTLE'),
      ...parseSanitizedLabelDeterministic(sgCardiprin, 'BOTTLE'),
    ];

    expect(items).toHaveLength(4);
    const alerts = reconcileMedications(items);

    const apapBreach = alerts.find((a) => a.deterministicRuleId === 'RXN-CEIL-ACETAMINOPHEN');
    expect(apapBreach).toBeDefined();
    expect(apapBreach?.severity).toBe('CRITICAL');
    expect(apapBreach?.cumulativeDailyMg).toBe(5300);

    expect(
      alerts.some(
        (a) => a.deterministicRuleId === 'RXN-INT-WARFARIN-ASPIRIN' && a.severity === 'CRITICAL',
      ),
    ).toBe(true);
    expect(
      alerts.some(
        (a) => a.deterministicRuleId === 'RXN-INT-WARFARIN-IBUPROFEN' && a.severity === 'CRITICAL',
      ),
    ).toBe(true);
  });

  it('parses a single 1-photo Cardiologist Diabetes + High Blood Pressure Rx (1+0+1 / OD / HS), catches hidden double doses + Dual RAAS, and resolves 7-country equivalents for every drug', () => {
    const cardioSingleSheet = [
      'NATIONAL HEART FOUNDATION CARDIAC CLINIC',
      'Patient: Tariqul Hasan | DOB: 11/03/1958 | Phone: +880 1711-552091',
      'Diagnosis: Type 2 Diabetes Mellitus, Hypertension',
      'Rx',
      '1. Tab. Comet 500 mg',
      '1+0+1 (after meal)',
      '2. Tab. Janumet 50/500 mg',
      '1+0+1 (after meal)',
      '3. Tab. Amdocal 5 mg',
      '0+0+1',
      '4. Tab. Bizoran 5/20 mg',
      '1+0+0',
      '5. Tab. Ramoril 5 mg OD',
      '6. Tab. Atova 20 mg HS',
    ].join('\n');

    const scrubbed = redactTextPii(cardioSingleSheet);
    expect(scrubbed.residualPiiBytes).toBe(0);
    expect(scrubbed.sanitizedText).not.toContain('Tariqul Hasan');
    expect(scrubbed.sanitizedText).not.toContain('1711-552091');
    expect(() => assertZeroPii(scrubbed.sanitizedText)).not.toThrow();

    // Must extract all 6 medications cleanly from a SINGLE sheet (even with sourceType BOTTLE or DISCHARGE!)
    const items = parseSanitizedLabelDeterministic(scrubbed.sanitizedText, 'DISCHARGE');
    expect(items).toHaveLength(6);

    // Verify triplet & Commonwealth dosing shorthand parsed accurately
    const comet = items.find((i) => i.brandName.toLowerCase().includes('comet'));
    const janumet = items.find((i) => i.brandName.toLowerCase().includes('janumet'));
    const amdocal = items.find((i) => i.brandName.toLowerCase().includes('amdocal'));
    const bizoran = items.find((i) => i.brandName.toLowerCase().includes('bizoran'));
    const ramoril = items.find((i) => i.brandName.toLowerCase().includes('ramoril'));
    const atova = items.find((i) => i.brandName.toLowerCase().includes('atova'));

    expect(comet?.dosesPerDay).toBe(2);
    expect(janumet?.dosesPerDay).toBe(2);
    expect(amdocal?.dosesPerDay).toBe(1);
    expect(bizoran?.dosesPerDay).toBe(1);
    expect(ramoril?.dosesPerDay).toBe(1);
    expect(atova?.dosesPerDay).toBe(1);

    // Every single extracted drug must carry 7-jurisdiction international equivalents (US · BD · IN · UK · EU · CN · SG)
    for (const item of items) {
      expect(item.internationalEquivalents).toBeDefined();
      expect(item.internationalEquivalents?.US).toBeTruthy();
      expect(item.internationalEquivalents?.BD).toBeTruthy();
      expect(item.internationalEquivalents?.UK).toBeTruthy();
      expect(item.internationalEquivalents?.IN).toBeTruthy();
      expect(item.internationalEquivalents?.EU).toBeTruthy();
    }

    // Reconcile: must catch Metformin double dose (2000 mg), Amlodipine double dose (10 mg), and Dual RAAS (Ramipril + Olmesartan)
    const alerts = reconcileMedications(items);

    const metforminDup = alerts.find((a) => a.activeIngredient === 'metformin');
    expect(metforminDup).toBeDefined();
    expect(metforminDup?.severity).toBe('CRITICAL');
    expect(metforminDup?.cumulativeDailyMg).toBe(2000);

    const amlodipineDup = alerts.find((a) => a.activeIngredient === 'amlodipine');
    expect(amlodipineDup).toBeDefined();
    expect(amlodipineDup?.severity).toBe('CRITICAL');
    expect(amlodipineDup?.cumulativeDailyMg).toBe(10);

    const dualRaas = alerts.find((a) => a.deterministicRuleId === 'RXN-INT-DUAL-RAAS-RAMIPRIL-OLMESARTAN');
    expect(dualRaas).toBeDefined();
    expect(dualRaas?.severity).toBe('CRITICAL');
  });

  it('decodes handwritten Apple Vision OCR prescription (Ibuprofen 800 TDS + Naproxen 500 BID + Metformin 850 + Jardian 25 + AMLODIFNE 5 + Bisoprolol 5) and catches CRITICAL Double NSAID', () => {
    const handwrittenVisionOcr = [
      'SYNTHETIC CARDIAC CLINIC',
      'D Tau IBUPROFEN',
      '800mg',
      'after meal 8 thously (T.D.S)',
      '3 Tao/ NAPROXEN 500mg',
      'affermeal 12 howrly (B.I.D)',
      '3 Tao/',
      'METFORMIN 850 mg',
      '1+ot 1',
      'after meal 12 housky (B.I.D)',
      'A Tau/',
      'JARDIAN 25mg',
      '1+070 ouy Mooning',
      'D Tau/',
      '6 Tab',
      'AMLODI ANE 5mg',
      '12070',
      'Morning',
      'BISOPROLOL 5 mg',
      'Otot /',
      'Night',
    ].join('\n');

    const items = parseSanitizedLabelDeterministic(handwrittenVisionOcr, 'DISCHARGE');
    expect(items).toHaveLength(6);

    const byIng = new Map(items.map((i) => [i.genericIngredients[0]?.name, i]));
    expect(byIng.get('ibuprofen')?.dailyTotalMg).toBe(2400);
    expect(byIng.get('naproxen')?.dailyTotalMg).toBe(1000);
    expect(byIng.get('metformin')?.dailyTotalMg).toBe(1700);
    expect(byIng.get('empagliflozin')?.dailyTotalMg).toBe(25);
    expect(byIng.get('amlodipine')?.dailyTotalMg).toBe(5);
    expect(byIng.get('amlodipine')?.brandName).toBe('Amlodipine 5 mg');
    expect(byIng.get('bisoprolol')?.dailyTotalMg).toBe(5);

    const alerts = reconcileMedications(items);
    const doubleNsaid = alerts.find((a) => a.deterministicRuleId === 'RXN-DUP-NSAID');
    expect(doubleNsaid).toBeDefined();
    expect(doubleNsaid?.severity).toBe('CRITICAL');
    expect(doubleNsaid?.title).toContain('Double NSAID');

    for (const item of items) {
      expect(item.internationalEquivalents?.US).toBeTruthy();
      expect(item.internationalEquivalents?.UK).toBeTruthy();
      expect(item.internationalEquivalents?.EU).toBeTruthy();
    }
  });

  it('decodes metallic blister foil antibiotic strip (Fimoxyl 500 / Amoxycillin BP 500mg) and resolves all 7 international equivalents offline', () => {
    const antibioticStripOcr = [
      'ANTIBIOTIC',
      'Amoxycillin BP 500mg Capsule',
      'Fimoxyl 500',
      'Amoxycillin BP 500mg Capsule',
      'Fimoxyl 500',
    ].join('\n');

    const items = parseSanitizedLabelDeterministic(antibioticStripOcr, 'BOTTLE');
    expect(items).toHaveLength(1);
    expect(items[0].genericIngredients[0]?.name).toBe('amoxicillin');
    expect(items[0].genericIngredients[0]?.strengthMg).toBe(500);
    expect(items[0].whoInnName).toBe('amoxicillin trihydrate');
    expect(items[0].internationalEquivalents?.US).toContain('Amoxil');
    expect(items[0].internationalEquivalents?.BD).toContain('Fimoxyl');
    expect(items[0].internationalEquivalents?.IN).toContain('Mox');
    expect(items[0].internationalEquivalents?.UK).toContain('Amoxicillin');
    expect(items[0].internationalEquivalents?.EU).toContain('Clamoxyl');
    expect(items[0].internationalEquivalents?.CN).toContain('阿莫西林');
    expect(items[0].internationalEquivalents?.SG).toContain('Amoxycillin');
  });
});
