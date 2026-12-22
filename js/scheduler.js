import {
  BLOCKED_HOUR_START,
  BLOCKED_HOUR_END,
  EARLIEST_SUGGESTED_HOUR,
  PERIODS
} from './constants.js';

export function parseLocalDateTime(dateISO, time24) {
  const dateParts = String(dateISO || '').split('-').map(Number);
  const timeParts = String(time24 || '').split(':').map(Number);
  if (dateParts.length !== 3 || timeParts.length !== 2) {
    throw new Error('Invalid date or time format.');
  }
  const [y, m, d] = dateParts;
  const [hh, mm] = timeParts;
  if ([y, m, d, hh, mm].some((n) => !Number.isInteger(n))) {
    throw new Error('Invalid numeric date/time components.');
  }
  const dt = new Date(y, m - 1, d, hh, mm, 0, 0);
  if (
    dt.getFullYear() !== y ||
    dt.getMonth() !== m - 1 ||
    dt.getDate() !== d ||
    dt.getHours() !== hh ||
    dt.getMinutes() !== mm
  ) {
    throw new Error('Non-existent calendar date or time.');
  }
  return dt;
}

export function formatLocalDateTime(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return {
    dateISO: `${y}-${m}-${d}`,
    time24: `${hh}:${mm}`,
    hour: dt.getHours(),
    minute: dt.getMinutes()
  };
}

/**
 * Formats a 24-hour "HH:MM" string into 12-hour AM/PM display (e.g. "16:00" -> "4:00 PM").
 * @param {string} time24
 * @returns {string}
 */
export function formatTime12h(time24) {
  const parts = String(time24 || '').split(':').map(Number);
  if (parts.length !== 2 || !Number.isInteger(parts[0]) || !Number.isInteger(parts[1])) {
    return String(time24 || '');
  }
  const [h, m] = parts;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const mm = String(m).padStart(2, '0');
  return `${h12}:${mm} ${period}`;
}

export function computeCalendarDayNumber(startDateISO, eventDateISO) {
  const [sy, sm, sd] = startDateISO.split('-').map(Number);
  const [ey, em, ed] = eventDateISO.split('-').map(Number);
  const startUtc = Date.UTC(sy, sm - 1, sd);
  const eventUtc = Date.UTC(ey, em - 1, ed);
  return Math.round((eventUtc - startUtc) / 86400000) + 1;
}

export function classifyPeriod(hour) {
  if (hour >= 6 && hour <= 11) return PERIODS.MORNING;
  if (hour >= 12 && hour <= 17) return PERIODS.AFTERNOON;
  if (hour >= 18 && hour <= 23) return PERIODS.NIGHT;
  return PERIODS.OVERNIGHT;
}

export function isBlockedHour(hour) {
  return hour >= BLOCKED_HOUR_START && hour < BLOCKED_HOUR_END;
}

export function formatDeviationMinutes(minutes) {
  if (!minutes) return '0m';
  const sign = minutes > 0 ? '+' : '-';
  const abs = Math.abs(Math.round(minutes));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (h > 0 && m > 0) return `${sign}${h}h ${m}m`;
  if (h > 0) return `${sign}${h}h`;
  return `${sign}${m}m`;
}

function buildEvent({
  doseIndex,
  startDateISO,
  timestampMs,
  originalTimestampMs,
  prevTimestampMs,
  expectedStepMinutes
}) {
  const dt = new Date(timestampMs);
  const { dateISO, time24, hour } = formatLocalDateTime(dt);
  const blocked = isBlockedHour(hour);
  const deviationMinutes = Math.round((timestampMs - originalTimestampMs) / 60000);
  const elapsedMinutesFromPrev = prevTimestampMs === null
    ? null
    : Math.round((timestampMs - prevTimestampMs) / 60000);

  let hasIntervalConflict = false;
  let conflictReason = null;

  if (elapsedMinutesFromPrev !== null && elapsedMinutesFromPrev <= 0) {
    hasIntervalConflict = true;
    conflictReason = 'Severe Interval Conflict: Dose occurs at or before the previous dose.';
  } else if (deviationMinutes !== 0) {
    hasIntervalConflict = true;
    conflictReason = `Shifted ${formatDeviationMinutes(deviationMinutes)} from exact reference time.`;
  } else if (
    elapsedMinutesFromPrev !== null &&
    expectedStepMinutes !== null &&
    Math.abs(elapsedMinutesFromPrev - expectedStepMinutes) > 0
  ) {
    hasIntervalConflict = true;
    conflictReason = `Elapsed interval is ${elapsedMinutesFromPrev}m (expected ${expectedStepMinutes}m).`;
  }

  return {
    eventId: `evt_${doseIndex}`,
    doseIndex,
    dayNumber: computeCalendarDayNumber(startDateISO, dateISO),
    dateISO,
    time24,
    timestampMs,
    period: classifyPeriod(hour),
    isBlockedHour: blocked,
    originalTimestampMs,
    deviationMinutes,
    elapsedMinutesFromPrev,
    hasIntervalConflict,
    conflictReason
  };
}

export function computeReferenceSchedule(frequencyRule) {
  const intervalHours = Number(frequencyRule?.intervalHours);
  const durationDays = Number(frequencyRule?.durationDays);
  const startDate = String(frequencyRule?.startDate || '');
  const startTime = String(frequencyRule?.startTime || '');

  if (!Number.isFinite(intervalHours) || intervalHours <= 0) {
    throw new Error('intervalHours must be a positive number.');
  }
  if (!Number.isInteger(durationDays) || durationDays < 1) {
    throw new Error('durationDays must be a whole number >= 1.');
  }

  const startDt = parseLocalDateTime(startDate, startTime);
  const startMs = startDt.getTime();
  const endWindowMs = startMs + durationDays * 24 * 60 * 60 * 1000;
  const stepMs = Math.round(intervalHours * 60 * 60 * 1000);
  const expectedStepMinutes = Math.round(intervalHours * 60);

  const events = [];
  let currentMs = startMs;
  let prevMs = null;
  let doseIndex = 1;
  let blockedHourCount = 0;
  let crossesMidnightCount = 0;
  let prevDateISO = startDate;

  while (currentMs < endWindowMs) {
    const evt = buildEvent({
      doseIndex,
      startDateISO: startDate,
      timestampMs: currentMs,
      originalTimestampMs: currentMs,
      prevTimestampMs: prevMs,
      expectedStepMinutes
    });

    if (evt.isBlockedHour) blockedHourCount++;
    if (doseIndex > 1 && evt.dateISO !== prevDateISO) crossesMidnightCount++;

    events.push(evt);
    prevMs = currentMs;
    prevDateISO = evt.dateISO;
    currentMs += stepMs;
    doseIndex++;
  }

  return {
    events,
    totalDoses: events.length,
    blockedHourCount,
    crossesMidnightCount,
    isExact: true
  };
}

export function computeSuggestedProposals(referenceSchedule, frequencyRule) {
  const refEvents = referenceSchedule?.events || [];
  if (refEvents.length === 0) return [];

  const startDate = frequencyRule.startDate;
  const intervalHours = Number(frequencyRule.intervalHours);
  const expectedStepMinutes = Math.round(intervalHours * 60);
  const stepMs = Math.round(intervalHours * 60 * 60 * 1000);

  if (referenceSchedule.blockedHourCount === 0) {
    return [
      {
        proposalId: 'proposal_1',
        title: 'No Blocked-Hour Conflicts',
        badge: 'Matches Exact Reference Schedule',
        hasDeviations: false,
        hasSevereConflict: false,
        description: 'All doses fall between 6:00 AM and 11:59 PM. No adjustments needed.',
        events: refEvents.map((e) => ({ ...e }))
      }
    ];
  }

  const proposalAEvents = [];
  let prevAMs = null;
  let hasSevereA = false;

  for (let i = 0; i < refEvents.length; i++) {
    const ref = refEvents[i];
    let targetMs = ref.timestampMs;

    if (ref.isBlockedHour) {
      const dt = new Date(ref.timestampMs);
      dt.setHours(EARLIEST_SUGGESTED_HOUR, 0, 0, 0);
      targetMs = dt.getTime();
    }

    const evt = buildEvent({
      doseIndex: ref.doseIndex,
      startDateISO: startDate,
      timestampMs: targetMs,
      originalTimestampMs: ref.timestampMs,
      prevTimestampMs: prevAMs,
      expectedStepMinutes
    });

    if (evt.elapsedMinutesFromPrev !== null && evt.elapsedMinutesFromPrev <= 0) {
      hasSevereA = true;
    }
    proposalAEvents.push(evt);
    prevAMs = targetMs;
  }

  const proposalBEvents = [];
  let prevBMs = null;
  let currentBMs = refEvents[0].timestampMs;

  for (let i = 0; i < refEvents.length; i++) {
    const ref = refEvents[i];
    const candidateDt = new Date(currentBMs);
    if (isBlockedHour(candidateDt.getHours())) {
      candidateDt.setHours(EARLIEST_SUGGESTED_HOUR, 0, 0, 0);
      currentBMs = candidateDt.getTime();
    }

    const evt = buildEvent({
      doseIndex: ref.doseIndex,
      startDateISO: startDate,
      timestampMs: currentBMs,
      originalTimestampMs: ref.timestampMs,
      prevTimestampMs: prevBMs,
      expectedStepMinutes
    });

    proposalBEvents.push(evt);
    prevBMs = currentBMs;
    currentBMs += stepMs;
  }

  return [
    {
      proposalId: 'proposal_1',
      title: 'Option A: Shift Blocked Doses to 6:00 AM (Anchor Rest)',
      badge: 'Proposed Adjustment (Contains Deviations — Pharmacist Review Required)',
      hasDeviations: true,
      hasSevereConflict: hasSevereA,
      description: 'Moves 12:00 AM–5:59 AM doses to 6:00 AM on the same day while keeping all other doses at their exact reference times.',
      events: proposalAEvents
    },
    {
      proposalId: 'proposal_2',
      title: 'Option B: Cascade From 6:00 AM (Preserve Interval Forward)',
      badge: 'Proposed Adjustment (Contains Deviations — Pharmacist Review Required)',
      hasDeviations: true,
      hasSevereConflict: false,
      description: 'Moves any 12:00 AM–5:59 AM dose to 6:00 AM and shifts subsequent doses forward by the prescribed interval.',
      events: proposalBEvents
    }
  ];
}

export function applyManualTimeEdit(events, doseIndex, newTime24, frequencyRule) {
  const expectedStepMinutes = Math.round(Number(frequencyRule.intervalHours) * 60);
  const startDate = frequencyRule.startDate;
  const updated = [];
  let prevMs = null;

  for (const evt of events) {
    let targetMs = evt.timestampMs;
    if (evt.doseIndex === doseIndex) {
      targetMs = parseLocalDateTime(evt.dateISO, newTime24).getTime();
    }
    const rebuilt = buildEvent({
      doseIndex: evt.doseIndex,
      startDateISO: startDate,
      timestampMs: targetMs,
      originalTimestampMs: evt.originalTimestampMs,
      prevTimestampMs: prevMs,
      expectedStepMinutes
    });
    updated.push(rebuilt);
    prevMs = targetMs;
  }

  return updated;
}

export function groupEventsForEnvelope(events, durationDays) {
  const dayMap = new Map();

  for (const evt of events || []) {
    if (!dayMap.has(evt.dayNumber)) {
      dayMap.set(evt.dayNumber, {
        dayNumber: evt.dayNumber,
        dateISO: evt.dateISO,
        morning: [],
        afternoon: [],
        night: [],
        overnight: [],
        allTimes: []
      });
    }
    const bucket = dayMap.get(evt.dayNumber);
    const displayTime = formatTime12h(evt.time24);
    bucket[evt.period].push(displayTime);
    bucket.allTimes.push(`${displayTime} (${evt.period})`);
  }

  const days = Array.from(dayMap.values()).sort((a, b) => a.dayNumber - b.dayNumber);
  const mode = Number(durationDays) <= 7 ? 'day_grid' : 'summary_print';

  const summaryLines = [];
  if (days.length > 0) {
    let groupStart = days[0].dayNumber;
    let groupEnd = days[0].dayNumber;
    let groupSignature = days[0].allTimes.join(', ');

    const flushGroup = () => {
      const label = groupStart === groupEnd ? `Day ${groupStart}` : `Days ${groupStart}–${groupEnd}`;
      summaryLines.push(`${label}: ${groupSignature}`);
    };

    for (let i = 1; i < days.length; i++) {
      const sig = days[i].allTimes.join(', ');
      if (sig === groupSignature && days[i].dayNumber === groupEnd + 1) {
        groupEnd = days[i].dayNumber;
      } else {
        flushGroup();
        groupStart = days[i].dayNumber;
        groupEnd = days[i].dayNumber;
        groupSignature = sig;
      }
    }
    flushGroup();
  }

  return { mode, days, summaryLines };
}
