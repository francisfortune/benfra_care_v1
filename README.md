# Seek Care MVP (v1.2)

A phone-first, offline-capable pharmacist dispensing communication prototype built with **HTML5, Tailwind CSS, and modular Vanilla JavaScript (ES6+)**.

## Local Run Instructions

Serve the directory with any static HTTP server (required for ES6 `<script type="module">` imports):

```bash
cd seek-care-mvp
python3 -m http.server 8080
```

Then open `http://localhost:8080` in your browser (or `http://localhost:8080/?test=1` to run the automated unit test suite immediately).

## Architecture Overview

- `js/constants.js`: Locked v1.2 presets, blocked-hour boundaries (`00:00–05:59`), time-of-day cutoffs, 10-colour accessible palette, and auxiliary chips.
- `js/models.js`: Pure domain factories (`DispensingRecord`, `MedicationRecord`, `EnvelopePresentation`), field validation, and deterministic FNV-1a record hashing for stale-approval detection.
- `js/scheduler.js`: Pure deterministic scheduling engine (`computeReferenceSchedule`, `computeSuggestedProposals`, `applyManualTimeEdit`, `groupEventsForEnvelope`).
- `js/quantity.js`: Pure tablet/capsule quantity comparison engine (blocks Liquid and When Necessary modes).
- `js/coding.js`: Stable, unique Colour/Alphabet allocator bound to `med.id` with capacity exhaustion detection.
- `js/providers.js`: Replaceable `MedicationLookupProvider` and `FoodEvidenceProvider` interfaces with fictional mock data and simulated offline toggles.
- `js/state.js`: Reactive pub/sub store synced to `sessionStorage`.
- `js/ui/*`: Decoupled phone-first screens (`max-w-[440px]`), slide-up Food Guidance bottom sheet, and shared WYSIWYG envelope renderer.
- `css/print.css`: `@media print` rules enforcing 1 envelope per page (`page-break-after: always`) and monochrome legibility.

## Backend Handoff Notes

1. Swap `MedicationLookupProvider` and `FoodEvidenceProvider` in `js/providers.js` with authenticated REST/GraphQL endpoints while preserving their return contracts.
2. Persist `DispensingRecord` (from `js/state.js`) to your backend dispensing store; `EnvelopePresentation` remains cleanly separated from clinical fields.
