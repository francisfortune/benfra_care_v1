/**
 * Pure deterministic scheduling module (no DOM / screen dependencies).
 * All times are whole minutes of day [0..1439] or course minutes [0..days*1440).
 */

export function toMin(hhmm) {
  const parts = String(hhmm || '').split(':').map(Number);
  if (parts.length !== 2 || !Number.isInteger(parts[0]) || !Number.isInteger(parts[1])) {
    return null;
  }
  const [h, m] = parts;
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function toHHMM(minuteOfDay) {
  const m = ((Math.round(minuteOfDay) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatGap(minutes) {
  if (minutes === null || minutes === undefined) return '—';
  const abs = Math.round(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (h > 0 && m > 0) return `${h} h ${m} m`;
  if (h > 0) return `${h} h`;
  return `${m} m`;
}

export function isMinuteInSleep(minuteOfDay, sleep) {
  if (!sleep || !sleep.enabled) return false;
  const from = typeof sleep.fromMin === 'number' ? sleep.fromMin : toMin(sleep.from);
  const to = typeof sleep.toMin === 'number' ? sleep.toMin : toMin(sleep.to);
  if (from === null || to === null || from === to) return false;
  const m = ((minuteOfDay % 1440) + 1440) % 1440;
  if (from < to) {
    return m >= from && m < to;
  }
  return m >= from || m < to;
}

function normalizeSleep(sleep) {
  const fromStr = sleep?.from || '00:00';
  const toStr = sleep?.to || '06:00';
  const fromMin = toMin(fromStr) ?? 0;
  const toMinVal = toMin(toStr) ?? 360;
  const enabled = Boolean(sleep?.enabled) && fromMin !== toMinVal;
  return {
    enabled,
    from: toHHMM(fromMin),
    to: toHHMM(toMinVal),
    fromMin,
    toMin: toMinVal
  };
}

/**
 * Counts exact-reference doses inside sleep for all 1,440 start minutes
 * using pure integer math (fast even for 0.25h over 30 days).
 */
function computeStartSuggestions(intervalMin, durationDays, sleep) {
  if (!sleep.enabled) {
    return {
      enabled: false,
      perfect: true,
      minHits: 0,
      totalExact: Math.ceil((durationDays * 1440) / intervalMin),
      ranges: []
    };
  }

  const courseMin = durationDays * 1440;
  const { fromMin, toMin: wakeMin } = sleep;
  const wraps = fromMin > wakeMin;
  const hitsPerStart = new Int32Array(1440);
  let minHits = Infinity;

  for (let s = 0; s < 1440; s++) {
    let hits = 0;
    for (let t = s; t < courseMin; t += intervalMin) {
      const mod = t % 1440;
      if (wraps ? (mod >= fromMin || mod < wakeMin) : (mod >= fromMin && mod < wakeMin)) {
        hits++;
      }
    }
    hitsPerStart[s] = hits;
    if (hits < minHits) minHits = hits;
  }

  const ranges = [];
  let inRange = false;
  let rangeStart = 0;

  for (let s = 0; s < 1440; s++) {
    if (hitsPerStart[s] === minHits) {
      if (!inRange) {
        inRange = true;
        rangeStart = s;
      }
    } else if (inRange) {
      ranges.push({ from: rangeStart, to: s - 1 });
      inRange = false;
    }
  }
  if (inRange) {
    ranges.push({ from: rangeStart, to: 1439 });
  }

  // Merge wrap-around range if both 0 and 1439 are included
  if (ranges.length > 1 && ranges[0].from === 0 && ranges[ranges.length - 1].to === 1439) {
    const last = ranges.pop();
    ranges[0] = { from: last.from, to: ranges[0].to };
  }

  const formattedRanges = ranges.map((r) => ({
    from: r.from,
    to: r.to,
    label: `${toHHMM(r.from)} to ${toHHMM(r.to)}`
  }));

  const totalExact = Math.ceil((courseMin - (toMin('08:00') % intervalMin)) / intervalMin);

  return {
    enabled: true,
    perfect: minHits === 0,
    minHits,
    totalExact,
    ranges: formattedRanges
  };
}

function buildExactEvents(startMin, intervalMin, durationDays, sleep) {
  const courseMin = durationDays * 1440;
  const events = [];
  for (let t = startMin; t < courseMin; t += intervalMin) {
    const mod = t % 1440;
    events.push({
      absMin: t,
      day: Math.floor(t / 1440) + 1,
      minute: mod,
      time: toHHMM(mod),
      inSleep: isMinuteInSleep(mod, sleep),
      ignored: false,
      reason: isMinuteInSleep(mod, sleep) ? 'inSleep' : 'ok'
    });
  }
  return events;
}

function buildFreshEvents(startMin, freshMin, intervalMin, durationDays, sleep) {
  const events = [];

  // Day 1: keep startMin and every dose outside sleep; ignore the rest
  for (let t = startMin; t < 1440; t += intervalMin) {
    const mod = t;
    const inSleep = isMinuteInSleep(mod, sleep);
    const ignored = t !== startMin && inSleep;
    events.push({
      absMin: t,
      day: 1,
      minute: mod,
      time: toHHMM(mod),
      inSleep,
      ignored,
      reason: ignored ? 'inSleep' : (inSleep ? 'inSleep' : 'ok')
    });
  }

  // Day 2 onward
  for (let d = 2; d <= durationDays; d++) {
    const dayBase = (d - 1) * 1440;
    // Check rollover from last kept dose of previous day before freshMin
    const prevKept = [...events].reverse().find((e) => !e.ignored);
    if (prevKept) {
      const rolloverAbs = prevKept.absMin + intervalMin;
      const rolloverDay = Math.floor(rolloverAbs / 1440) + 1;
      const rolloverMod = rolloverAbs % 1440;
      if (rolloverDay === d && rolloverMod < freshMin) {
        const inSleep = isMinuteInSleep(rolloverMod, sleep);
        events.push({
          absMin: rolloverAbs,
          day: d,
          minute: rolloverMod,
          time: toHHMM(rolloverMod),
          inSleep,
          ignored: true,
          reason: inSleep ? 'inSleep' : 'notScheduled'
        });
      }
    }

    // Restart at freshMin and repeat until midnight
    for (let m = freshMin; m < 1440; m += intervalMin) {
      const inSleep = isMinuteInSleep(m, sleep);
      const ignored = m !== freshMin && inSleep;
      events.push({
        absMin: dayBase + m,
        day: d,
        minute: m,
        time: toHHMM(m),
        inSleep,
        ignored,
        reason: ignored ? 'inSleep' : (inSleep ? 'inSleep' : 'ok')
      });
    }
  }

  return events;
}

function getSixHourPattern(startMin, mode, sleep) {
  // Base 6h times in [0..1439]
  const base = [0, 1, 2, 3].map((k) => (startMin + k * 360) % 1440).sort((a, b) => a - b);

  if (mode === 'A') {
    const shifted = base.map((m) => (isMinuteInSleep(m, sleep) ? sleep.toMin : m));
    const unique = Array.from(new Set(shifted)).sort((a, b) => a - b);
    return unique;
  }

  if (mode === 'B') {
    return base.filter((m) => !isMinuteInSleep(m, sleep));
  }

  if (mode === 'C') {
    // Four doses in waking hours: from anchorStart to 1h before sleep, gaps in [30..300] min
    const maxAllowedGap = 300;
    const minAllowedGap = 30;
    const wakeStart = sleep.enabled ? sleep.toMin : startMin;
    const lastAllowed = sleep.enabled ? ((sleep.fromMin - 60 + 1440) % 1440) : ((startMin + 900) % 1440);

    // Compute waking span from wakeStart to lastAllowed
    const spanFromWake = ((lastAllowed - wakeStart + 1440) % 1440) || 900;
    let anchor = startMin;
    const spanFromStart = (lastAllowed - startMin + 1440) % 1440;

    if (isMinuteInSleep(startMin, sleep) || spanFromStart < 3 * minAllowedGap || spanFromStart > spanFromWake) {
      anchor = wakeStart;
    }

    const availableSpan = (lastAllowed - anchor + 1440) % 1440;
    const rawStep = Math.round(availableSpan / 3);
    const step = Math.max(minAllowedGap, Math.min(maxAllowedGap, rawStep));
    return [0, 1, 2, 3].map((k) => (anchor + k * step) % 1440).sort((a, b) => a - b);
  }

  return base;
}

function buildPatternEvents(pattern, startMin, durationDays, sleep) {
  const events = [];
  for (let d = 1; d <= durationDays; d++) {
    const dayBase = (d - 1) * 1440;
    for (const m of pattern) {
      if (d === 1 && m < startMin) continue;
      const inSleep = isMinuteInSleep(m, sleep);
      events.push({
        absMin: dayBase + m,
        day: d,
        minute: m,
        time: toHHMM(m),
        inSleep,
        ignored: false,
        reason: inSleep ? 'inSleep' : 'ok'
      });
    }
  }
  return events;
}

export const SeekSchedule = {
  build(input = {}) {
    const rawInterval = Number(input.intervalHours);
    const intervalHours = Number.isFinite(rawInterval) && rawInterval >= 0.25 ? rawInterval : 8;
    const intervalMin = Math.round(intervalHours * 60);
    const startMin = toMin(input.startTime) ?? 480;
    const rawDays = Number(input.durationDays);
    const durationDays = Number.isInteger(rawDays) && rawDays >= 1 ? Math.min(30, rawDays) : 1;
    const sleep = normalizeSleep(input.sleep);

    const isSixHour = intervalMin === 360;
    const isTwentyFourPlus = intervalHours >= 24;

    const options = isSixHour
      ? ['exact', 'A', 'B', 'C', 'D']
      : isTwentyFourPlus
        ? ['exact']
        : ['exact', 'fresh'];

    const requestedMode = input.mode || 'exact';
    const mode = options.includes(requestedMode) ? requestedMode : 'exact';

    const suggestedFreshMin = isMinuteInSleep(startMin, sleep) ? sleep.toMin : startMin;
    const suggestedFresh = toHHMM(suggestedFreshMin);
    const freshMin = input.freshStart ? (toMin(input.freshStart) ?? suggestedFreshMin) : suggestedFreshMin;
    const freshStart = mode === 'fresh' ? toHHMM(freshMin) : null;

    const exactEvents = buildExactEvents(startMin, intervalMin, durationDays, sleep);
    const exactInSleep = exactEvents.filter((e) => e.inSleep).length;

    let rawEvents = [];
    if (mode === 'exact') {
      rawEvents = exactEvents;
    } else if (mode === 'fresh') {
      rawEvents = buildFreshEvents(startMin, freshMin, intervalMin, durationDays, sleep);
    } else if (mode === 'D') {
      rawEvents = buildExactEvents(startMin, 480, durationDays, sleep);
    } else {
      const pattern = getSixHourPattern(startMin, mode, sleep);
      rawEvents = buildPatternEvents(pattern, startMin, durationDays, sleep);
    }

    // Group by day and compute gapMinutes from previous kept dose
    const daysMap = new Map();
    for (let d = 1; d <= durationDays; d++) {
      daysMap.set(d, { day: d, kept: 0, ignored: 0, doses: [] });
    }

    let prevKeptAbs = null;
    let keptIdx = 0;

    for (const evt of rawEvents) {
      let gapMinutes = null;
      let index = null;
      if (!evt.ignored) {
        keptIdx++;
        index = keptIdx;
        if (prevKeptAbs !== null) {
          gapMinutes = evt.absMin - prevKeptAbs;
        }
        prevKeptAbs = evt.absMin;
        daysMap.get(evt.day).kept++;
      } else {
        daysMap.get(evt.day).ignored++;
      }

      daysMap.get(evt.day).doses.push({
        time: evt.time,
        minute: evt.minute,
        inSleep: evt.inSleep,
        ignored: evt.ignored,
        reason: evt.reason,
        gapMinutes,
        index
      });
    }

    const days = Array.from(daysMap.values());
    const scheduled = rawEvents.filter((e) => !e.ignored).length;
    const ignored = rawEvents.filter((e) => e.ignored).length;
    const notScheduled = rawEvents.filter((e) => e.ignored && e.reason === 'notScheduled').length;
    const scheduledInSleep = rawEvents.filter((e) => !e.ignored && e.inSleep).length;

    const starts = computeStartSuggestions(intervalMin, durationDays, sleep);
    starts.totalExact = exactEvents.length;

    return {
      mode,
      freshStart,
      suggestedFresh,
      isSixHour,
      options,
      starts,
      days,
      totals: {
        scheduled,
        exact: exactEvents.length,
        exactInSleep,
        ignored,
        notScheduled,
        scheduledInSleep
      }
    };
  }
};
