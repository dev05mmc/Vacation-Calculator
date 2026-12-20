const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, 'planner.js'), 'utf8');
const setupEnd = source.indexOf('let today = dateInTimeZone(new Date());');
assert.notEqual(setupEnd, -1, 'planner date helpers must be available before app initialization');
const sandbox = {};
vm.runInNewContext(
  `${source.slice(0, setupEnd)}
globalThis.testHelpers = {
  getScheduleState,
  schedule,
  getPlanDateError,
  getNextDaysOffTimeline
};`,
  sandbox
);
const { getScheduleState, schedule, getPlanDateError, getNextDaysOffTimeline } =
sandbox.testHelpers;
const day = (year, month, date) => Date.UTC(year, month - 1, date);
const anchor = day(2026, 12, 1);
const daysOff = schedule(14, 7, anchor);

test('the first service day anchors days off and the timeline dates', () => {
  const firstReturn = day(2026, 11, 1);
  const nextReturn = firstReturn + 864e5;
  const firstCycle = schedule(14, 7, firstReturn);
  const nextCycle = schedule(14, 7, nextReturn);

  assert.equal(firstCycle(firstReturn + 14 * 864e5), true);
  assert.equal(nextCycle(firstReturn + 14 * 864e5), false);
  assert.equal(nextCycle(nextReturn + 14 * 864e5), true);

  const timelineFor = (cycle, enteredReturn) =>
    getNextDaysOffTimeline(
      cycle,
      firstReturn,
      firstReturn - 60 * 864e5,
      firstReturn + 100 * 864e5,
      enteredReturn
    );
  const firstTimeline = timelineFor(firstCycle, firstReturn);
  const nextTimeline = timelineFor(nextCycle, nextReturn);

  assert.notEqual(
    firstTimeline.nodes[firstTimeline.nodes.length - 1].date,
    nextTimeline.nodes[nextTimeline.nodes.length - 1].date
  );
});

test('days off begin on the selected Cairo-time boundary', () => {
  const before = getScheduleState(new Date('2026-12-15T13:59:59Z'), '16:00', daysOff);
  const atStart = getScheduleState(new Date('2026-12-15T14:00:00Z'), '16:00', daysOff);

  assert.equal(before.scheduleDay, day(2026, 12, 14));
  assert.equal(before.isOnDaysOff, false);
  assert.equal(atStart.scheduleDay, day(2026, 12, 15));
  assert.equal(atStart.isOnDaysOff, true);
});

test('a midnight start switches schedules at local midnight', () => {
  const before = getScheduleState(new Date('2026-12-14T21:59:59Z'), '00:00', daysOff);
  const atStart = getScheduleState(new Date('2026-12-14T22:00:00Z'), '00:00', daysOff);

  assert.equal(before.scheduleDay, day(2026, 12, 14));
  assert.equal(before.isOnDaysOff, false);
  assert.equal(atStart.scheduleDay, day(2026, 12, 15));
  assert.equal(atStart.isOnDaysOff, true);
});

test('the days-off state remains active through the whole break, not just its start hour', () => {
  const midday = getScheduleState(new Date('2026-12-17T10:00:00Z'), '16:00', daysOff);
  const afterBreak = getScheduleState(new Date('2026-12-22T14:00:00Z'), '16:00', daysOff);

  assert.equal(midday.isOnDaysOff, true);
  assert.equal(afterBreak.isOnDaysOff, false);
});

test('the Cairo start-time boundary follows daylight-saving time', () => {
  const before = getScheduleState(new Date('2026-07-14T12:59:59Z'), '16:00', () => false);
  const atStart = getScheduleState(new Date('2026-07-14T13:00:00Z'), '16:00', () => false);

  assert.equal(before.scheduleDay, day(2026, 7, 13));
  assert.equal(atStart.scheduleDay, day(2026, 7, 14));
});

test('date validation identifies missing, impossible, and inconsistent dates', () => {
  const today = day(2026, 12, 8);
  const check = (values) => getPlanDateError(values, today);

  assert.equal(check({ sdate: '', adate: '', rdate: '' }).key, 'allDates');
  assert.equal(
    check({ sdate: '2026-02-30', adate: '2026-03-01', rdate: '2027-01-01' }).key,
    'invalidDate'
  );
  assert.equal(
    check({ sdate: '2027-02-01', adate: '2027-01-15', rdate: '2027-01-31' }).key,
    'startBeforeEnd'
  );
  assert.equal(
    check({ sdate: '2026-12-01', adate: '2026-12-01', rdate: '2026-12-07' }).key,
    'endInPast'
  );
  const anchorError = check({
    sdate: '2026-12-01',
    adate: '2027-01-01',
    rdate: '2026-12-31'
  });
  assert.equal(anchorError.key, 'anchorOutOfRange');
  assert.equal(anchorError.fields.join(','), 'adate');
});
