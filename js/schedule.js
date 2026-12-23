(function (root) {
  'use strict';
  const Planner = (root.Planner = root.Planner || {});
  const { D } = Planner.config;
  const { dateInTimeZone, dateAtTimeInTimeZone } = Planner.dates;

  const FEB_START = Date.UTC(2027, 1, 1);
  const FEB_END = Date.UTC(2027, 2, 1);

  const mk = (N, V, anchor) => {
    const P = N + V;
    const v0 = anchor + N * D;
    const vs = v0 + ((2 - new Date(v0).getUTCDay() + 7) % 7) * D;
    return (t) => ((Math.round((t - vs) / D) % P) + P) % P < V;
  };

  const schedule = (N, V, anchor) => {
    const normal = mk(N, V, anchor);
    return (t) =>
      t >= FEB_START && t < FEB_END
        ? Math.floor((t - FEB_START) / D) % 14 >= 7
        : normal(t);
  };

  function getScheduleState(instant, daysOffStartTime, isVacation) {
    const today = dateInTimeZone(instant);
    const scheduleDay =
      instant < dateAtTimeInTimeZone(today, daysOffStartTime) ? today - D : today;
    return { today, scheduleDay, isOnDaysOff: isVacation(scheduleDay) };
  }

  function getNextDaysOffTimeline(isVacation, scheduleDay, start, end, enteredReturn) {
    let next = Math.max(scheduleDay, start) + D;
    while (next <= end && !(isVacation(next) && !isVacation(next - D))) next += D;
    if (next > end) return null;

    // First checkpoint: the first service day after the last days off.
    let first = null;
    if (isVacation(scheduleDay)) {
      first = scheduleDay + D;
      while (isVacation(first)) first += D;
    } else {
      if (
        Number.isFinite(enteredReturn) &&
        enteredReturn >= start &&
        enteredReturn <= scheduleDay &&
        scheduleDay - enteredReturn <= 60 * D
      ) {
        first = enteredReturn;
        for (let x = enteredReturn; x <= scheduleDay; x += D) {
          if (isVacation(x)) {
            first = null;
            break;
          }
        }
      }
      if (first === null) {
        let x = scheduleDay;
        for (let i = 0; i < 60 && x >= start && !isVacation(x); i++) x -= D;
        first = x >= start && isVacation(x) ? x + D : start;
      }
    }
    if (first >= next) return null;

    let friday = next - D;
    while (friday > first && new Date(friday).getUTCDay() !== 5) friday -= D;
    const hasFriday = friday > first;
    const mid = first + 7 * D;
    const nodes = [{ date: first, kind: 'firstHalf' }];
    if (mid < next && (!hasFriday || mid < friday)) nodes.push({ date: mid, kind: 'ending' });
    if (hasFriday) nodes.push({ date: friday, kind: 'anyStatus' });
    nodes.push({ date: next, kind: 'daysOffStart' });
    return { nodes };
  }

  function count(isVac, ret, today) {
    let w = 0;
    let v = 0;
    for (let t = today; t <= ret; t += D) isVac(t) ? v++ : w++;
    return { w, v };
  }

  Planner.schedule = {
    create: schedule,
    getState: getScheduleState,
    getNextDaysOffTimeline,
    count
  };
})(typeof window !== 'undefined' ? window : globalThis);
