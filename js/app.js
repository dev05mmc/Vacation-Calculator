(function (root) {
  'use strict';
  const Planner = (root.Planner = root.Planner || {});
  const {
    D,
    $,
    STORAGE_KEYS,
    DATE_FIELD_IDS,
    PLAN_FIELD_IDS,
    CYCLE_OPTIONS
  } = Planner.config;
  const {
    dateInTimeZone,
    dateAtTimeInTimeZone,
    parse,
    iso,
    getPlanDateError
  } = Planner.dates;
  const { t, locale, fmt } = Planner.i18n;

  let today = dateInTimeZone(new Date());
  let calcTimer, boundaryTimer, midnightTimer;

  function getCurrentSettings() {
    const settings = Object.fromEntries(PLAN_FIELD_IDS.map((id) => [id, $(id).value]));
    settings.daysOffStartTime = settings.daysOffStartTime || '00:00';
    return settings;
  }

  function setDateValidationState(validation) {
    const invalidFields = new Set(validation ? validation.fields : []);
    const hintIds = {
      sdate: 'serviceStartHint',
      adate: 'returnHint',
      rdate: 'serviceEndHint'
    };
    for (const id of DATE_FIELD_IDS) {
      const input = $(id);
      const invalid = invalidFields.has(id);
      input.setAttribute('aria-invalid', String(invalid));
      input.setAttribute(
        'aria-describedby',
        invalid ? `${hintIds[id]} err` : hintIds[id]
      );
    }
  }

  function calc() {
    const current = new Date();
    today = dateInTimeZone(current);
    Planner.calendar.ensureSelection(today);
    const daysOffStartTime = $('daysOffStartTime').value || '00:00';
    clearInterval(window.cdTimer);
    clearInterval(window.serviceEndTimer);
    clearTimeout(boundaryTimer);
    Planner.notifier.update(0, false);
    const err = (m) => {
      $('err').textContent = m;
      if (m) $('out').hidden = true;
    };
    const dateValues = Object.fromEntries(DATE_FIELD_IDS.map((id) => [id, $(id).value]));
    const dateError = getPlanDateError(dateValues, today);
    setDateValidationState(dateError);
    if (dateError) return err(t(dateError.key));
    const [N, V] = $('pat').value.split('-').map(Number),
      anchor = parse($('adate').value),
      ret = parse($('rdate').value);
    const start = parse($('sdate').value);
    err('');
    try {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(getCurrentSettings()));
    } catch (e) {}
    const nm = $('name').value.trim();
    $('title').textContent = nm ? t('namedPlanner', { name: nm }) : t('planner');

    const isVac = Planner.schedule.create(N, V, anchor);
    const { scheduleDay, isOnDaysOff } = Planner.schedule.getState(
      current,
      daysOffStartTime,
      isVac
    );
    const nextTimeline = Planner.schedule.getNextDaysOffTimeline(
      isVac,
      scheduleDay,
      start,
      ret,
      anchor
    );
    const days = Math.round((ret - today) / D) + 1,
      weeks = Math.floor(days / 7),
      rem = days % 7;
    const c = Planner.schedule.count(isVac, ret, today);
    const total = Math.round((ret - start) / D) + 1,
      done = Math.max(0, Math.min(total, Math.round((today - start) / D))),
      left = total - done,
      pct = Math.round((done / total) * 1000) / 10;
    const e1 = new Date(today),
      e2 = new Date(ret + D);
    let mo = (e2.getUTCFullYear() - e1.getUTCFullYear()) * 12 + e2.getUTCMonth() - e1.getUTCMonth();
    if (e2.getUTCDate() < e1.getUTCDate()) mo--;
    const monthDays = new Date(
      Date.UTC(e1.getUTCFullYear(), e1.getUTCMonth() + mo + 1, 0)
    ).getUTCDate();
    const monthBase = Date.UTC(
      e1.getUTCFullYear(),
      e1.getUTCMonth() + mo,
      Math.min(e1.getUTCDate(), monthDays)
    );
    const mday = Math.round((ret + D - monthBase) / D);

    let status = '',
      cdT,
      cdL,
      isNextDaysOff = false,
      nextScheduleBoundary = null;
    if (isOnDaysOff) {
      let e = scheduleDay;
      while (e < ret && isVac(e + D)) e += D;
      if (e < ret) nextScheduleBoundary = e + D;
      status = `<span class="dot"></span><div><b>${t('offNow')}</b></div>`;
    } else {
      let s = scheduleDay;
      while (s <= ret && !isVac(s)) s += D;
      cdT = s > ret ? ret + D : s;
      cdL = s > ret ? t('untilService') : t('daysOffStart');
      if (s > ret) status = `<span class="dot w"></span><div><b>${t('noMoreDaysOff')}</b></div>`;
      else {
        isNextDaysOff = true;
        nextScheduleBoundary = s;
        let e = s;
        while (e < ret && isVac(e + D)) e += D;
        status = `<span class="dot w"></span><div><b>${t('nextDaysOff', { days: Math.round((s - today) / D).toLocaleString(locale()) })}</b><br><span class="tag">${fmt(s)} to ${fmt(e)}</span><br>${(Math.round((e - s) / D) + 1).toLocaleString(locale())} ${t('daysOff')}</div>`;
      }
    }
    if (nextScheduleBoundary !== null) scheduleBoundaryCalc(nextScheduleBoundary);

    const mm = {},
      daysOffPeriods = [];
    let currentDaysOff = null;
    const periodStart = Math.min(start, today);
    for (let x = periodStart; x <= ret; x += D) {
      const d = new Date(x),
        k = d.getUTCFullYear() * 12 + d.getUTCMonth();
      mm[k] = mm[k] || { y: d.getUTCFullYear(), m: d.getUTCMonth() };
      if (x >= start) {
        if (isVac(x)) {
          if (currentDaysOff && currentDaysOff.end === x - D) currentDaysOff.end = x;
          else {
            if (currentDaysOff) daysOffPeriods.push(currentDaysOff);
            currentDaysOff = { start: x, end: x };
          }
        } else if (currentDaysOff) {
          daysOffPeriods.push(currentDaysOff);
          currentDaysOff = null;
        }
      }
    }
    if (currentDaysOff) daysOffPeriods.push(currentDaysOff);
    const keys = Object.keys(mm)
      .map(Number)
      .sort((a, b) => a - b);
    const completedDaysOffPeriods = daysOffPeriods.filter((p) => p.end < today);
    const visibleDaysOffPeriods = [
      ...completedDaysOffPeriods.slice(-1),
      ...daysOffPeriods.filter((p) => p.end >= today)
    ];
    const daysOffRows = visibleDaysOffPeriods
      .map((p) => {
        const finalDaysOff = p.end === ret;
        return `<tr${finalDaysOff ? ' class="final-days-off"' : ''}><td class="${p.start <= today ? 'date-done' : ''}">${fmt(p.start)}</td><td class="${p.end <= today ? 'date-done' : ''}">${fmt(p.end)}${finalDaysOff ? ` <span class="schedule-crown fireworks" title="${t('serviceEndHere')}" aria-hidden="true">👑</span>` : ''}</td><td class="num">${(Math.round((p.end - p.start) / D) + 1).toLocaleString(locale())}</td></tr>`;
      })
      .join('');

    const cmp = CYCLE_OPTIONS.map(([n, v]) => {
      const r = Planner.schedule.count(Planner.schedule.create(n, v, anchor), ret, today);
      return `<tr class="${n === N && v === V ? 'sel' : ''}"><td>${n.toLocaleString(locale())} + ${v.toLocaleString(locale())}</td><td class="num">${r.w.toLocaleString(locale())}</td><td class="num">${r.v.toLocaleString(locale())}</td><td class="num">${Math.round((r.v / (r.w + r.v)) * 100).toLocaleString(locale())}%</td></tr>`;
    }).join('');

    const wd = Planner.translations[Planner.i18n.getLanguage()].dows;
    const serviceEnd = new Date(ret);
    const dayNotes = Planner.calendar.readDayNotes();
    Planner.calendar.setContext({ isVac, start, ret, today, periods: daysOffPeriods });
    const cal = keys
      .map((k) => {
        const m = mm[k];
        const first = Date.UTC(m.y, m.m, 1),
          dim = new Date(Date.UTC(m.y, m.m + 1, 0)).getUTCDate(),
          off = new Date(first).getUTCDay();
        let h = wd.map((x) => `<div class="h">${x}</div>`).join('') + '<div></div>'.repeat(off);
        for (let i = 1; i <= dim; i++) {
          const x = Date.UTC(m.y, m.m, i);
          const dayIso = iso(x);
          const completedDay = x >= start && x < today;
          const selectedDay = Planner.calendar.getSelectedDay();
          let cl = 'd ' + (isVac(x) ? 'v' : 'w');
          if (completedDay) cl += ' complete';
          if (x < start || x < today || x > ret) cl += ' x';
          if (x === today) cl += ' t';
          if (x === ret) cl = 'd r';
          if (x === selectedDay) cl += ' is-selected';
          if (dayNotes[dayIso]) cl += ' has-note';
          const endDay = x === ret;
          const label = endDay
            ? t('serviceEndHere')
            : completedDay
              ? `${i.toLocaleString(locale())} ${t('completedDay')}`
              : fmt(x);
          h += `<div class="${cl}" data-day="${dayIso}" role="button" tabindex="0" aria-pressed="${x === selectedDay}" aria-label="${label}"${endDay ? ` title="${t('serviceEndHere')}"` : ''}>${i.toLocaleString(locale())}${completedDay ? '<span class="completion-mark" aria-hidden="true">&#10003;</span>' : ''}${dayNotes[dayIso] ? '<span class="day-note-dot" aria-hidden="true"></span>' : ''}${endDay ? '<span class="crown fireworks" aria-hidden="true">👑</span>' : ''}</div>`;
        }
        const n = new Date(first).toLocaleDateString(locale(), {
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC'
        });
        const ended = Date.UTC(m.y, m.m + 1, 0) < today;
        const serviceEndMonth =
          m.y === serviceEnd.getUTCFullYear() && m.m === serviceEnd.getUTCMonth();
        return `<div class="month${serviceEndMonth ? ' service-end-month' : ''}"><h3>${n}${ended ? ' <span class="done" aria-label="Month completed">&#10003;</span>' : ''}</h3><div class="grid">${h}</div></div>`;
      })
      .join('');

    $('out').innerHTML = `
  <section class="panel"><h2>${t('serviceProgress')}</h2>
   <div class="pr-top"><span>${fmt(start)}</span><b>${pct.toLocaleString(locale())}% ${t('completed')}</b><span>${fmt(ret)}</span></div>
   <div class="bar"><div class="fill" id="fill" style="width:0"></div></div>
   <div class="pr-bot"><span>${done.toLocaleString(locale())} ${t('daysDone')}</span><span>${left.toLocaleString(locale())} ${t('daysRemaining')}</span></div>
   ${today < start ? `<p class="note">${t('notStarted')}</p>` : ''}</section>
  <section class="panel"><h2>${t('timeUntil', { date: fmt(ret) })}</h2>
   <div class="stats">
    <div class="stat"><b>${days.toLocaleString(locale())}</b><span>${t('daysLeft')}</span></div>
    <div class="stat"><b>${weeks.toLocaleString(locale())}</b><span>${t('weeksLeft')}${rem ? ` (+${rem.toLocaleString(locale())} ${t('days')})` : ''}</span></div>
    <div class="stat"><b>${mo.toLocaleString(locale())}</b><span>${t('monthsLeft')}${mday ? ` (+${mday.toLocaleString(locale())} ${t('days')})` : ''}</span></div>
    <div class="stat w"><b>${c.w.toLocaleString(locale())}</b><span>${t('serviceDaysLeft')}</span></div>
    <div class="stat v"><b>${c.v.toLocaleString(locale())}</b><span>${t('daysOffLeft')}</span></div>
   </div>
   <p class="note">${t('scheduleNote', { today: fmt(today) })}</p>
   <p class="credit">${t('credit')}</p></section>
  <div class="two">
   <section class="panel"><h2>${t('rightNow')}</h2><div class="next">${status}</div>
     ${isOnDaysOff ? '' : '<div class="cd"><b id="cdh"></b><span id="cdl"></span><span id="cdd"></span></div>'}</section>
   <section class="panel"><h2>${t('serviceEndCountdown', { date: fmt(ret) })}</h2>
    <div class="service-details">
     <div class="service-milestones">
      <div><span>${t('serviceBegan')}</span><b>${fmt(start)}</b></div>
      <div><span>${t('totalService')}</span><b>${total.toLocaleString(locale())} ${t('days')}</b></div>
     </div>
     <div class="service-mini-progress" role="progressbar" aria-label="${t('serviceProgress')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div>
     <div class="service-progress-meta"><span>${done.toLocaleString(locale())} ${t('daysDone')}</span><b>${pct.toLocaleString(locale())}% ${t('completed')}</b></div>
    </div>
    <div class="cd"><b id="endh"></b><span id="endl"></span><span id="endd"></span></div></section>
  </div>
  ${Planner.timeline.renderNextDaysOffTimeline(nextTimeline, { today })}
  <section class="panel"><h2>${t('cycleComparison')}</h2><div class="scroll" tabindex="0" role="region" aria-label="${t('cycleComparison')}"><table>
    <tr><th scope="col">${t('cycleName')}</th><th scope="col" class="num">${t('serviceDays')}</th><th scope="col" class="num">${t('daysOff')}</th><th scope="col" class="num">${t('off')}</th></tr>${cmp}</table></div></section>
  <section class="panel"><h2>${t('daysOffSchedule')}</h2><div class="scroll" tabindex="0" role="region" aria-label="${t('daysOffSchedule')}"><table class="days-off-table">
   <tr><th scope="col">${t('starts')}</th><th scope="col">${t('ends')}</th><th scope="col" class="num">${t('daysOff')}</th></tr>${daysOffRows || `<tr><td colspan="3">${t('noDaysOff')}</td></tr>`}</table></div></section>
  <section class="panel"><h2>${t('calendar')}</h2>
   <div class="legend"><span><i style="background:var(--workbg)"></i>${t('service')}</span><span><i style="background:var(--vacbg)"></i>${t('daysOff')}</span><span><i style="background:var(--ret)"></i>${t('serviceEndLegend')}</span><span><i style="outline:2px solid var(--today-outline);outline-offset:-2px"></i>${t('today')}</span></div>
   <div class="months">${cal}</div>
   <p class="day-select-hint">${t('daySelectHint')}</p>
   <div id="dayDetails" class="day-details" aria-live="polite">${Planner.calendar.renderDetails()}</div></section>`;
    $('out').hidden = false;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        $('fill').style.width = pct + '%';
      })
    );
    const updateCountdown = (target, hoursId, labelId, detailsId, label, onTick) => {
      const tick = () => {
        const current = new Date(),
          ms = Math.max(0, target - current),
          h = Math.floor(ms / 36e5),
          dd = Math.floor(h / 24),
          mi = Math.floor(ms / 6e4) % 60,
          se = Math.floor(ms / 1e3) % 60;
        $(hoursId).textContent = h.toLocaleString(locale()) + ' ' + t('hours');
        $(labelId).textContent = label;
        $(detailsId).textContent =
          Planner.i18n.getLanguage() === 'ar'
            ? `${dd.toLocaleString(locale())} يوم، ${(h % 24).toLocaleString(locale())} ساعة، ${mi.toLocaleString(locale())} دقيقة، ${se.toLocaleString(locale())} ثانية`
            : `${dd} days, ${h % 24} hours, ${mi} minutes, ${se} seconds`;
        if (onTick) onTick(ms);
      };
      tick();
      return setInterval(tick, 1000);
    };
    if (!isOnDaysOff) {
      const tg = dateAtTimeInTimeZone(
        cdT,
        isNextDaysOff ? daysOffStartTime : '00:00'
      );
      window.cdTimer = updateCountdown(
        tg,
        'cdh',
        'cdl',
        'cdd',
        cdL,
        isNextDaysOff ? (ms) => Planner.notifier.update(ms, true) : null
      );
    }
    const serviceEndTarget = dateAtTimeInTimeZone(ret + D, '00:00');
    window.serviceEndTimer = updateCountdown(
      serviceEndTarget,
      'endh',
      'endl',
      'endd',
      t('untilService')
    );
  }

  const scheduleCalc = () => {
    clearTimeout(calcTimer);
    calcTimer = setTimeout(calc, 150);
  };

  function scheduleBoundaryCalc(date) {
    const startTime = $('daysOffStartTime').value || '00:00';
    if (startTime === '00:00') return;
    const delay = dateAtTimeInTimeZone(date, startTime) - new Date();
    if (delay > 0) boundaryTimer = setTimeout(calc, delay + 25);
  }

  const scheduleMidnightCalc = () => {
    clearTimeout(midnightTimer);
    const current = new Date();
    const nextMidnight = dateAtTimeInTimeZone(
      dateInTimeZone(current) + D,
      '00:00'
    );
    midnightTimer = setTimeout(
      () => {
        calc();
        scheduleMidnightCalc();
      },
      nextMidnight - current + 25
    );
  };

  function bindOutEvents() {
    const out = $('out');
    out.addEventListener('change', (event) => {
      const input = event.target;
      if (!input.classList || !input.classList.contains('tl-input')) return;
      Planner.timeline.saveCheckpointInput(input);
    });
    out.addEventListener('click', (event) => {
      const target = event.target;
      if (!target || typeof target.closest !== 'function') return;
      const compactButton = target.closest('[data-action="toggle-compact"]');
      if (compactButton) {
        Planner.timeline.toggleCompact(compactButton.closest('.tl-panel'), compactButton);
        return;
      }
      const card = target.closest('.tl-card');
      if (card) {
        Planner.timeline.selectSegment(card.closest('.tl-seg'));
        return;
      }
      const dayCell = target.closest('.d[data-day]');
      if (dayCell) Planner.calendar.selectDay(parse(dayCell.dataset.day));
    });
    out.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const target = event.target;
      const dayCell =
        target && typeof target.closest === 'function' && target.closest('.d[data-day]');
      if (dayCell && target === dayCell) {
        event.preventDefault();
        Planner.calendar.selectDay(parse(dayCell.dataset.day));
      }
    });
    out.addEventListener('input', (event) => {
      const target = event.target;
      if (!target || target.id !== 'dayNote') return;
      Planner.calendar.saveNote(target.value);
    });
  }

  function init() {
    // Restore the last form values before filling any defaults.
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.settings) || 'null');
      if (stored) {
        for (const key in stored) {
          if ($(key) && stored[key]) $(key).value = stored[key];
        }
      }
    } catch (e) {}

    today = dateInTimeZone(new Date());
    Planner.timeline.loadCompactPreference();
    if (!$('adate').value) $('adate').value = iso(today);
    if (!$('pat').value) $('pat').selectedIndex = 0;

    Planner.encouragement.init();
    Planner.notifier.init();
    Planner.controls.init({ calc });
    Planner.savedPlans.initUI({
      getCurrentSettings,
      setDateValidationState,
      calc,
      scheduleMidnightCalc
    });

    bindOutEvents();
    PLAN_FIELD_IDS.forEach((id) => {
      $(id).addEventListener('input', scheduleCalc);
      $(id).addEventListener('change', scheduleCalc);
    });

    Planner.controls.applyLanguage();
    calc();
    scheduleMidnightCalc();
    setInterval(() => Planner.encouragement.showRandom(), 60000);
  }

  init();
})(typeof window !== 'undefined' ? window : globalThis);
