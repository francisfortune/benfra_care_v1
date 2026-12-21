import { SCREENS, DOSAGE_FORMS, SCHEDULE_MODES, CODING_MODES } from './constants.js';
import {
  createDispensingRecord,
  createMedicationRecord,
  createEnvelopePresentation,
  computeRecordHash,
  getLocalTodayISO
} from './models.js';
import { computeReferenceSchedule, computeSuggestedProposals } from './scheduler.js';
import { evaluateQuantityComparison } from './quantity.js';
import { reconcileCodingAssignments } from './coding.js';

const STORAGE_KEY = 'seek_care_mvp_v12_session';

function safeReadSession() {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function safeWriteSession(snapshot) {
  try {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors in demo mode
  }
}

function createInitialState() {
  return {
    currentScreen: SCREENS.HOME,
    record: null,
    editingMedId: null,
    activeEnvelopeMedId: null,
    localHistory: ['Fictimox', 'Zelophen'],
    qaFlags: {
      simulateLookupOffline: false,
      simulateFoodOffline: false
    },
    printPreviewMonochrome: false,
    codingCapacityWarnings: {
      colourCapacityReached: false,
      alphabetCapacityReached: false
    }
  };
}

class Store {
  constructor() {
    const saved = safeReadSession();
    this.state = saved ? { ...createInitialState(), ...saved } : createInitialState();
    this.listeners = new Set();
  }

  getState() {
    return this.state;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _notify() {
    safeWriteSession(this.state);
    for (const fn of this.listeners) {
      fn(this.state);
    }
  }

  setState(updater) {
    const next = typeof updater === 'function' ? updater(this.state) : updater;
    this.state = { ...this.state, ...next };
    this._notify();
  }

  navigate(screen) {
    this.setState({ currentScreen: screen });
  }

  setQaFlag(key, value) {
    this.setState({
      qaFlags: {
        ...this.state.qaFlags,
        [key]: Boolean(value)
      }
    });
  }

  resetDemo() {
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // ignore
    }
    this.state = createInitialState();
    this._notify();
  }

  startNewRecord(fullName = '') {
    const record = createDispensingRecord(fullName);
    this.setState({
      record,
      editingMedId: null,
      activeEnvelopeMedId: null,
      currentScreen: fullName ? SCREENS.MED_FORM : SCREENS.PATIENT,
      codingCapacityWarnings: { colourCapacityReached: false, alphabetCapacityReached: false }
    });
  }

  updatePatientName(fullName) {
    if (!this.state.record) {
      this.startNewRecord(fullName);
      return;
    }
    const record = {
      ...this.state.record,
      fullName: String(fullName || '').trim()
    };
    this._invalidateApprovalIfChanged(record);
    this.setState({ record });
  }

  setCodingMode(mode) {
    if (!this.state.record || !Object.values(CODING_MODES).includes(mode)) return;
    const record = {
      ...this.state.record,
      codingMode: mode
    };
    this._invalidateApprovalIfChanged(record);
    this.setState({ record });
  }

  upsertMedication(med) {
    if (!this.state.record) return;
    const record = { ...this.state.record };
    const meds = [...record.medications];
    const idx = meds.findIndex((m) => m.id === med.id);

    const updatedMed = {
      ...med,
      updatedAt: new Date().toISOString()
    };
    updatedMed.quantityComparison = evaluateQuantityComparison(updatedMed);

    if (idx >= 0) {
      meds[idx] = updatedMed;
    } else {
      meds.push(updatedMed);
    }

    const presentations = { ...record.presentations };
    if (!presentations[updatedMed.id]) {
      presentations[updatedMed.id] = createEnvelopePresentation(updatedMed.id);
    }

    const { assignments, colourCapacityReached, alphabetCapacityReached } =
      reconcileCodingAssignments(meds, record.codingAssignments);

    record.medications = meds;
    record.presentations = presentations;
    record.codingAssignments = assignments;

    this._invalidateApprovalIfChanged(record);

    const nextHistory = [...this.state.localHistory];
    const trimmedName = String(updatedMed.name || '').trim();
    if (trimmedName && !nextHistory.some((n) => n.toLowerCase() === trimmedName.toLowerCase())) {
      nextHistory.unshift(trimmedName);
    }

    this.setState({
      record,
      localHistory: nextHistory.slice(0, 30),
      codingCapacityWarnings: { colourCapacityReached, alphabetCapacityReached }
    });
  }

  removeMedication(medId) {
    if (!this.state.record) return;
    const record = { ...this.state.record };
    const meds = record.medications.filter((m) => m.id !== medId);
    const presentations = { ...record.presentations };
    delete presentations[medId];

    const { assignments, colourCapacityReached, alphabetCapacityReached } =
      reconcileCodingAssignments(meds, record.codingAssignments);

    record.medications = meds;
    record.presentations = presentations;
    record.codingAssignments = assignments;

    this._invalidateApprovalIfChanged(record);

    const activeEnvelopeMedId =
      this.state.activeEnvelopeMedId === medId ? (meds[0]?.id || null) : this.state.activeEnvelopeMedId;

    this.setState({
      record,
      activeEnvelopeMedId,
      codingCapacityWarnings: { colourCapacityReached, alphabetCapacityReached }
    });
  }

  updatePresentation(medId, patch) {
    if (!this.state.record) return;
    const record = { ...this.state.record };
    const current = record.presentations[medId] || createEnvelopePresentation(medId);
    record.presentations = {
      ...record.presentations,
      [medId]: { ...current, ...patch }
    };
    this._invalidateApprovalIfChanged(record);
    this.setState({ record });
  }

  approveFinalRecord(pharmacistInitials = 'RPh') {
    if (!this.state.record) return false;
    const record = { ...this.state.record };
    const hash = computeRecordHash(record);
    record.finalApproval = {
      isApproved: true,
      approvedAt: new Date().toISOString(),
      recordHash: hash,
      pharmacistInitials: String(pharmacistInitials || 'RPh').trim()
    };
    this.setState({ record });
    return true;
  }

  isRecordApprovalValid() {
    const rec = this.state.record;
    if (!rec || !rec.finalApproval?.isApproved) return false;
    return rec.finalApproval.recordHash === computeRecordHash(rec);
  }

  _invalidateApprovalIfChanged(record) {
    if (record.finalApproval?.isApproved) {
      const currentHash = computeRecordHash(record);
      if (currentHash !== record.finalApproval.recordHash) {
        record.finalApproval = {
          ...record.finalApproval,
          isApproved: false,
          approvedAt: null
        };
      }
    }
  }

  loadSampleRecord() {
    const today = getLocalTodayISO();
    const record = createDispensingRecord('Amina Okafor (Fictional)');

    // 1. Tablet Fixed Interval (8h, 5 days, crosses 00:00 blocked hours)
    const med1Rule = {
      preset: '8',
      intervalHours: 8,
      startDate: today,
      startTime: '08:00',
      durationDays: 5
    };
    const med1Ref = computeReferenceSchedule(med1Rule);
    const med1Props = computeSuggestedProposals(med1Ref, med1Rule);
    const med1 = createMedicationRecord({
      dosageForm: DOSAGE_FORMS.TABLET,
      name: 'Fictimox',
      nameSource: 'mock_reference',
      strengthValue: 500,
      strengthUnit: 'mg',
      doseValue: 1,
      doseUnit: 'tablet',
      scheduleMode: SCHEDULE_MODES.FIXED_INTERVAL,
      frequencyRule: med1Rule,
      envelopeQuantity: 15,
      calculatedSchedule: med1Ref,
      scheduleProposals: med1Props,
      approvedSchedule: {
        status: 'approved',
        sourceType: 'proposal_1',
        events: med1Props[0].events,
        approvedAt: new Date().toISOString()
      },
      foodInstruction: {
        status: 'approved',
        evidence: {
          sourceName: 'Mock Reference Compendium (Fictional)',
          referenceId: 'MRC-2026-014',
          retrievedAt: new Date().toISOString(),
          excerpt: 'May be administered without regard to meals; taking with food may reduce mild gastrointestinal upset.'
        },
        paraphraseOptions: [
          'Take this medicine with or after a meal to help protect your stomach.',
          'You may take this dose with food or shortly after eating.',
          'Taking this tablet after a meal can help prevent stomach discomfort.',
          'Swallow with water, preferably right after a meal or snack.',
          'Best taken after food with a full glass of water.'
        ],
        selectedOptionIndex: 0,
        approvedWording: 'Take this medicine with or after a meal to help protect your stomach.',
        approvedAt: new Date().toISOString()
      },
      auxiliaryLabels: ['Finish the full course', 'Take with plenty of water']
    });
    med1.quantityComparison = evaluateQuantityComparison(med1);

    // 2. Liquid Fixed Interval (6h, 4 days, starts 07:00)
    const med2Rule = {
      preset: '6',
      intervalHours: 6,
      startDate: today,
      startTime: '07:00',
      durationDays: 4
    };
    const med2Ref = computeReferenceSchedule(med2Rule);
    const med2Props = computeSuggestedProposals(med2Ref, med2Rule);
    const med2 = createMedicationRecord({
      dosageForm: DOSAGE_FORMS.LIQUID,
      name: 'PediClear',
      nameSource: 'mock_reference',
      strengthValue: 120,
      strengthUnit: 'mg/5mL',
      doseValue: 5,
      doseUnit: 'mL',
      scheduleMode: SCHEDULE_MODES.FIXED_INTERVAL,
      frequencyRule: med2Rule,
      envelopeQuantity: null,
      calculatedSchedule: med2Ref,
      scheduleProposals: med2Props,
      approvedSchedule: {
        status: 'approved',
        sourceType: 'proposal_1',
        events: med2Props[0].events,
        approvedAt: new Date().toISOString()
      },
      foodInstruction: {
        status: 'approved',
        evidence: {
          sourceName: 'Mock Reference Compendium (Fictional)',
          referenceId: 'MRC-2026-088',
          retrievedAt: new Date().toISOString(),
          excerpt: 'Can be given with or without food. Measure with an oral syringe or dosing spoon.'
        },
        paraphraseOptions: [
          'Can be taken with or without food; measure each dose carefully.',
          'Food does not affect this medicine. Use a dosing spoon or syringe.',
          'Take before or after meals, using an accurate measuring spoon.',
          'May be given with a snack or on an empty stomach.',
          'Take with or without food. Always use the measuring cup provided.'
        ],
        selectedOptionIndex: 0,
        approvedWording: 'Can be taken with or without food; measure each dose carefully.',
        approvedAt: new Date().toISOString()
      },
      auxiliaryLabels: ['Shake well before use', 'Keep refrigerated']
    });
    med2.quantityComparison = evaluateQuantityComparison(med2);

    // 3. Capsule When Necessary
    const med3 = createMedicationRecord({
      dosageForm: DOSAGE_FORMS.CAPSULE,
      name: 'Zelophen',
      nameSource: 'mock_reference',
      strengthValue: 400,
      strengthUnit: 'mg',
      doseValue: 1,
      doseUnit: 'capsule',
      scheduleMode: SCHEDULE_MODES.WHEN_NECESSARY,
      frequencyRule: null,
      whenNecessaryPhrase: 'Take 1 capsule when necessary for discomfort. Do not exceed 3 capsules in 24 hours.',
      envelopeQuantity: null,
      approvedSchedule: {
        status: 'approved',
        sourceType: 'when_necessary',
        events: [],
        approvedAt: new Date().toISOString()
      },
      foodInstruction: {
        status: 'approved',
        evidence: {
          sourceName: 'Mock Reference Compendium (Fictional)',
          referenceId: 'MRC-2026-041',
          retrievedAt: new Date().toISOString(),
          excerpt: 'Administer immediately after food or with milk to minimize gastric irritation.'
        },
        paraphraseOptions: [
          'Take immediately after a meal or with a glass of milk.',
          'Always take this capsule after eating food.',
          'Take with food or milk to protect your stomach.',
          'Do not take on an empty stomach; take right after a meal.',
          'Have a meal or snack first, then swallow this capsule with water.'
        ],
        selectedOptionIndex: 2,
        approvedWording: 'Take with food or milk to protect your stomach.',
        approvedAt: new Date().toISOString()
      },
      auxiliaryLabels: ['May cause drowsiness']
    });
    med3.quantityComparison = evaluateQuantityComparison(med3);

    record.medications = [med1, med2, med3];
    record.presentations = {
      [med1.id]: createEnvelopePresentation(med1.id),
      [med2.id]: createEnvelopePresentation(med2.id),
      [med3.id]: createEnvelopePresentation(med3.id)
    };
    const { assignments, colourCapacityReached, alphabetCapacityReached } =
      reconcileCodingAssignments(record.medications, {});
    record.codingAssignments = assignments;

    this.setState({
      record,
      editingMedId: null,
      activeEnvelopeMedId: med1.id,
      currentScreen: SCREENS.REVIEW,
      codingCapacityWarnings: { colourCapacityReached, alphabetCapacityReached }
    });
  }
}

export const store = new Store();
