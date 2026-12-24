(function (root) {
  'use strict';
  const Planner = (root.Planner = root.Planner || {});
  const { D, $ } = Planner.config;
  const { dateInTimeZone, parse } = Planner.dates;
  const { t } = Planner.i18n;

  const ENCOURAGEMENTS = [
    { ar: 'كله هيعدي إن شاء الله.', en: 'Everything will pass, God willing.' },
    {
      ar: (days) => `هانت، باقي ${days.ar} يوم وتخلص.`,
      en: (days) =>
        `Almost there—${days.en} ${days.count === 1 ? 'day' : 'days'} left, then you're done.`
    },
    {
      ar: 'غيرك جيشه أوحش ولسه فاضله كتير.',
      en: 'Others have it tougher in the army and still have a lot of time left.'
    },
    {
      ar: 'فترة وهتعدي وتبدأ تشوف حياتك.',
      en: 'This is a phase; it will pass, and you’ll start living your life.'
    },
    {
      ar: 'خدها درس عشان تقدّر أبسط النعم اللي مكنتش واخد بالك منها في حياتك.',
      en: 'Take this as a lesson in appreciating the simplest blessings in life that you hadn’t noticed before.'
    },
    { ar: 'هانت يا دفعة.', en: 'Almost there, batchmate!' }
  ];

  let encouragementToast = null;
  let encouragementDismiss = null;
  let encouragementArabic = null;
  let encouragementEnglish = null;
  let encouragementDismissTimer = null;
  let encouragementHideTimer = null;
  let previousEncouragement = null;

  function init() {
    if (encouragementToast) return;
    encouragementToast = document.createElement('aside');
    encouragementToast.className = 'encouragement-toast';
    encouragementToast.setAttribute('role', 'status');
    encouragementToast.setAttribute('aria-live', 'polite');
    encouragementToast.setAttribute('aria-atomic', 'true');
    encouragementToast.hidden = true;

    encouragementDismiss = document.createElement('button');
    encouragementDismiss.type = 'button';
    encouragementDismiss.className = 'encouragement-dismiss';
    encouragementDismiss.textContent = '×';

    encouragementArabic = document.createElement('p');
    encouragementArabic.className = 'encouragement-arabic';
    encouragementArabic.lang = 'ar';
    encouragementArabic.dir = 'rtl';

    encouragementEnglish = document.createElement('p');
    encouragementEnglish.className = 'encouragement-english';
    encouragementEnglish.lang = 'en';
    encouragementEnglish.dir = 'ltr';

    encouragementToast.append(
      encouragementDismiss,
      encouragementArabic,
      encouragementEnglish
    );

    encouragementToast.addEventListener('pointerenter', () =>
      clearTimeout(encouragementDismissTimer)
    );
    encouragementToast.addEventListener('pointerleave', scheduleEncouragementDismiss);
    encouragementToast.addEventListener('focusin', () =>
      clearTimeout(encouragementDismissTimer)
    );
    encouragementToast.addEventListener('focusout', scheduleEncouragementDismiss);
    encouragementDismiss.addEventListener('click', hide);

    document.body.appendChild(encouragementToast);
  }

  function hide() {
    if (!encouragementToast) return;
    clearTimeout(encouragementDismissTimer);
    encouragementToast.classList.remove('is-visible');
    clearTimeout(encouragementHideTimer);
    encouragementHideTimer = setTimeout(() => {
      if (
        encouragementToast &&
        !encouragementToast.classList.contains('is-visible')
      ) {
        encouragementToast.hidden = true;
      }
    }, 1250);
  }

  function scheduleEncouragementDismiss() {
    if (!encouragementToast) return;
    clearTimeout(encouragementDismissTimer);
    if (
      !encouragementToast.classList.contains('is-visible') ||
      encouragementToast.matches(':hover') ||
      encouragementToast.contains(document.activeElement)
    )
      return;
    encouragementDismissTimer = setTimeout(hide, 8000);
  }

  function showRandom() {
    if (!encouragementToast) return;
    let remaining = null;
    const endValue = $('rdate').value;
    if (endValue) {
      const current = new Date(),
        currentDay = dateInTimeZone(current),
        end = parse(endValue);
      if (end < currentDay) return;
      const days = Math.max(0, Math.floor((end - currentDay) / D) + 1);
      remaining = {
        count: days,
        ar: days.toLocaleString('ar-u-ca-gregory'),
        en: days.toLocaleString('en-GB')
      };
    }
    const choices = ENCOURAGEMENTS.filter(
      (item) =>
        (remaining !== null || typeof item.ar !== 'function') &&
        item !== previousEncouragement
    );
    if (!choices.length) return;
    const message = choices[Math.floor(Math.random() * choices.length)];
    previousEncouragement = message;
    encouragementArabic.textContent =
      typeof message.ar === 'function' ? message.ar(remaining) : message.ar;
    encouragementEnglish.textContent =
      typeof message.en === 'function' ? message.en(remaining) : message.en;
    clearTimeout(encouragementDismissTimer);
    clearTimeout(encouragementHideTimer);
    encouragementToast.hidden = false;
    requestAnimationFrame(() => {
      if (!encouragementToast) return;
      encouragementToast.classList.add('is-visible');
      scheduleEncouragementDismiss();
    });
  }

  function applyLanguage() {
    if (!encouragementToast) return;
    const language = Planner.i18n.getLanguage();
    encouragementArabic.hidden = language === 'en';
    encouragementEnglish.hidden = language === 'ar';
    encouragementDismiss.setAttribute('aria-label', t('dismissNotification'));
  }

  Planner.encouragement = {
    init,
    showRandom,
    hide,
    applyLanguage
  };
})(typeof window !== 'undefined' ? window : globalThis);
