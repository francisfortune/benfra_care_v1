import { DOSAGE_FORMS, SCHEDULE_MODES } from './constants.js';

/**
 * Rounds a positive float to at most 2 decimal places for unit arithmetic.
 * @param {number} val
 * @returns {number}
 */
function roundTo2Decimals(val) {
  return Math.round(val * 100) / 100;
}

/**
 * Evaluates tablet/capsule envelope quantity against actual approved schedule events.
 * Explicitly returns not_applicable for Liquid and When Necessary modes.
 * @param {object} med
 * @returns {object}
 */
export function evaluateQuantityComparison(med) {
  if (
    !med ||
    med.dosageForm === DOSAGE_FORMS.LIQUID ||
    med.scheduleMode === SCHEDULE_MODES.WHEN_NECESSARY
  ) {
    return {
      status: 'not_applicable',
      requiredUnits: null,
      enteredUnits: null,
      difference: 0,
      approvedDoseCount: 0,
      arithmeticBasis: 'Quantity check applies only to fixed-interval tablets and capsules.'
    };
  }

  const events = med.approvedSchedule?.events || [];
  const approvedDoseCount = events.length;
  const doseValue = Number(med.doseValue);
  const unitPlural = doseValue === 1 ? med.doseUnit : `${med.doseUnit}s`;
  const requiredUnits = roundTo2Decimals(approvedDoseCount * doseValue);
  const reqPlural = requiredUnits === 1 ? med.doseUnit : `${med.doseUnit}s`;
  const arithmeticBasis = `${approvedDoseCount} approved administration${approvedDoseCount === 1 ? '' : 's'} × ${doseValue} ${unitPlural} = ${requiredUnits} ${reqPlural}`;

  if (med.envelopeQuantity === null || med.envelopeQuantity === undefined || med.envelopeQuantity === '') {
    return {
      status: 'not_entered',
      requiredUnits,
      enteredUnits: null,
      difference: 0,
      approvedDoseCount,
      arithmeticBasis
    };
  }

  const enteredUnits = Number(med.envelopeQuantity);
  const difference = roundTo2Decimals(enteredUnits - requiredUnits);

  let status = 'match';
  if (difference < 0) status = 'below';
  else if (difference > 0) status = 'above';

  return {
    status,
    requiredUnits,
    enteredUnits,
    difference,
    approvedDoseCount,
    arithmeticBasis
  };
}
