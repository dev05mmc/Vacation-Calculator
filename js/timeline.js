(function (root) {
  'use strict';
  const Planner = (root.Planner = root.Planner || {});
  const { D, STORAGE_KEYS } = Planner.config;
  const { iso, dateInTimeZone } = Planner.dates;
  const { t, locale } = Planner.i18n;

  let compactTimeline = false;
  let activeCheckpointKey = null;

  function isPhoneDevice() {
    try {
      if (
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(max-width: 600px)').matches
      ) {
        return true;
      }
      if (typeof navigator !== 'undefined') {
        if (navigator.userAgentData && navigator.userAgentData.mobile) return true;
        if (/Android|iPhone|iPod|iPad|Windows Phone|Mobile/i.test(navigator.userAgent || '')) {
          return true;
        }
      }
    } catch (e) {}
    return false;
  }

  function readCompactTimelinePreference() {
    // Compact view is automatic on phones (no toggle button).
    return isPhoneDevice();
  }

  function writeCompactTimelinePreference(value) {
    try {
      localStorage.setItem(STORAGE_KEYS.compact, value ? 'true' : 'false');
    } catch (e) {}
  }

  function loadCompactPreference() {
    compactTimeline = readCompactTimelinePreference();
  }

  function setCompact(value) {
    compactTimeline = Boolean(value);
  }

  function readCheckpointState() {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.checkpoints) || '{}');
      return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
    } catch (e) {
      return {};
    }
  }

  function writeCheckpointState(state) {
    try {
      localStorage.setItem(STORAGE_KEYS.checkpoints, JSON.stringify(state));
    } catch (e) {}
  }

  function checkpointStatusText(checked, due, date) {
    return checked ? t('tlChecked') : due ? t('tlDue') : t('tlOpens', { date });
  }

  function daysLeftText(targetDate, today) {
    const diff = Math.round((targetDate - today) / D);
    if (diff > 0) return t('tlDaysLeft', { days: diff.toLocaleString(locale()) });
    if (diff === 0) return t('tlDayToday');
    return t('tlDayPassed');
  }

  function renderNextDaysOffTimeline(timeline, options = {}) {
    if (!timeline) return '';
    const { nodes } = timeline;
    const state = readCheckpointState();
    const today = options.today ?? dateInTimeZone(new Date());
    const compact = options.compact ?? compactTimeline;
    const activeKey = options.activeKey ?? activeCheckpointKey;
    const shortDate = (x) =>
      new Date(x).toLocaleDateString(locale(), { day: 'numeric', month: 'numeric', timeZone: 'UTC' });
    const weekday = (x) =>
      new Date(x).toLocaleDateString(locale(), { weekday: 'short', timeZone: 'UTC' });
    const labelKey = {
      firstHalf: 'tlFirstHalf',
      ending: 'tlEnding',
      anyStatus: 'tlAnyStatus'
    };
    const nodeHtml = (node, isEnd) =>
      `<div class="tl-node tl-k-${node.kind}${node.date === today ? ' is-today' : ''}"${isEnd ? ` title="${t('tlDaysOffBegin')}"` : ''}><i class="tl-dot"></i><span class="tl-when"><span class="tl-dow">${weekday(node.date)}</span><span class="tl-date">${shortDate(node.date)}</span></span></div>`;
    const segments = nodes
      .slice(0, -1)
      .map((node, i) => {
        const to = nodes[i + 1].date;
        const span = Math.round((to - node.date) / D);
        const key = `${iso(node.date)}:${node.kind}`;
        const checked = state[key] === true;
        const due = today >= node.date;
        const above = i % 2 === 1;
        const card = `<div class="tl-card${node.kind === 'anyStatus' || node.kind === 'lightDays' ? ' is-big' : ''}${checked ? ' is-done' : due ? ' is-due' : ''}" data-due="${due}" data-date="${shortDate(node.date)}"><label class="tl-check"><input type="checkbox" class="tl-input" data-key="${key}"${checked ? ' checked' : ''}><span class="tl-box" aria-hidden="true"></span><span class="tl-card-text"><b>${t(labelKey[node.kind] || node.kind)}</b><small class="tl-remaining">${daysLeftText(node.date, today)}</small><small class="tl-status">${checkpointStatusText(checked, due, shortDate(node.date))}</small></span></label></div>`;
        const bracket = `<div class="tl-bracket tl-on"></div>`;
        const isLast = i === nodes.length - 2;
        const marker =
          today >= node.date && (today < to || (isLast && today === to))
            ? `<span class="tl-today" style="--f:${Math.min(1, (today - node.date + D / 2) / (to - node.date)).toFixed(4)}"><span class="tl-smoke" aria-hidden="true"><i></i><i></i><i></i><i></i></span><img src="abrams-cutout.png" alt="${t('today')}" title="${t('today')}" draggable="false"></span>`
            : '';
        return `<li class="tl-seg${activeKey === key ? ' is-active' : ''}" data-key="${key}" style="--days:${span}">${nodeHtml(node, false)}<div class="tl-zone tl-above">${above ? card + bracket : ''}</div><div class="tl-zone tl-below">${above ? '' : bracket + card}</div>${marker}</li>`;
      })
      .join('');
    return `<section class="panel tl-panel${compact ? ' is-compact' : ''}" data-timeline><div class="tl-head"><h2>${t('tlTitle')}</h2></div><div class="tl-scroll"><div class="tl-track"><ol class="tl-rail">${segments}<li class="tl-end">${nodeHtml(nodes[nodes.length - 1], true)}</li></ol></div></div></section>`;
  }

  function syncCheckpointCard(card, checked) {
    const due = card.dataset.due === 'true';
    card.classList.toggle('is-done', checked);
    card.classList.toggle('is-due', !checked && due);
    card.querySelector('.tl-status').textContent = checkpointStatusText(
      checked,
      due,
      card.dataset.date
    );
  }

  function saveCheckpointInput(input) {
    const state = readCheckpointState();
    if (input.checked) state[input.dataset.key] = true;
    else delete state[input.dataset.key];
    writeCheckpointState(state);
    syncCheckpointCard(input.closest('.tl-card'), input.checked);
  }

  function selectSegment(seg) {
    if (!seg) return;
    const panel = seg.closest('.tl-panel');
    if (!panel) return;
    panel.querySelectorAll('.tl-seg.is-active').forEach((item) => item.classList.remove('is-active'));
    seg.classList.add('is-active');
    activeCheckpointKey = seg.dataset.key || null;
    if (typeof seg.scrollIntoView === 'function') {
      const reduceMotion =
        window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      seg.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'nearest',
        inline: 'center'
      });
    }
  }

  function toggleCompact(panel, button) {
    compactTimeline = !compactTimeline;
    writeCompactTimelinePreference(compactTimeline);
    if (panel) panel.classList.toggle('is-compact', compactTimeline);
    if (button) {
      button.classList.toggle('is-active', compactTimeline);
      button.setAttribute('aria-pressed', String(compactTimeline));
    }
  }

  Planner.timeline = {
    isPhoneDevice,
    readCompactTimelinePreference,
    writeCompactTimelinePreference,
    loadCompactPreference,
    setCompact,
    readCheckpointState,
    writeCheckpointState,
    checkpointStatusText,
    renderNextDaysOffTimeline,
    syncCheckpointCard,
    saveCheckpointInput,
    selectSegment,
    toggleCompact
  };
})(typeof window !== 'undefined' ? window : globalThis);
