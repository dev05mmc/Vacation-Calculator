(function (root) {
  'use strict';
  const Planner = (root.Planner = root.Planner || {});
  const { t } = Planner.i18n;

  let daysOffScreenBlur;
  let daysOffNotifier;
  let daysOffNotifierLabel;
  let daysOffNotifierCompactHours;
  let daysOffNotifierHours;
  let daysOffNotifierDetails;
  let notifierSide = 'right';
  let notifierPositioned = false;
  let notifierSideAnimation = null;
  let notifierDrag = null;

  function attachDaysOffNotifierToSide(side, top) {
    const rect = daysOffNotifier.getBoundingClientRect();
    const margin = 8;
    const maxTop = Math.max(margin, window.innerHeight - rect.height - margin);
    daysOffNotifier.style.left =
      side === 'left' ? 'max(12px, env(safe-area-inset-left, 0px))' : 'auto';
    daysOffNotifier.style.right =
      side === 'right' ? 'max(12px, env(safe-area-inset-right, 0px))' : 'auto';
    daysOffNotifier.style.top = `${Math.max(margin, Math.min(top, maxTop))}px`;
    daysOffNotifier.style.bottom = 'auto';
    daysOffNotifier.style.transform = 'none';
    notifierSide = side;
    notifierPositioned = true;
  }

  function animateDaysOffNotifierToSide(side, top, finishDrag = false) {
    if (notifierSideAnimation) {
      notifierSideAnimation.cancel();
      notifierSideAnimation = null;
    }
    const sideChanged = side !== notifierSide;
    const wasDragging = daysOffNotifier.classList.contains('is-dragging');
    if (sideChanged && !wasDragging) daysOffNotifier.classList.add('is-dragging');
    const startLeft = daysOffNotifier.getBoundingClientRect().left;
    attachDaysOffNotifierToSide(side, top);
    const distance = startLeft - daysOffNotifier.getBoundingClientRect().left;
    const reduceMotion =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finish = () => {
      notifierSideAnimation = null;
      if (finishDrag || (sideChanged && !wasDragging)) {
        daysOffNotifier.classList.remove('is-dragging');
      }
    };
    if (!distance || reduceMotion || typeof daysOffNotifier.animate !== 'function') {
      finish();
      return;
    }
    notifierSideAnimation = daysOffNotifier.animate(
      [{ transform: `translateX(${distance}px)` }, { transform: 'translateX(0)' }],
      { duration: 360, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
    );
    notifierSideAnimation.onfinish = finish;
    notifierSideAnimation.oncancel = finish;
  }

  function finishNotifierDrag(event) {
    if (!notifierDrag || event.pointerId !== notifierDrag.pointerId) return;
    const changedSide =
      notifierDrag.moved && Math.abs(event.clientX - notifierDrag.startX) > 24;
    const side = changedSide
      ? event.clientX < window.innerWidth / 2
        ? 'left'
        : 'right'
      : notifierDrag.side;
    notifierDrag = null;
    animateDaysOffNotifierToSide(side, daysOffNotifier.getBoundingClientRect().top, true);
  }

  function syncDaysOffScreenBlur() {
    const active =
      !daysOffNotifier.hidden &&
      (daysOffNotifier.matches(':hover') || daysOffNotifier.contains(document.activeElement));
    daysOffScreenBlur.classList.toggle('is-visible', active);
  }

  function init() {
    daysOffScreenBlur = document.createElement('div');
    daysOffScreenBlur.className = 'days-off-screen-blur';
    daysOffScreenBlur.setAttribute('aria-hidden', 'true');
    document.body.appendChild(daysOffScreenBlur);

    daysOffNotifier = document.createElement('aside');
    daysOffNotifier.className = 'days-off-notifier';
    daysOffNotifier.setAttribute('role', 'status');
    daysOffNotifier.setAttribute('aria-live', 'off');
    daysOffNotifier.setAttribute('aria-atomic', 'true');
    daysOffNotifier.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown ArrowLeft ArrowRight');
    daysOffNotifier.tabIndex = 0;
    daysOffNotifier.hidden = true;
    daysOffNotifierLabel = document.createElement('span');
    daysOffNotifierLabel.className = 'days-off-notifier-label';
    daysOffNotifierCompactHours = document.createElement('strong');
    daysOffNotifierCompactHours.className = 'days-off-notifier-compact-hours';
    daysOffNotifierHours = document.createElement('strong');
    daysOffNotifierHours.className = 'days-off-notifier-hours';
    daysOffNotifierDetails = document.createElement('span');
    daysOffNotifierDetails.className = 'days-off-notifier-details';
    daysOffNotifier.append(
      daysOffNotifierLabel,
      daysOffNotifierCompactHours,
      daysOffNotifierHours,
      daysOffNotifierDetails
    );
    document.body.appendChild(daysOffNotifier);

    daysOffNotifier.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      if (notifierSideAnimation) {
        notifierSideAnimation.cancel();
        notifierSideAnimation = null;
      }
      daysOffNotifier.setPointerCapture(event.pointerId);
      daysOffNotifier.classList.add('is-dragging');
      const rect = daysOffNotifier.getBoundingClientRect();
      notifierDrag = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        top: rect.top,
        side: notifierSide,
        moved: false
      };
    });
    daysOffNotifier.addEventListener('pointermove', (event) => {
      if (!notifierDrag || event.pointerId !== notifierDrag.pointerId) return;
      const deltaX = event.clientX - notifierDrag.startX;
      const deltaY = event.clientY - notifierDrag.startY;
      if (!notifierDrag.moved && Math.hypot(deltaX, deltaY) < 3) return;
      notifierDrag.moved = true;
      if (event.cancelable) event.preventDefault();
      attachDaysOffNotifierToSide(notifierDrag.side, notifierDrag.top + deltaY);
    });
    daysOffNotifier.addEventListener('pointerup', finishNotifierDrag);
    daysOffNotifier.addEventListener('pointercancel', finishNotifierDrag);
    daysOffNotifier.addEventListener('keydown', (event) => {
      const offset = event.shiftKey ? 30 : 10;
      if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      const rect = daysOffNotifier.getBoundingClientRect();
      event.preventDefault();
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        animateDaysOffNotifierToSide(event.key === 'ArrowLeft' ? 'left' : 'right', rect.top);
        return;
      }
      attachDaysOffNotifierToSide(
        notifierSide,
        rect.top + (event.key === 'ArrowUp' ? -offset : offset)
      );
    });
    window.addEventListener('resize', () => {
      if (!daysOffNotifier.hidden && notifierPositioned) {
        if (notifierSideAnimation) {
          notifierSideAnimation.cancel();
          notifierSideAnimation = null;
        }
        const rect = daysOffNotifier.getBoundingClientRect();
        attachDaysOffNotifierToSide(notifierSide, rect.top);
      }
    });
    ['pointerenter', 'pointerleave', 'focusin', 'focusout'].forEach((eventName) => {
      daysOffNotifier.addEventListener(eventName, syncDaysOffScreenBlur);
    });
  }

  function applyLanguage() {
    if (!daysOffNotifier) return;
    daysOffNotifier.title = t('moveDaysOffNotifier');
    daysOffNotifier.setAttribute('aria-description', t('moveDaysOffNotifier'));
  }

  function update(ms, isNextDaysOff) {
    const visible = isNextDaysOff && ms > 0 && ms < 40 * 36e5;
    daysOffNotifier.hidden = !visible;
    if (!visible) {
      daysOffScreenBlur.classList.remove('is-visible');
      return;
    }
    syncDaysOffScreenBlur();
    const language = Planner.i18n.getLanguage();
    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor(totalSeconds / 60) % 60;
    const seconds = totalSeconds % 60;
    const number = (value) => value.toLocaleString(Planner.i18n.locale());
    const unit = (value, one, many, arabic) =>
      language === 'ar' ? arabic : value === 1 ? one : many;
    const separator = language === 'ar' ? '، ' : ', ';
    daysOffNotifierLabel.textContent = t('daysOffReminder');
    const hoursText = `${number(hours)} ${unit(hours, 'hour', 'hours', 'ساعة')}`;
    const detailsText = `${number(minutes)} ${unit(minutes, 'minute', 'minutes', 'دقيقة')}${separator}${number(seconds)} ${unit(seconds, 'second', 'seconds', 'ثانية')}`;
    daysOffNotifierCompactHours.textContent =
      language === 'ar' ? `${number(hours)} س` : `${number(hours)}h`;
    daysOffNotifierHours.textContent = hoursText;
    daysOffNotifierDetails.textContent = detailsText;
    daysOffNotifier.setAttribute(
      'aria-label',
      `${daysOffNotifierLabel.textContent} ${hoursText}${separator}${detailsText}`
    );
  }

  Planner.notifier = {
    init,
    update,
    applyLanguage
  };
})(typeof window !== 'undefined' ? window : globalThis);
