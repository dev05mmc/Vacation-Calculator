(function (root) {
  'use strict';
  const Planner = (root.Planner = root.Planner || {});
  const { D, STORAGE_KEYS, $ } = Planner.config;
  const { iso } = Planner.dates;
  const { t, locale, fmt } = Planner.i18n;

  let selectedCalendarDay = null;
  let lastCalendarContext = null;

  function escapeHtml(value) {
    return String(value).replace(
      /[&<>"']/g,
      (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]
    );
  }

  function readDayNotes() {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.dayNotes) || '{}');
      if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
      return Object.fromEntries(
        Object.entries(stored).filter(([, value]) => typeof value === 'string')
      );
    } catch (e) {
      return {};
    }
  }

  function writeDayNotes(notes) {
    try {
      localStorage.setItem(STORAGE_KEYS.dayNotes, JSON.stringify(notes));
    } catch (e) {}
  }

  function getCalendarDayInfo(day, context) {
    const periods = context.periods || [];
    const period = periods.find((item) => day >= item.start && day <= item.end) || null;
    const isOutside = day < context.start || day > context.ret;
    return {
      day,
      isOutside,
      isBefore: day < context.start,
      isAfter: day > context.ret,
      isEnd: day === context.ret,
      isDaysOff: !isOutside && context.isVac(day),
      isStart: day === context.start,
      isToday: day === context.today,
      relativeDays: Math.round((day - context.today) / D),
      remainingDays: day <= context.ret ? Math.max(0, Math.round((context.ret - day) / D) + 1) : 0,
      period,
      periodDay: period ? Math.round((day - period.start) / D) + 1 : 0,
      periodTotal: period ? Math.round((period.end - period.start) / D) + 1 : 0,
      nextPeriod: periods.find((item) => item.start > day) || null
    };
  }

  function renderCalendarDayDetails(day, context) {
    const info = getCalendarDayInfo(day, context);
    const statusKey = info.isOutside
      ? 'outside'
      : info.isEnd
        ? 'end'
        : info.isDaysOff
          ? 'off'
          : 'service';
    const status = info.isOutside
      ? info.isBefore
        ? t('dayBeforeService')
        : t('dayAfterService')
      : info.isEnd
        ? t('dayServiceEnd')
        : info.isDaysOff
          ? t('dayDaysOff')
          : t('dayService');
    const relative = info.isToday
      ? t('today')
      : info.relativeDays > 0
        ? t('dayInDays', { days: info.relativeDays.toLocaleString(locale()) })
        : t('dayAgo', { days: Math.abs(info.relativeDays).toLocaleString(locale()) });
    let contextNote = '';
    if (!info.isOutside) {
      if (info.isEnd) contextNote = t('serviceEndHere');
      else if (info.isDaysOff && info.period)
        contextNote = t('dayOffPosition', {
          day: info.periodDay.toLocaleString(locale()),
          total: info.periodTotal.toLocaleString(locale())
        });
      else if (info.isStart) contextNote = t('dayServiceStarted');
      else if (info.nextPeriod)
        contextNote = t('dayNextOff', {
          days: Math.round((info.nextPeriod.start - day) / D).toLocaleString(locale())
        });
      else contextNote = t('dayNoMoreOff');
    }
    const remaining =
      !info.isOutside && info.remainingDays > 0
        ? t('dayServiceRemaining', { days: info.remainingDays.toLocaleString(locale()) })
        : '';
    const note = readDayNotes()[iso(day)] || '';
    return `<div class="day-detail-head"><span class="day-detail-title">${t('dayDetails')}</span><b>${fmt(day)}</b>${info.isToday ? `<span class="day-badge">${t('today')}</span>` : ''}</div><div class="day-detail-meta"><span class="day-status is-${statusKey}">${status}</span><span class="day-relative">${relative}</span></div>${remaining ? `<p class="day-remaining">${remaining}</p>` : ''}${contextNote ? `<p class="day-context">${contextNote}</p>` : ''}<label class="day-note-label" for="dayNote">${t('dayNoteLabel')}</label><textarea id="dayNote" class="day-note" rows="2" maxlength="280" placeholder="${t('dayNotePlaceholder')}">${escapeHtml(note)}</textarea>`;
  }

  function ensureSelection(today) {
    if (selectedCalendarDay === null) selectedCalendarDay = today;
    return selectedCalendarDay;
  }

  function getSelectedDay() {
    return selectedCalendarDay;
  }

  function setContext(context) {
    lastCalendarContext = context;
  }

  function renderDetails() {
    return lastCalendarContext
      ? renderCalendarDayDetails(selectedCalendarDay, lastCalendarContext)
      : '';
  }

  function selectDay(day) {
    selectedCalendarDay = day;
    const out = $('out');
    const selectedIso = iso(day);
    out.querySelectorAll('.d[data-day]').forEach((cell) => {
      const selected = cell.dataset.day === selectedIso;
      cell.classList.toggle('is-selected', selected);
      cell.setAttribute('aria-pressed', String(selected));
    });
    const details = $('dayDetails');
    if (details && lastCalendarContext) {
      details.innerHTML = renderCalendarDayDetails(day, lastCalendarContext);
    }
  }

  function saveNote(rawValue) {
    if (selectedCalendarDay === null) return;
    const dayIso = iso(selectedCalendarDay);
    const notes = readDayNotes();
    const value = rawValue.slice(0, 280);
    if (value.trim()) notes[dayIso] = value;
    else delete notes[dayIso];
    writeDayNotes(notes);
    const cell = $('out').querySelector(`.d[data-day="${dayIso}"]`);
    if (!cell) return;
    const hasNote = Boolean(value.trim());
    cell.classList.toggle('has-note', hasNote);
    const dot = cell.querySelector('.day-note-dot');
    if (hasNote && !dot) {
      const span = document.createElement('span');
      span.className = 'day-note-dot';
      span.setAttribute('aria-hidden', 'true');
      cell.appendChild(span);
    } else if (!hasNote && dot) {
      dot.remove();
    }
  }

  Planner.calendar = {
    escapeHtml,
    readDayNotes,
    writeDayNotes,
    getCalendarDayInfo,
    renderCalendarDayDetails,
    ensureSelection,
    getSelectedDay,
    setContext,
    renderDetails,
    selectDay,
    saveNote
  };
})(typeof window !== 'undefined' ? window : globalThis);
