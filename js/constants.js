export const APP_NAME = 'Seek Care';
export const APP_TAGLINE = 'Smarter Pharmacy. Healthier Lives.';
export const DEMO_BANNER_TEXT = 'DEMO PROTOTYPE — FICTIONAL DATA ONLY (NOT FOR REAL PATIENT DATA)';
export const ENVELOPE_WATERMARK = 'Seek Care Dispensing Envelope';

export const DOSAGE_FORMS = Object.freeze({
  TABLET: 'tablet',
  CAPSULE: 'capsule',
  LIQUID: 'liquid'
});

export const DOSE_UNITS_BY_FORM = Object.freeze({
  tablet: 'tablet',
  capsule: 'capsule',
  liquid: 'mL'
});

export const STRENGTH_UNITS = Object.freeze([
  'mg',
  'mcg',
  'g',
  'mL',
  'mg/5mL',
  'mg/mL',
  'IU'
]);

export const SCHEDULE_MODES = Object.freeze({
  FIXED_INTERVAL: 'fixed_interval',
  WHEN_NECESSARY: 'when_necessary'
});

export const INTERVAL_PRESETS = Object.freeze(['4', '6', '8', '12', '24', 'custom']);

export const BLOCKED_HOUR_START = 0; // 00:00 inclusive
export const BLOCKED_HOUR_END = 6;   // 06:00 exclusive (00:00–05:59)
export const EARLIEST_SUGGESTED_HOUR = 6;

export const PERIODS = Object.freeze({
  MORNING: 'morning',     // 06:00–11:59
  AFTERNOON: 'afternoon', // 12:00–17:59
  NIGHT: 'night',         // 18:00–23:59
  OVERNIGHT: 'overnight'  // 00:00–05:59
});

export const PERIOD_LABELS = Object.freeze({
  morning: 'Morning',
  afternoon: 'Afternoon',
  night: 'Night',
  overnight: 'Overnight (12:00 AM–5:59 AM)'
});

export const CODING_MODES = Object.freeze({
  COLOUR: 'colour',
  ALPHABET: 'alphabet',
  BOTH: 'both'
});

export const COLOUR_PALETTE = Object.freeze([
  { id: 'cobalt', hex: '#1D4ED8', name: 'Cobalt Blue' },
  { id: 'emerald', hex: '#047857', name: 'Emerald' },
  { id: 'amber', hex: '#B45309', name: 'Amber Ochre' },
  { id: 'crimson', hex: '#BE123C', name: 'Crimson' },
  { id: 'violet', hex: '#6D28D9', name: 'Violet' },
  { id: 'teal', hex: '#0F766E', name: 'Teal' },
  { id: 'orange', hex: '#C2410C', name: 'Burnt Orange' },
  { id: 'slate', hex: '#334155', name: 'Slate Navy' },
  { id: 'magenta', hex: '#A21CAF', name: 'Magenta Plum' },
  { id: 'olive', hex: '#4D7C0F', name: 'Olive' }
]);

export const ALPHABET_SEQUENCE = Object.freeze(
  'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')
);

export const AUXILIARY_QUICK_CHIPS = Object.freeze([
  'Shake well before use',
  'Keep refrigerated',
  'Take with plenty of water',
  'Do not crush or chew',
  'Finish the full course',
  'May cause drowsiness'
]);

export const START_TIME_QUICK_CHIPS = Object.freeze([
  '06:00', '07:00', '08:00', '09:00', '10:00', '12:00',
  '14:00', '16:00', '18:00', '20:00', '21:00', '22:00'
]);

export const SCREENS = Object.freeze({
  HOME: 'home',
  PATIENT: 'patient',
  MED_FORM: 'med_form',
  SCHEDULE: 'schedule',
  REVIEW: 'review',
  ENVELOPE: 'envelope',
  PRINT: 'print'
});
