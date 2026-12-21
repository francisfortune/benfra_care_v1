import { DOSAGE_FORMS, DOSE_UNITS_BY_FORM, SCHEDULE_MODES, CODING_MODES } from './constants.js';

/**
 * Generates a lightweight unique ID with a domain prefix.
 * @param {string} prefix
 * @returns {string}
 */
export function createId(prefix = 'id') {
  const rand = Math.random().toString(36).slice(2, 8);
  const time = Date.now().toString(36);
  return `${prefix}_${time}_${rand}`;
}

/**
 * Returns today's local date as YYYY-MM-DD.
 * @returns {string}
 */
export function getLocalTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Creates a fresh DispensingRecord.
 * @param {string} fullName
 * @returns {object}
 */
export function createDispensingRecord(fullName = '') {
  return {
    id: createId('pat'),
    fullName: String(fullName || '').trim(),
    createdAt: new Date().toISOString(),
    codingMode: CODING_MODES.BOTH,
    medications: [],
    presentations: {},
    codingAssignments: {},
    finalApproval: {
      isApproved: false,
      approvedAt: null,
      recordHash: null,
      pharmacistInitials: ''
    }
  };
}

/**
 * Creates a fresh EnvelopePresentation for a medication ID.
 * @param {string} medicationId
 * @returns {object}
 */
export function createEnvelopePresentation(medicationId) {
  return {
    medicationId,
    showDosageForm: true,
    showFoodInstruction: true,
    showAuxiliaryLabels: true,
    showCodingBadge: true,
    showQuantityDetails: true,
    showSunMoonIcons: true,
    customNotesOrder: ['schedule', 'food', 'labels', 'quantity']
  };
}

/**
 * Creates a fresh MedicationRecord.
 * @param {object} overrides
 * @returns {object}
 */
export function createMedicationRecord(overrides = {}) {
  const dosageForm = overrides.dosageForm || DOSAGE_FORMS.TABLET;
  const doseUnit = DOSE_UNITS_BY_FORM[dosageForm] || 'tablet';
  const id = overrides.id || createId('med');

  return {
    id,
    dosageForm,
    name: '',
    nameSource: 'manual',
    strengthValue: '',
    strengthUnit: dosageForm === DOSAGE_FORMS.LIQUID ? 'mg/5mL' : 'mg',
    doseValue: dosageForm === DOSAGE_FORMS.LIQUID ? 5 : 1,
    doseUnit,
    scheduleMode: SCHEDULE_MODES.FIXED_INTERVAL,
    frequencyRule: {
      preset: '8',
      intervalHours: 8,
      startDate: getLocalTodayISO(),
      startTime: '08:00',
      durationDays: 5
    },
    whenNecessaryPhrase: '',
    envelopeQuantity: null,
    quantityComparison: {
      status: 'not_applicable',
      requiredUnits: null,
      enteredUnits: null,
      difference: 0,
      approvedDoseCount: 0,
      arithmeticBasis: ''
    },
    calculatedSchedule: null,
    scheduleProposals: [],
    approvedSchedule: {
      status: 'pending',
      sourceType: null,
      events: [],
      approvedAt: null
    },
    foodInstruction: {
      status: 'none',
      evidence: {
        sourceName: null,
        referenceId: null,
        retrievedAt: null,
        excerpt: null
      },
      paraphraseOptions: [],
      selectedOptionIndex: null,
      approvedWording: '',
      approvedAt: null
    },
    auxiliaryLabels: [],
    updatedAt: new Date().toISOString(),
    ...overrides
  };
}

/**
 * Validates a MedicationRecord form inputs before scheduling/saving.
 * @param {object} med
 * @returns {{ valid: boolean, errors: Record<string, string> }}
 */
export function validateMedicationInputs(med) {
  const errors = {};

  if (!med.dosageForm || !Object.values(DOSAGE_FORMS).includes(med.dosageForm)) {
    errors.dosageForm = 'Select a dosage form (Tablet, Capsule, or Liquid).';
  }
  if (!med.name || !String(med.name).trim()) {
    errors.name = 'Medication name is required.';
  }
  const strength = Number(med.strengthValue);
  if (!Number.isFinite(strength) || strength <= 0) {
    errors.strengthValue = 'Enter a positive strength value.';
  }
  if (!med.strengthUnit || !String(med.strengthUnit).trim()) {
    errors.strengthUnit = 'Strength unit is required.';
  }
  const dose = Number(med.doseValue);
  if (!Number.isFinite(dose) || dose <= 0) {
    errors.doseValue = 'Enter a positive dose per administration.';
  }

  if (med.scheduleMode === SCHEDULE_MODES.WHEN_NECESSARY) {
    if (!med.whenNecessaryPhrase || !String(med.whenNecessaryPhrase).trim()) {
      errors.whenNecessaryPhrase = 'Enter a clear patient usage instruction.';
    }
  } else {
    const rule = med.frequencyRule || {};
    const interval = Number(rule.intervalHours);
    if (!Number.isFinite(interval) || interval <= 0) {
      errors.intervalHours = 'Interval must be a positive number of hours.';
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(rule.startDate || ''))) {
      errors.startDate = 'Enter a valid start date.';
    }
    if (!/^\d{2}:\d{2}$/.test(String(rule.startTime || ''))) {
      errors.startTime = 'Enter a valid start time (HH:MM).';
    }
    const days = Number(rule.durationDays);
    if (!Number.isInteger(days) || days < 1) {
      errors.durationDays = 'Duration must be a whole number of at least 1 day.';
    }
    if (med.dosageForm !== DOSAGE_FORMS.LIQUID && med.envelopeQuantity !== null && med.envelopeQuantity !== '') {
      const qty = Number(med.envelopeQuantity);
      if (!Number.isFinite(qty) || qty <= 0 || !Number.isInteger(qty)) {
        errors.envelopeQuantity = 'Envelope quantity must be a positive whole number.';
      }
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors
  };
}

/**
 * Computes a deterministic hash of all authoritative medications and presentations
 * so any edit after finalApproval automatically marks the record STALE.
 * @param {object} record
 * @returns {string}
 */
export function computeRecordHash(record) {
  const payload = JSON.stringify({
    fullName: record.fullName,
    codingMode: record.codingMode,
    medications: record.medications.map((m) => ({
      id: m.id,
      dosageForm: m.dosageForm,
      name: m.name,
      strengthValue: m.strengthValue,
      strengthUnit: m.strengthUnit,
      doseValue: m.doseValue,
      doseUnit: m.doseUnit,
      scheduleMode: m.scheduleMode,
      frequencyRule: m.frequencyRule,
      whenNecessaryPhrase: m.whenNecessaryPhrase,
      envelopeQuantity: m.envelopeQuantity,
      approvedSchedule: {
        status: m.approvedSchedule?.status,
        sourceType: m.approvedSchedule?.sourceType,
        events: (m.approvedSchedule?.events || []).map((e) => `${e.dateISO}@${e.time24}`)
      },
      foodInstruction: {
        status: m.foodInstruction?.status,
        approvedWording: m.foodInstruction?.approvedWording
      },
      auxiliaryLabels: m.auxiliaryLabels
    })),
    presentations: record.presentations,
    codingAssignments: record.codingAssignments
  });

  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
