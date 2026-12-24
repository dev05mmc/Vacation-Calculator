const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const moduleFiles = [
  'config.js',
  'dates.js',
  'translations.js',
  'i18n.js',
  'schedule.js',
  'timeline.js',
  'calendar.js',
  'saved-plans.js'
];
const source = moduleFiles
  .map((file) => fs.readFileSync(path.join(__dirname, 'js', file), 'utf8'))
  .join('\n;\n');
const sandbox = {
  localStorage: (() => {
    const store = new Map();
    return {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => {
        store.set(key, String(value));
      },
      removeItem: (key) => {
        store.delete(key);
      },
      clear: () => {
        store.clear();
      }
    };
  })()
};
vm.runInNewContext(source, sandbox);
const Planner = sandbox.Planner;
assert.ok(Planner, 'modules should expose the Planner namespace');
const {
  getState: getScheduleState,
  getNextDaysOffTimeline
} = Planner.schedule;
const schedule = Planner.schedule.create;
const { getPlanDateError } = Planner.dates;
const { t, setLanguage } = Planner.i18n;
const {
  escapeHtml,
  readDayNotes,
  writeDayNotes,
  getCalendarDayInfo,
  renderCalendarDayDetails
} = Planner.calendar;
const {
  setCompact,
  readCompactTimelinePreference,
  writeCompactTimelinePreference,
  readCheckpointState,
  writeCheckpointState,
  checkpointStatusText,
  renderNextDaysOffTimeline
} = Planner.timeline;
const {
  validPlanSettings,
  parseStoredPlans,
  upsertSavedPlan,
  removeSavedPlan
} = Planner.savedPlans;
const day = (year, month, date) => Date.UTC(year, month - 1, date);
const plain = (value) => JSON.parse(JSON.stringify(value));
const anchor = day(2026, 12, 1);
const daysOff = schedule(14, 7, anchor);
const resetBetweenTests = () => {
  sandbox.localStorage.clear();
  setLanguage('en');
  setCompact(false);
};

test('the first service day anchors days off and the timeline dates', () => {
  const firstReturn = day(2026, 11, 3);
  const nextReturn = firstReturn + 7 * 864e5;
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

test('days off begin on Tuesdays outside February even when the anchor is mid-week', () => {
  const sundayAnchor = day(2026, 11, 1);
  const snaked = schedule(14, 7, sundayAnchor);

  assert.equal(snaked(day(2026, 11, 15)), false);
  assert.equal(snaked(day(2026, 11, 16)), false);
  assert.equal(snaked(day(2026, 11, 17)), true);
  assert.equal(snaked(day(2026, 11, 23)), true);
  assert.equal(snaked(day(2026, 11, 24)), false);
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

test('timeline rendering shows checkpoints, dynamic days left, compact mode, and active segment', () => {
  resetBetweenTests();
  const testToday = day(2026, 11, 11);
  const timeline = {
    nodes: [
      { date: day(2026, 11, 3), kind: 'firstHalf' },
      { date: day(2026, 11, 10), kind: 'ending' },
      { date: day(2026, 11, 13), kind: 'anyStatus' },
      { date: day(2026, 11, 17), kind: 'daysOffStart' }
    ]
  };

  const initial = renderNextDaysOffTimeline(timeline, { today: testToday });
  assert.match(initial, /<section class="panel tl-panel" data-timeline>/);
  assert.ok(!initial.includes('data-action="toggle-compact"'));
  assert.ok(!initial.includes('tl-summary'));
  assert.ok(!initial.includes('tlHint'));
  assert.ok(
    initial.includes(
      '<input type="checkbox" class="tl-input" data-key="2026-11-03:firstHalf">'
    )
  );
  assert.ok(initial.includes('data-key="2026-11-10:ending"'));
  assert.ok(initial.includes('data-key="2026-11-13:anyStatus"'));
  assert.ok(initial.includes('<div class="tl-card is-big"'));
  assert.ok(initial.includes('tl-card is-due'));
  assert.ok(initial.includes(t('tlDue')));
  assert.ok(initial.includes(t('tlDaysLeft', { days: '2' }))); // 13 - 11
  assert.ok(initial.includes(t('tlDayPassed'))); // 3 - 11 passed
  assert.ok(!initial.includes('is-active'));

  // day passes -> countdown decreases
  const nextDay = renderNextDaysOffTimeline(timeline, { today: day(2026, 11, 12) });
  assert.ok(nextDay.includes(t('tlDaysLeft', { days: '1' })));

  writeCheckpointState({
    '2026-11-03:firstHalf': true,
    '2026-11-10:ending': true
  });
  const checked = renderNextDaysOffTimeline(timeline, {
    today: testToday,
    activeKey: '2026-11-10:ending'
  });
  assert.ok(
    checked.includes(
      '<input type="checkbox" class="tl-input" data-key="2026-11-03:firstHalf" checked>'
    )
  );
  assert.match(
    checked,
    /<li class="tl-seg is-active" data-key="2026-11-10:ending"/
  );
  assert.ok(checked.includes('tl-card is-done'));
  assert.ok(checked.includes(t('tlChecked')));

  const compact = renderNextDaysOffTimeline(timeline, {
    today: testToday,
    compact: true
  });
  assert.match(compact, /<section class="panel tl-panel is-compact" data-timeline>/);
  assert.ok(!compact.includes('toggle-compact'));
});

test('checkpoint state is persisted in localStorage safely', () => {
  resetBetweenTests();
  assert.deepEqual(plain(readCheckpointState()), {});
  sandbox.localStorage.setItem('vac-planner-checkpoints', '{not json');
  assert.deepEqual(plain(readCheckpointState()), {});
  sandbox.localStorage.setItem('vac-planner-checkpoints', '["not", "an object"]');
  assert.deepEqual(plain(readCheckpointState()), {});

  const state = {
    '2026-11-03:firstHalf': true,
    '2026-11-10:ending': true
  };
  writeCheckpointState(state);
  assert.equal(
    sandbox.localStorage.getItem('vac-planner-checkpoints'),
    JSON.stringify(state)
  );
  assert.deepEqual(plain(readCheckpointState()), state);

  assert.equal(checkpointStatusText(true, true, '3/11'), t('tlChecked'));
  assert.equal(checkpointStatusText(false, true, '3/11'), t('tlDue'));
  assert.equal(
    checkpointStatusText(false, false, '13/11'),
    t('tlOpens', { date: '13/11' })
  );
});

test('compact timeline preference is automatic on phones', () => {
  resetBetweenTests();
  assert.equal(readCompactTimelinePreference(), false);
  setCompact(true);
  assert.equal(renderNextDaysOffTimeline({ nodes: [{ date: day(2026, 11, 3), kind: 'firstHalf' }, { date: day(2026, 11, 17), kind: 'daysOffStart' }] }, { today: day(2026, 11, 11) }).includes('is-compact'), true);
  setCompact(false);
  assert.equal(renderNextDaysOffTimeline({ nodes: [{ date: day(2026, 11, 3), kind: 'firstHalf' }, { date: day(2026, 11, 17), kind: 'daysOffStart' }] }, { today: day(2026, 11, 11) }).includes('is-compact'), false);
});

test('calendar day info and details describe service, days off, countdowns, and notes', () => {
  resetBetweenTests();
  const start = day(2026, 12, 1);
  const ret = day(2026, 12, 31);
  const periods = [
    { start: day(2026, 12, 4), end: day(2026, 12, 6) },
    { start: day(2026, 12, 25), end: day(2026, 12, 31) }
  ];
  const context = {
    isVac: (value) =>
      periods.some((period) => value >= period.start && value <= period.end),
    start,
    ret,
    today: day(2026, 12, 8),
    periods
  };

  const offInfo = plain(getCalendarDayInfo(day(2026, 12, 5), context));
  assert.equal(offInfo.isDaysOff, true);
  assert.equal(offInfo.isOutside, false);
  assert.equal(offInfo.period.start, periods[0].start);
  assert.equal(offInfo.period.end, periods[0].end);
  assert.equal(offInfo.periodDay, 2);
  assert.equal(offInfo.periodTotal, 3);
  assert.equal(offInfo.nextPeriod.start, periods[1].start);
  assert.equal(offInfo.relativeDays, -3);
  assert.equal(offInfo.remainingDays, 27);

  const offHtml = renderCalendarDayDetails(day(2026, 12, 5), context);
  assert.ok(offHtml.includes('class="day-status is-off"'));
  assert.ok(offHtml.includes(t('dayDaysOff')));
  assert.ok(
    offHtml.includes(t('dayOffPosition', { day: '2', total: '3' }))
  );
  assert.ok(offHtml.includes(t('dayAgo', { days: '3' })));
  assert.ok(offHtml.includes(t('dayServiceRemaining', { days: '27' })));
  assert.ok(offHtml.includes('id="dayNote"'));

  const todayHtml = renderCalendarDayDetails(day(2026, 12, 8), context);
  assert.ok(todayHtml.includes('class="day-status is-service"'));
  assert.ok(todayHtml.includes(`<span class="day-badge">${t('today')}</span>`));
  assert.ok(todayHtml.includes(t('dayService')));
  assert.ok(todayHtml.includes(t('dayNextOff', { days: '17' })));
  assert.ok(todayHtml.includes(t('dayServiceRemaining', { days: '24' })));

  const endHtml = renderCalendarDayDetails(ret, context);
  assert.ok(endHtml.includes('class="day-status is-end"'));
  assert.ok(endHtml.includes(t('dayServiceEnd')));
  assert.ok(endHtml.includes(t('serviceEndHere')));

  const beforeHtml = renderCalendarDayDetails(day(2026, 11, 30), context);
  assert.ok(beforeHtml.includes('class="day-status is-outside"'));
  assert.ok(beforeHtml.includes(t('dayBeforeService')));
  assert.ok(!beforeHtml.includes('day-remaining'));

  const afterHtml = renderCalendarDayDetails(day(2027, 1, 1), context);
  assert.ok(afterHtml.includes('class="day-status is-outside"'));
  assert.ok(afterHtml.includes(t('dayAfterService')));

  writeDayNotes({ '2026-12-08': 'Bring <ID> & "papers"' });
  assert.deepEqual(plain(readDayNotes()), { '2026-12-08': 'Bring <ID> & "papers"' });
  const notedHtml = renderCalendarDayDetails(day(2026, 12, 8), context);
  assert.ok(
    notedHtml.includes('Bring &lt;ID&gt; &amp; &quot;papers&quot;')
  );

  sandbox.localStorage.setItem(
    'vac-planner-day-notes',
    JSON.stringify({ '2026-12-08': 'ok', '2026-12-09': 5 })
  );
  assert.deepEqual(plain(readDayNotes()), { '2026-12-08': 'ok' });
  sandbox.localStorage.setItem('vac-planner-day-notes', '{broken');
  assert.deepEqual(plain(readDayNotes()), {});
  assert.equal(
    escapeHtml(`<a href="x">'&'</a>`),
    '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;'
  );
});

test('saved plans validate settings, parse safely, upsert by name, and delete by id', () => {
  resetBetweenTests();
  const settings = {
    name: 'Basic training',
    pat: '14-7',
    daysOffStartTime: '16:00',
    sdate: '2026-12-01',
    adate: '2026-12-15',
    rdate: '2027-06-01'
  };
  const invalidSettings = (patch) => ({ ...settings, ...patch });

  assert.equal(validPlanSettings(settings), true);
  assert.equal(validPlanSettings(null), false);
  assert.equal(validPlanSettings(invalidSettings({ name: 5 })), false);
  assert.equal(validPlanSettings(invalidSettings({ pat: '30-1' })), false);
  assert.equal(validPlanSettings(invalidSettings({ daysOffStartTime: '24:00' })), false);
  assert.equal(validPlanSettings(invalidSettings({ sdate: '2026-02-30' })), false);
  assert.equal(
    validPlanSettings(invalidSettings({ sdate: '2027-06-02', rdate: '2027-06-01' })),
    false
  );
  assert.equal(validPlanSettings(invalidSettings({ adate: '2026-11-30' })), false);
  assert.equal(validPlanSettings(invalidSettings({ adate: '2027-06-02' })), false);

  assert.deepEqual(plain(parseStoredPlans(undefined)), { ok: true, plans: [] });
  assert.deepEqual(plain(parseStoredPlans('')), { ok: true, plans: [] });
  assert.deepEqual(plain(parseStoredPlans('not json')), { ok: false, plans: [] });
  assert.deepEqual(plain(parseStoredPlans(JSON.stringify({ id: 'x' }))), {
    ok: false,
    plans: []
  });

  const plan = { id: 'plan-1', name: 'Basic training', settings };
  const parsed = parseStoredPlans(JSON.stringify([plan]));
  assert.equal(parsed.ok, true);
  assert.deepEqual(plain(parsed.plans), [plan]);
  assert.equal(
    parseStoredPlans(JSON.stringify([{ ...plan, settings: invalidSettings({ pat: 'bad' }) }])).ok,
    false
  );
  assert.equal(
    parseStoredPlans(JSON.stringify([{ ...plan, name: '   ' }])).ok,
    false
  );
  assert.equal(parseStoredPlans(JSON.stringify([null])).ok, false);

  const created = upsertSavedPlan([], 'Basic training', settings, () => 'plan-1');
  assert.equal(created.plan.id, 'plan-1');
  assert.deepEqual(plain(created.plans), [plan]);

  const updatedSettings = invalidSettings({ pat: '21-7' });
  const renamed = upsertSavedPlan(
    created.plans,
    'BASIC TRAINING',
    updatedSettings,
    () => 'should-not-be-used'
  );
  assert.equal(renamed.plans.length, 1);
  assert.equal(renamed.plan.id, 'plan-1');
  assert.equal(renamed.plan.name, 'BASIC TRAINING');
  assert.deepEqual(plain(renamed.plan.settings), updatedSettings);
  assert.equal(renamed.plans[0].settings.pat, '21-7');

  const second = upsertSavedPlan(renamed.plans, 'Leave plan', settings, () => 'plan-2');
  assert.equal(second.plans.length, 2);
  assert.equal(second.plan.id, 'plan-2');

  const remaining = removeSavedPlan(second.plans, 'plan-1');
  assert.deepEqual(plain(remaining), [{ id: 'plan-2', name: 'Leave plan', settings }]);
  assert.equal(second.plans.length, 2);
  assert.equal(removeSavedPlan(second.plans, 'missing').length, 2);
});

test('compact timeline starts automatically on phones', () => {
  const store = new Map();
  const mobileSandbox = {
    localStorage: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => {
        store.set(key, String(value));
      },
      removeItem: (key) => {
        store.delete(key);
      }
    }
  };
  vm.runInNewContext(
    `globalThis.window = globalThis;
window.matchMedia = () => ({ matches: true });
${source}`,
    mobileSandbox
  );
  const mobileTimeline = mobileSandbox.Planner.timeline;
  const testToday = day(2026, 11, 11);
  const timeline = {
    nodes: [
      { date: day(2026, 11, 3), kind: 'firstHalf' },
      { date: day(2026, 11, 17), kind: 'daysOffStart' }
    ]
  };

  assert.equal(mobileTimeline.isPhoneDevice(), true);
  assert.equal(mobileTimeline.readCompactTimelinePreference(), true);
  mobileTimeline.loadCompactPreference();
  const autoCompact = mobileTimeline.renderNextDaysOffTimeline(timeline, {
    today: testToday
  });
  assert.match(autoCompact, /<section class="panel tl-panel is-compact" data-timeline>/);
  assert.ok(!autoCompact.includes('toggle-compact'));
});

test('Arabic timeline labels use the Egyptian wording', () => {
  resetBetweenTests();
  setLanguage('ar');
  assert.equal(t('tlEnding'), 'ايام الدلع');
  assert.equal(t('tlCompact'), 'عرض مختصر');
  assert.equal(t('tlDaysLeft', { days: '3' }), 'فاضل 3 يوم');
  setLanguage('en');
});
