/**
 * Replaceable MedicationLookupProvider & FoodEvidenceProvider interfaces.
 * Zero patient identifiers are ever accepted or logged by these providers.
 */

const MOCK_REFERENCE_CATALOGUE = [
  { name: 'Fictimox', defaultForm: 'tablet', defaultStrength: 500, defaultUnit: 'mg' },
  { name: 'Fictimox', defaultForm: 'liquid', defaultStrength: 250, defaultUnit: 'mg/5mL' },
  { name: 'Zelophen', defaultForm: 'capsule', defaultStrength: 400, defaultUnit: 'mg' },
  { name: 'Cardivex', defaultForm: 'capsule', defaultStrength: 10, defaultUnit: 'mg' },
  { name: 'Lumetra-F', defaultForm: 'tablet', defaultStrength: 20, defaultUnit: 'mg' },
  { name: 'Gastrocalm', defaultForm: 'capsule', defaultStrength: 20, defaultUnit: 'mg' },
  { name: 'PediClear', defaultForm: 'liquid', defaultStrength: 120, defaultUnit: 'mL' },
  { name: 'Neurosol', defaultForm: 'capsule', defaultStrength: 75, defaultUnit: 'mg' },
  { name: 'Respivair', defaultForm: 'liquid', defaultStrength: 5, defaultUnit: 'mL' },
  { name: 'Doloquell', defaultForm: 'tablet', defaultStrength: 500, defaultUnit: 'mg' },
  { name: 'Glucostead', defaultForm: 'tablet', defaultStrength: 850, defaultUnit: 'mg' },
  { name: 'Vascopress', defaultForm: 'tablet', defaultStrength: 5, defaultUnit: 'mg' },
  { name: 'Bactroshield', defaultForm: 'capsule', defaultStrength: 250, defaultUnit: 'mg' },
  { name: 'SootheDerm', defaultForm: 'liquid', defaultStrength: 10, defaultUnit: 'mL' }
];

const MOCK_FOOD_PROFILES = {
  fictimox: {
    referenceId: 'MRC-2026-014',
    excerpt: 'May be administered without regard to meals; taking with food may reduce mild gastrointestinal upset.',
    paraphrases: [
      'Take this medicine with or after a meal to help protect your stomach.',
      'You may take this dose with food or shortly after eating.',
      'Taking this medicine after a meal can help prevent stomach discomfort.',
      'Swallow with water, preferably right after a meal or snack.',
      'Best taken after food with a full glass of water.'
    ]
  },
  zelophen: {
    referenceId: 'MRC-2026-041',
    excerpt: 'Administer immediately after food or with milk to minimize gastric irritation.',
    paraphrases: [
      'Take immediately after a meal or with a glass of milk.',
      'Always take this medicine after eating food.',
      'Take with food or milk to protect your stomach.',
      'Do not take on an empty stomach; take right after a meal.',
      'Have a meal or snack first, then swallow this dose with water.'
    ]
  },
  gastrocalm: {
    referenceId: 'MRC-2026-062',
    excerpt: 'Administer 30 to 60 minutes before the first meal of the day for optimal absorption.',
    paraphrases: [
      'Take 30 to 60 minutes before breakfast on an empty stomach.',
      'Swallow this dose about half an hour to an hour before your morning meal.',
      'Best taken on an empty stomach, 30–60 minutes before eating.',
      'Take before food—ideally 30 to 60 minutes prior to breakfast.',
      'Wait 30 to 60 minutes after taking this medicine before eating.'
    ]
  },
  pediclear: {
    referenceId: 'MRC-2026-088',
    excerpt: 'Can be given with or without food. Measure with an oral syringe or dosing spoon.',
    paraphrases: [
      'Can be taken with or without food; measure each dose carefully.',
      'Food does not affect this medicine. Use a dosing spoon or syringe.',
      'Take before or after meals, using an accurate measuring spoon.',
      'May be given with a snack or on an empty stomach.',
      'Take with or without food. Always use the measuring cup provided.'
    ]
  },
  glucostead: {
    referenceId: 'MRC-2026-103',
    excerpt: 'Take with or immediately after a main meal to reduce stomach upset.',
    paraphrases: [
      'Take with or right after a main meal to keep your stomach comfortable.',
      'Always take this tablet during or immediately after eating.',
      'Swallow with water alongside your meal to reduce stomach upset.',
      'Best taken right after a full meal.',
      'Do not take on an empty stomach; take with your main meal.'
    ]
  }
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchOnlineDrugNames(query) {
  if (typeof fetch === 'undefined' || !query || query.length < 2) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1400);
  try {
    const url = `https://clinicaltables.nlm.nih.gov/api/rxterms/v3/search?terms=${encodeURIComponent(query)}&maxList=6`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return [];
    const data = await res.json();
    const names = Array.isArray(data?.[1]) ? data[1] : [];
    return names.map((name) => ({
      name: String(name).trim(),
      source: 'online_reference'
    }));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export const MedicationLookupProvider = {
  async search(query, localHistory = [], options = {}) {
    const delayMs = options.delayMs ?? 120;
    if (delayMs > 0) await sleep(delayMs);

    const q = String(query || '').trim().toLowerCase();
    const localMatches = (localHistory || [])
      .filter((name) => !q || name.toLowerCase().includes(q))
      .slice(0, 6)
      .map((name) => ({
        name,
        source: 'local_history'
      }));

    if (options.simulateOffline) {
      return {
        status: 'unavailable',
        localMatches,
        externalMatches: []
      };
    }

    const mockMatches = MOCK_REFERENCE_CATALOGUE
      .filter((item) => !q || item.name.toLowerCase().includes(q))
      .slice(0, 6)
      .map((item) => ({
        ...item,
        source: 'mock_reference'
      }));

    const onlineMatches = q.length >= 2 ? await fetchOnlineDrugNames(q) : [];
    const seen = new Set(mockMatches.map((m) => m.name.toLowerCase()));
    const combinedExternal = [
      ...mockMatches,
      ...onlineMatches.filter((m) => !seen.has(m.name.toLowerCase()))
    ].slice(0, 10);

    return {
      status: 'ok',
      localMatches,
      externalMatches: combinedExternal
    };
  }
};

export const FoodEvidenceProvider = {
  async fetchFoodGuidance(medicationName, strengthString = '', options = {}) {
    const delayMs = options.delayMs ?? 120;
    if (delayMs > 0) await sleep(delayMs);

    if (options.simulateOffline) {
      return {
        status: 'unavailable',
        message: 'Food guidance provider is currently unavailable. Enter custom verified wording or omit.'
      };
    }

    const key = String(medicationName || '').trim().toLowerCase();
    const profile = MOCK_FOOD_PROFILES[key];

    if (!profile) {
      return {
        status: 'no_evidence',
        message: `No verified food guidance source found for "${medicationName}${strengthString ? ' ' + strengthString : ''}".`
      };
    }

    return {
      status: 'ok',
      sourceName: 'Mock Reference Compendium (Fictional)',
      referenceId: profile.referenceId,
      retrievedAt: new Date().toISOString(),
      excerpt: profile.excerpt,
      paraphrases: [...profile.paraphrases]
    };
  }
};
