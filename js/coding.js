import { COLOUR_PALETTE, ALPHABET_SEQUENCE } from './constants.js';

/**
 * Generates an Excel-style overflow letter (AA, AB, ...) for index >= 26.
 * @param {number} index
 * @returns {string}
 */
function getAlphabetForIndex(index) {
  if (index < ALPHABET_SEQUENCE.length) {
    return ALPHABET_SEQUENCE[index];
  }
  const first = ALPHABET_SEQUENCE[Math.floor((index - 26) / 26) % 26];
  const second = ALPHABET_SEQUENCE[(index - 26) % 26];
  return `${first}${second}`;
}

/**
 * Assigns stable, unique Colour and Alphabet codes bound to med.id.
 * Editing or reordering medications never changes existing assignments.
 * Deleting a medication frees its slot only for future additions.
 * @param {Array<object>} medications
 * @param {Record<string, object>} existingAssignments
 * @returns {{ assignments: Record<string, object>, colourCapacityReached: boolean, alphabetCapacityReached: boolean }}
 */
export function reconcileCodingAssignments(medications, existingAssignments = {}) {
  const activeIds = new Set((medications || []).map((m) => m.id));
  const assignments = {};
  const usedColourIds = new Set();
  const usedAlphabets = new Set();

  // Preserve existing assignments for active medications
  for (const med of medications || []) {
    const existing = existingAssignments[med.id];
    if (existing) {
      assignments[med.id] = { ...existing };
      if (!existing.isColourOverflow) usedColourIds.add(existing.colourId);
      usedAlphabets.add(existing.alphabet);
    }
  }

  let overflowIdx = 0;

  for (const med of medications || []) {
    if (assignments[med.id]) continue;

    // Find first unused colour
    const freeColour = COLOUR_PALETTE.find((c) => !usedColourIds.has(c.id));
    let colourInfo;
    if (freeColour) {
      usedColourIds.add(freeColour.id);
      colourInfo = {
        colourId: freeColour.id,
        colourHex: freeColour.hex,
        colourName: freeColour.name,
        isColourOverflow: false
      };
    } else {
      colourInfo = {
        colourId: `overflow_${overflowIdx++}`,
        colourHex: '#FFFFFF',
        colourName: 'Capacity Overflow (Neutral)',
        isColourOverflow: true
      };
    }

    // Find first unused alphabet
    let alphaIndex = 0;
    let letter = getAlphabetForIndex(alphaIndex);
    while (usedAlphabets.has(letter)) {
      alphaIndex++;
      letter = getAlphabetForIndex(alphaIndex);
    }
    usedAlphabets.add(letter);

    assignments[med.id] = {
      ...colourInfo,
      alphabet: letter,
      isAlphabetOverflow: alphaIndex >= ALPHABET_SEQUENCE.length
    };
  }

  // Clean up any deleted IDs not in activeIds (already excluded above)
  const colourCapacityReached = (medications || []).length > COLOUR_PALETTE.length;
  const alphabetCapacityReached = (medications || []).length > ALPHABET_SEQUENCE.length;

  return {
    assignments,
    colourCapacityReached,
    alphabetCapacityReached
  };
}
