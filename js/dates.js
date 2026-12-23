(function (root) {
  'use strict';
  const Planner = (root.Planner = root.Planner || {});
  const { SCHEDULE_TIME_ZONE, DATE_FIELD_IDS } = Planner.config;

  const timeZoneFormatter = new Intl.DateTimeFormat('en-u-ca-gregory-nu-latn', {
    timeZone: SCHEDULE_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  });

  const zonedParts = (instant) => {
    const parts = {};
    for (const part of timeZoneFormatter.formatToParts(instant)) {
      if (['year', 'month', 'day', 'hour', 'minute', 'second'].includes(part.type)) {
        parts[part.type] = Number(part.value);
      }
    }
    return parts;
  };

  const dateInTimeZone = (instant) => {
    const { year, month, day } = zonedParts(instant);
    return Date.UTC(year, month - 1, day);
  };

  function dateAtTimeInTimeZone(date, time) {
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
    if (!match) throw new RangeError(`Invalid schedule time: ${time}`);
    const day = new Date(date);
    const target = Date.UTC(
      day.getUTCFullYear(),
      day.getUTCMonth(),
      day.getUTCDate(),
      Number(match[1]),
      Number(match[2])
    );
    const wallTime = (parts) =>
      Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
    const offsets = new Set();
    for (let hours = -36; hours <= 36; hours += 6) {
      const sample = target + hours * 36e5;
      offsets.add(wallTime(zonedParts(new Date(sample))) - sample);
    }
    const candidates = [...offsets].map((offset) => target - offset);
    const exact = candidates.filter(
      (candidate) => wallTime(zonedParts(new Date(candidate))) === target
    );
    if (exact.length) return new Date(Math.min(...exact));
    const afterGap = candidates
      .map((candidate) => ({
        candidate,
        localTime: wallTime(zonedParts(new Date(candidate)))
      }))
      .filter((entry) => entry.localTime > target)
      .sort((a, b) => a.localTime - b.localTime || a.candidate - b.candidate);
    if (afterGap.length) return new Date(afterGap[0].candidate);
    throw new RangeError(`Could not resolve schedule time in ${SCHEDULE_TIME_ZONE}`);
  }

  const parse = (s) => {
    const [a, b, c] = s.split('-').map(Number);
    return Date.UTC(a, b - 1, c);
  };
  const iso = (t) => new Date(t).toISOString().slice(0, 10);

  function validDateValue(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const timestamp = parse(value);
    return Number.isFinite(timestamp) && iso(timestamp) === value;
  }

  function getPlanDateError(values, today) {
    const missing = DATE_FIELD_IDS.filter((id) => !values[id]);
    if (missing.length) return { key: 'allDates', fields: missing };
    const invalid = DATE_FIELD_IDS.filter((id) => !validDateValue(values[id]));
    if (invalid.length) return { key: 'invalidDate', fields: invalid };
    const start = parse(values.sdate);
    const anchor = parse(values.adate);
    const end = parse(values.rdate);
    if (start >= end) return { key: 'startBeforeEnd', fields: ['sdate', 'rdate'] };
    if (end < today) return { key: 'endInPast', fields: ['rdate'] };
    if (anchor < start || anchor > end) return { key: 'anchorOutOfRange', fields: ['adate'] };
    return null;
  }

  Planner.dates = {
    dateInTimeZone,
    dateAtTimeInTimeZone,
    parse,
    iso,
    validDateValue,
    getPlanDateError
  };
})(typeof window !== 'undefined' ? window : globalThis);
