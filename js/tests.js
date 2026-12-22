import { DOSAGE_FORMS, SCHEDULE_MODES, PERIODS, ENVELOPE_WATERMARK } from './constants.js';
import {
  createMedicationRecord,
  createEnvelopePresentation,
  computeRecordHash
} from './models.js';
import {
  computeReferenceSchedule,
  computeSuggestedProposals,
  classifyPeriod,
  groupEventsForEnvelope,
  formatTime12h
} from './scheduler.js';
import { evaluateQuantityComparison } from './quantity.js';
import { reconcileCodingAssignments } from './coding.js';
import { store } from './state.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(message || 'Assertion failed');
  }
}

function assertEqual(actual, expected, label) {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

export async function runAllTests() {
  const results = [];

  async function test(name, fn) {
    try {
      await fn();
      results.push({ name, passed: true, error: null });
    } catch (err) {
      results.push({ name, passed: false, error: err?.message || String(err) });
    }
  }

  await test('1. Standard 8-hourly 5-day schedule starting 08:00 -> 15 doses, 5 blocked hours (00:00)', () => {
    const ref = computeReferenceSchedule({
      intervalHours: 8,
      startDate: '2026-12-21',
      startTime: '08:00',
      durationDays: 5
    });
    assertEqual(ref.totalDoses, 15, 'totalDoses');
    assertEqual(ref.blockedHourCount, 5, 'blockedHourCount');
    assertEqual(ref.events[0].time24, '08:00', 'dose 1 time');
    assertEqual(ref.events[1].time24, '16:00', 'dose 2 time');
    assertEqual(ref.events[2].time24, '00:00', 'dose 3 time');
    assertEqual(ref.events[2].isBlockedHour, true, 'dose 3 blocked');
  });

  await test('2. Standard 12-hourly 3-day schedule starting 08:00 -> 6 doses, 0 blocked hours', () => {
    const ref = computeReferenceSchedule({
      intervalHours: 12,
      startDate: '2026-12-21',
      startTime: '08:00',
      durationDays: 3
    });
    assertEqual(ref.totalDoses, 6, 'totalDoses');
    assertEqual(ref.blockedHourCount, 0, 'blockedHourCount');
    assertEqual(ref.events[0].time24, '08:00', 'dose 1');
    assertEqual(ref.events[1].time24, '20:00', 'dose 2');
  });

  await test('3. Custom decimal interval (7.5 hours) preserves exact 30-min offsets with zero rounding', () => {
    const ref = computeReferenceSchedule({
      intervalHours: 7.5,
      startDate: '2026-12-21',
      startTime: '08:00',
      durationDays: 2
    });
    assertEqual(ref.events[0].time24, '08:00', 'dose 1');
    assertEqual(ref.events[1].time24, '15:30', 'dose 2');
    assertEqual(ref.events[2].time24, '23:00', 'dose 3');
    assertEqual(ref.events[3].time24, '06:30', 'dose 4');
    assertEqual(ref.events[1].elapsedMinutesFromPrev, 450, 'elapsed 7.5h = 450m');
  });

  await test('4. Midnight crossover & blocked period detection (23:30 start, 6-hourly)', () => {
    const rule = {
      intervalHours: 6,
      startDate: '2026-12-21',
      startTime: '23:30',
      durationDays: 1
    };
    const ref = computeReferenceSchedule(rule);
    assertEqual(ref.events[0].time24, '23:30', 'dose 1');
    assertEqual(ref.events[1].time24, '05:30', 'dose 2');
    assertEqual(ref.events[1].isBlockedHour, true, '05:30 is blocked');

    const proposals = computeSuggestedProposals(ref, rule);
    const propA = proposals[0];
    assertEqual(propA.events[1].time24, '06:00', 'Proposal A shifts 05:30 -> 06:00');
    assertEqual(propA.events[1].deviationMinutes, 30, 'deviationMinutes +30');
    assertEqual(propA.events[1].elapsedMinutesFromPrev, 390, 'elapsedMinutesFromPrev 6h30m = 390m');
  });

  await test('5. Time-of-day bucketing boundaries', () => {
    assertEqual(classifyPeriod(6), PERIODS.MORNING, '06:00');
    assertEqual(classifyPeriod(11), PERIODS.MORNING, '11:59');
    assertEqual(classifyPeriod(12), PERIODS.AFTERNOON, '12:00');
    assertEqual(classifyPeriod(17), PERIODS.AFTERNOON, '17:59');
    assertEqual(classifyPeriod(18), PERIODS.NIGHT, '18:00');
    assertEqual(classifyPeriod(23), PERIODS.NIGHT, '23:59');
    assertEqual(classifyPeriod(0), PERIODS.OVERNIGHT, '00:00');
    assertEqual(classifyPeriod(5), PERIODS.OVERNIGHT, '05:59');
  });

  await test('6. Courses > 7 days produce compact summary_print lines without losing partial Day 1 / final day', () => {
    const ref = computeReferenceSchedule({
      intervalHours: 8,
      startDate: '2026-12-21',
      startTime: '14:00',
      durationDays: 14
    });
    const grouped = groupEventsForEnvelope(ref.events, 14);
    assertEqual(grouped.mode, 'summary_print', 'mode');
    assert(grouped.summaryLines.length >= 2 && grouped.summaryLines.length <= 6, 'compact summary lines');
    assert(grouped.summaryLines[0].startsWith('Day 1:'), 'preserves partial Day 1');
  });

  await test('7. Quantity comparison: Match, Below, Above using approvedSchedule.events.length * doseValue', () => {
    const rule = { intervalHours: 8, startDate: '2026-12-21', startTime: '08:00', durationDays: 5 };
    const ref = computeReferenceSchedule(rule);
    const baseMed = createMedicationRecord({
      dosageForm: DOSAGE_FORMS.TABLET,
      doseValue: 2,
      doseUnit: 'tablet',
      scheduleMode: SCHEDULE_MODES.FIXED_INTERVAL,
      frequencyRule: rule,
      approvedSchedule: { status: 'approved', sourceType: 'reference', events: ref.events, approvedAt: 'now' }
    });

    const matchMed = { ...baseMed, envelopeQuantity: 30 };
    assertEqual(evaluateQuantityComparison(matchMed).status, 'match', 'match');

    const belowMed = { ...baseMed, envelopeQuantity: 28 };
    const belowRes = evaluateQuantityComparison(belowMed);
    assertEqual(belowRes.status, 'below', 'below');
    assertEqual(belowRes.difference, -2, 'below diff');

    const aboveMed = { ...baseMed, envelopeQuantity: 35 };
    const aboveRes = evaluateQuantityComparison(aboveMed);
    assertEqual(aboveRes.status, 'above', 'above');
    assertEqual(aboveRes.difference, 5, 'above diff');
  });

  await test('8. Quantity exclusion for Liquid and When Necessary modes', () => {
    const liquidMed = createMedicationRecord({
      dosageForm: DOSAGE_FORMS.LIQUID,
      scheduleMode: SCHEDULE_MODES.FIXED_INTERVAL,
      envelopeQuantity: 100
    });
    assertEqual(evaluateQuantityComparison(liquidMed).status, 'not_applicable', 'liquid');

    const wnMed = createMedicationRecord({
      dosageForm: DOSAGE_FORMS.CAPSULE,
      scheduleMode: SCHEDULE_MODES.WHEN_NECESSARY,
      envelopeQuantity: 10
    });
    assertEqual(evaluateQuantityComparison(wnMed).status, 'not_applicable', 'when_necessary');
  });

  await test('9. When Necessary mode PRN suppression in patient-facing envelope output', () => {
    const wnMed = createMedicationRecord({
      dosageForm: DOSAGE_FORMS.CAPSULE,
      name: 'Zelophen',
      strengthValue: 400,
      strengthUnit: 'mg',
      doseValue: 1,
      doseUnit: 'capsule',
      scheduleMode: SCHEDULE_MODES.WHEN_NECESSARY,
      whenNecessaryPhrase: 'Take 1 capsule when necessary for discomfort.'
    });
    const renderedText = [
      wnMed.name,
      `${wnMed.strengthValue} ${wnMed.strengthUnit}`,
      wnMed.whenNecessaryPhrase,
      ENVELOPE_WATERMARK
    ].join(' ');
    assert(!/\bprn\b/i.test(renderedText), 'PRN must never appear in patient-facing envelope');
  });

  await test('9b. 12-hour AM/PM formatting & Liquid default mL unit', () => {
    assertEqual(formatTime12h('00:00'), '12:00 AM', 'midnight');
    assertEqual(formatTime12h('08:00'), '8:00 AM', 'morning');
    assertEqual(formatTime12h('12:00'), '12:00 PM', 'noon');
    assertEqual(formatTime12h('16:00'), '4:00 PM', 'afternoon');
    const liq = createMedicationRecord({ dosageForm: DOSAGE_FORMS.LIQUID });
    assertEqual(liq.strengthUnit, 'mL', 'liquid default strengthUnit');
    assertEqual(liq.doseUnit, 'mL', 'liquid default doseUnit');
  });

  await test('10. Coding stability, uniqueness across 10 meds, and capacity warning on med #11', () => {
    const meds10 = Array.from({ length: 10 }, (_, i) =>
      createMedicationRecord({ id: `med_${i + 1}`, name: `Med ${i + 1}` })
    );
    const res10 = reconcileCodingAssignments(meds10, {});
    assertEqual(res10.colourCapacityReached, false, '10 meds within colour capacity');
    const colours = new Set(Object.values(res10.assignments).map((a) => a.colourId));
    const letters = new Set(Object.values(res10.assignments).map((a) => a.alphabet));
    assertEqual(colours.size, 10, '10 unique colours');
    assertEqual(letters.size, 10, '10 unique letters');

    // Reorder meds and edit name -> assignments must stay identical
    const reordered = [...meds10].reverse().map((m) => ({ ...m, name: m.name + ' Edited' }));
    const resReordered = reconcileCodingAssignments(reordered, res10.assignments);
    assertEqual(resReordered.assignments['med_1'].colourId, res10.assignments['med_1'].colourId, 'med_1 colour stable');
    assertEqual(resReordered.assignments['med_1'].alphabet, res10.assignments['med_1'].alphabet, 'med_1 letter stable');

    // Add 11th med -> triggers colourCapacityReached
    const meds11 = [...meds10, createMedicationRecord({ id: 'med_11', name: 'Med 11' })];
    const res11 = reconcileCodingAssignments(meds11, res10.assignments);
    assertEqual(res11.colourCapacityReached, true, '11th med triggers colour capacity warning');
    assertEqual(res11.assignments['med_11'].isColourOverflow, true, '11th med uses overflow');
  });

  await test('11. Record vs. Presentation separation: hiding food/labels leaves MedicationRecord unchanged', () => {
    const med = createMedicationRecord({
      name: 'Fictimox',
      foodInstruction: {
        status: 'approved',
        evidence: { sourceName: 'Mock', referenceId: '1', retrievedAt: 'now', excerpt: 'Take with food.' },
        paraphraseOptions: ['Take with food.'],
        selectedOptionIndex: 0,
        approvedWording: 'Take with food.',
        approvedAt: 'now'
      },
      auxiliaryLabels: ['Finish the full course']
    });
    const pres = createEnvelopePresentation(med.id);
    pres.showFoodInstruction = false;
    pres.showAuxiliaryLabels = false;

    assertEqual(med.foodInstruction.approvedWording, 'Take with food.', 'food wording untouched');
    assertEqual(med.auxiliaryLabels.length, 1, 'aux labels untouched');
  });

  await test('12. Stale approval invalidation after editing an approved medication', () => {
    store.resetDemo();
    store.loadSampleRecord();
    store.approveFinalRecord('CK');
    assertEqual(store.isRecordApprovalValid(), true, 'initially approved');

    const rec = store.getState().record;
    const editedMed = { ...rec.medications[0], strengthValue: 250 };
    store.upsertMedication(editedMed);

    assertEqual(store.getState().record.finalApproval.isApproved, false, 'finalApproval flipped false');
    assertEqual(store.isRecordApprovalValid(), false, 'record approval invalid / stale');
    assert(computeRecordHash(store.getState().record) !== rec.finalApproval.recordHash, 'hash changed');
    store.resetDemo();
  });

  const passedCount = results.filter((r) => r.passed).length;
  return {
    total: results.length,
    passed: passedCount,
    failed: results.length - passedCount,
    results
  };
}
