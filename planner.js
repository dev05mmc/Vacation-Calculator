 const D = 864e5,
  $ = (id) => document.getElementById(id);
const SCHEDULE_TIME_ZONE = 'Africa/Cairo';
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
const FEB_START = Date.UTC(2027, 1, 1),
  FEB_END = Date.UTC(2027, 2, 1);
const mk = (N, V, anchor) => {
  const P = N + V,
    v0 = anchor + N * D,
    vs = v0 + ((2 - new Date(v0).getUTCDay() + 7) % 7) * D;
  return (t) => ((Math.round((t - vs) / D) % P) + P) % P < V;
};
const schedule = (N, V, anchor) => {
  const normal = mk(N, V, anchor);
  return (t) =>
    t >= FEB_START && t < FEB_END ? Math.floor((t - FEB_START) / D) % 14 >= 7 : normal(t);
};
function getScheduleState(instant, daysOffStartTime, isVacation) {
  const today = dateInTimeZone(instant);
  const scheduleDay =
    instant < dateAtTimeInTimeZone(today, daysOffStartTime) ? today - D : today;
  return { today, scheduleDay, isOnDaysOff: isVacation(scheduleDay) };
}
const parse = (s) => {
  const [a, b, c] = s.split('-').map(Number);
  return Date.UTC(a, b - 1, c);
};
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const DATE_FIELD_IDS = ['sdate', 'adate', 'rdate'];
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
let today = dateInTimeZone(new Date());
let language = 'en';
const locale = () => (language === 'ar' ? 'ar-u-ca-gregory' : 'en-GB');
const fmt = (t) =>
  new Date(t).toLocaleDateString(locale(), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC'
  });
const KEY = 'vac-planner-v2';
const THEME_KEY = 'vac-planner-theme';
const LANG_KEY = 'vac-planner-language';
const PLANS_KEY = 'vac-planner-saved-plans';
const TEXT = {
  en: {
    pageTitle: 'Military Service and Days Off Planner',
    intro: 'Update your details to see your schedule recalculate automatically.',
    name: 'Your name',
    optional: 'Optional',
    cycle: 'Service and days off cycle',
    cycle217: '21 days service + 7 days off',
    cycle147: '14 days service + 7 days off',
    cycle77: '7 days service + 7 days off',
    cycle138: '13 days service + 8 days off',
    planName: 'Plan name',
    savedPlans: 'Saved plans',
    selectPlan: 'Select a saved plan',
    savePlan: 'Save plan',
    deletePlan: 'Delete selected',
    planNameRequired: 'Enter a name for this plan.',
    planSaved: 'Saved "{name}".',
    planLoaded: 'Loaded "{name}".',
    planDeleted: 'Deleted "{name}".',
    confirmDeletePlan: 'Delete saved plan "{name}"?',
    plansStorageError: 'Could not access saved plans in this browser.',
    invalidSavedPlans: 'Saved plans data is invalid. The existing data was not changed.',
    invalidPlanSettings: 'Check the plan dates, cycle, and days-off start time before saving.',
    daysOffStartTime: 'Days-off start time',
    daysOffStartTimeHint: 'Choose the time your days off begin in Egypt.',
    serviceStart: 'Military service start date',
    serviceStartHint: 'The first day of your military service.',
    serviceEnd: 'Military service end date',
    serviceEndHint: 'Counted as your last day of service.',
    returnDate: 'First service day after your most recent days off',
    returnHint: 'Enter the first day you returned to service.',
    themeLight: 'Light theme',
    themeDark: 'Dark theme',
    switchLight: 'Switch to light theme',
    switchDark: 'Switch to dark theme',
    language: 'Language',
    planner: 'Military service & days off planner',
    namedPlanner: "{name}'s service & days off planner",
    allDates: 'Please fill in all the dates.',
    invalidDate: 'Enter valid calendar dates for all three date fields.',
    startBeforeEnd: 'Your service start date must be before your service end date.',
    endInPast: 'Your service end date is in the past. Choose a future date.',
    anchorOutOfRange:
      'Your return-to-service date must be on or after service starts and on or before it ends.',
    serviceProgress: 'Military service progress',
    completed: 'completed',
    daysDone: 'days completed',
    daysRemaining: 'service days remaining',
    notStarted: 'Your military service has not started yet.',
    timeUntil: 'Time until military service ends {date}',
    daysLeft: 'days left',
    weeksLeft: 'weeks left',
    monthsLeft: 'months left',
    serviceDaysLeft: 'service days left',
    daysOffLeft: 'days off remaining',
    scheduleNote:
      'Counted from today ({today}) to your service end date, both included. Outside February 2027, days off begin on Tuesdays. In February 2027, the cycle is 7 service days followed by 7 days off, starting February 1.',
    credit: 'Powered by Deiaa Mohamed',
    offNow: 'You are currently on your days off',
    untilService: 'until your military service ends',
    nextDaysOff: 'On military service now. Your next days off start in {days} days',
    noMoreDaysOff: 'No more days off before your service ends',
    daysOffStart: 'until your days off begin',
    daysOff: 'days off',
    daysOffReminder: 'Days off start in',
    moveDaysOffNotifier:
      'Drag to either screen edge and up or down. Use left/right arrows to choose a side and up/down arrows to move vertically.',
    rightNow: 'Right now',
    serviceEndCountdown: 'Countdown to {date}',
    serviceBegan: 'Service began',
    totalService: 'Total service',
    cycleComparison: 'Cycle comparison',
    cycleName: 'Cycle',
    service: 'Service',
    serviceDays: 'Service days',
    off: 'Days off share',
    highlighted: 'Your cycle is highlighted.',
    daysOffSchedule: 'Days-off schedule',
    starts: 'Starts',
    ends: 'Ends',
    noDaysOff: 'No upcoming days off before service ends',
    calendar: 'Calendar',
    today: 'Today',
    serviceEndLegend: 'Service end',
    serviceEndHere: 'Military service ends here',
    completedDay: 'Completed day',
    none: 'None',
    hours: 'hours',
    untilLabel: 'until {event}',
    days: 'days',
    minutes: 'minutes',
    dismissNotification: 'Dismiss encouragement message',
    tlTitle: 'Path to your next days off',
    tlHint: 'A checkpoint starts glowing when its date arrives and stays lit until you tick it.',
    tlFirstHalf: 'First half',
    tlEnding: 'Ending',
    tlAnyStatus: 'علي اي وضع',
    tlChecked: 'Checked',
    tlDue: 'Due now',
    tlOpens: 'Opens {date}',
    tlDaysOffBegin: 'Your next days off begin',
    dows: ['S', 'M', 'T', 'W', 'T', 'F', 'S']
  },
  ar: {
    pageTitle: 'مخطط الخدمة العسكرية وأيام الراحة',
    intro: 'حدّث بياناتك لعرض جدولك المحدّث تلقائيًا.',
    name: 'اسمك',
    optional: 'اختياري',
    cycle: 'نظام الخدمة وأيام الراحة',
    cycle217: '٢١ يوم خدمة + ٧ أيام راحة',
    cycle147: '١٤ يوم خدمة + ٧ أيام راحة',
    cycle77: '٧ أيام خدمة + ٧ أيام راحة',
    cycle138: '١٣ يوم خدمة + ٨ أيام راحة',
    planName: 'اسم الخطة',
    savedPlans: 'الخطط المحفوظة',
    selectPlan: 'اختر خطة محفوظة',
    savePlan: 'حفظ الخطة',
    deletePlan: 'حذف المحددة',
    planNameRequired: 'أدخل اسمًا لهذه الخطة.',
    planSaved: 'تم حفظ "{name}".',
    planLoaded: 'تم تحميل "{name}".',
    planDeleted: 'تم حذف "{name}".',
    confirmDeletePlan: 'هل تريد حذف الخطة المحفوظة "{name}"؟',
    plansStorageError: 'تعذر الوصول إلى الخطط المحفوظة في هذا المتصفح.',
    invalidSavedPlans: 'بيانات الخطط المحفوظة غير صالحة. لم يتم تغيير البيانات الحالية.',
    invalidPlanSettings: 'تحقق من تواريخ الخطة ونظامها ووقت بدء أيام الراحة قبل الحفظ.',
    daysOffStartTime: 'وقت بدء أيام الراحة',
    daysOffStartTimeHint: 'اختر وقت بدء أيام الراحة وفق توقيت مصر.',
    serviceStart: 'تاريخ بدء الخدمة العسكرية',
    serviceStartHint: 'أول يوم في خدمتك العسكرية.',
    serviceEnd: 'تاريخ انتهاء الخدمة العسكرية',
    serviceEndHint: 'يُحتسب هذا اليوم آخر يوم في الخدمة.',
    returnDate: 'أول يوم خدمة بعد آخر أيام الراحة',
    returnHint: 'أدخل أول يوم عدت فيه إلى الخدمة.',
    themeLight: 'الوضع الفاتح',
    themeDark: 'الوضع الداكن',
    switchLight: 'التبديل إلى الوضع الفاتح',
    switchDark: 'التبديل إلى الوضع الداكن',
    language: 'اللغة',
    planner: 'مخطط الخدمة العسكرية وأيام الراحة',
    namedPlanner: 'خطة الخدمة وأيام الراحة لـ {name}',
    allDates: 'يرجى إدخال جميع التواريخ.',
    invalidDate: 'أدخل تواريخ تقويمية صحيحة في جميع الحقول الثلاثة.',
    startBeforeEnd: 'يجب أن يسبق تاريخ بدء الخدمة تاريخ انتهائها.',
    endInPast: 'تاريخ انتهاء الخدمة في الماضي. اختر تاريخًا مستقبليًا.',
    anchorOutOfRange: 'يجب أن يكون تاريخ العودة إلى الخدمة بين تاريخ بدء الخدمة وتاريخ انتهائها.',
    serviceProgress: 'تقدّم الخدمة العسكرية',
    completed: 'مكتمل',
    daysDone: 'أيام مكتملة',
    daysRemaining: 'أيام الخدمة المتبقية',
    notStarted: 'لم تبدأ خدمتك العسكرية بعد.',
    timeUntil: 'الوقت المتبقي حتى انتهاء الخدمة العسكرية: {date}',
    daysLeft: 'يومًا متبقيًا',
    weeksLeft: 'أسابيع متبقية',
    monthsLeft: 'أشهر متبقية',
    serviceDaysLeft: 'أيام الخدمة المتبقية',
    daysOffLeft: 'أيام الراحة المتبقية',
    scheduleNote:
      'الحساب من اليوم ({today}) إلى تاريخ انتهاء الخدمة، مع احتساب اليومين. خارج فبراير ٢٠٢٧ تبدأ أيام الراحة يوم الثلاثاء. في فبراير ٢٠٢٧ يتكوّن النظام من ٧ أيام خدمة ثم ٧ أيام راحة، بدءًا من ١ فبراير.',
    credit: 'بدعم من Deiaa Mohamed',
    offNow: 'أنت الآن في أيام الراحة',
    untilService: 'حتى انتهاء خدمتك العسكرية',
    nextDaysOff: 'أنت في الخدمة العسكرية الآن. تبدأ أيام الراحة القادمة بعد {days} يومًا',
    noMoreDaysOff: 'لا توجد أيام راحة أخرى قبل انتهاء الخدمة',
    daysOffStart: 'حتى بدء أيام الراحة',
    daysOff: 'أيام راحة',
    daysOffReminder: 'تبدأ أيام الراحة خلال',
    moveDaysOffNotifier:
      'اسحب الإشعار إلى الحافة اليمنى أو اليسرى ولأعلى أو لأسفل. استخدم الأسهم الأفقية لاختيار الجانب والرأسية للتحريك.',
    rightNow: 'حالتك الآن',
    serviceEndCountdown: 'العدّ التنازلي حتى {date}',
    serviceBegan: 'بدأت الخدمة',
    totalService: 'إجمالي مدة الخدمة',
    cycleComparison: 'مقارنة الأنظمة',
    cycleName: 'النظام',
    service: 'الخدمة',
    serviceDays: 'أيام الخدمة',
    off: 'نسبة أيام الراحة',
    highlighted: 'النظام الذي اخترته مميز.',
    daysOffSchedule: 'جدول أيام الراحة',
    starts: 'تبدأ',
    ends: 'تنتهي',
    noDaysOff: 'لا توجد أيام راحة قادمة قبل انتهاء الخدمة',
    calendar: 'التقويم',
    today: 'اليوم',
    serviceEndLegend: 'انتهاء الخدمة',
    serviceEndHere: 'هنا تنتهي الخدمة العسكرية',
    completedDay: 'يوم مكتمل',
    none: 'لا يوجد',
    hours: 'ساعة',
    untilLabel: 'حتى {event}',
    days: 'يوم',
    minutes: 'دقيقة',
    dismissNotification: 'إغلاق رسالة التشجيع',
    tlTitle: 'المسار حتى أيام الراحة القادمة',
    tlHint: 'تبدأ نقطة التحقق في التوهج عند حلول موعدها وتظل مضيئة حتى تضع علامة عليها.',
    tlFirstHalf: 'النصف الأول',
    tlEnding: 'النهاية',
    tlAnyStatus: 'علي اي وضع',
    tlChecked: 'تم',
    tlDue: 'حان موعدها',
    tlOpens: 'تبدأ {date}',
    tlDaysOffBegin: 'تبدأ أيام الراحة القادمة',
    dows: ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س']
  }
};
const t = (key, values = {}) =>
  (TEXT[language][key] || TEXT.en[key] || key).replace(
    /\{(\w+)\}/g,
    (_, name) => values[name] ?? ''
  );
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
    ar: 'اعتبر ده درس للتأمل في أبسط النعم اللي مكنتش شايفها في حياتك.',
    en: 'Take this as a lesson in appreciating the simplest blessings in life that you hadn’t noticed before.'
  },
  { ar: 'هانت يا دفعة.', en: 'Almost there, batchmate!' }
];

try {
  const s = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (s) for (const k in s) if ($(k) && s[k]) $(k).value = s[k];
} catch (e) {}
today = dateInTimeZone(new Date());
try {
  if (localStorage.getItem(THEME_KEY) === 'light') document.documentElement.dataset.theme = 'light';
} catch (e) {}
try {
  if (localStorage.getItem(LANG_KEY) === 'ar') language = 'ar';
} catch (e) {}
if (!$('adate').value) $('adate').value = iso(today);
if (!$('pat').value) $('pat').selectedIndex = 0;
const themeToggle = $('themeToggle');
const languageToggle = $('languageToggle');
const encouragementToast = document.createElement('aside');
encouragementToast.className = 'encouragement-toast';
encouragementToast.setAttribute('role', 'status');
encouragementToast.setAttribute('aria-live', 'polite');
encouragementToast.setAttribute('aria-atomic', 'true');
encouragementToast.hidden = true;
const encouragementDismiss = document.createElement('button');
encouragementDismiss.type = 'button';
encouragementDismiss.className = 'encouragement-dismiss';
encouragementDismiss.textContent = '×';
const encouragementArabic = document.createElement('p');
encouragementArabic.className = 'encouragement-arabic';
encouragementArabic.lang = 'ar';
encouragementArabic.dir = 'rtl';
const encouragementEnglish = document.createElement('p');
encouragementEnglish.className = 'encouragement-english';
encouragementEnglish.lang = 'en';
encouragementEnglish.dir = 'ltr';
encouragementToast.append(encouragementDismiss, encouragementArabic, encouragementEnglish);
document.body.appendChild(encouragementToast);
const daysOffScreenBlur = document.createElement('div');
daysOffScreenBlur.className = 'days-off-screen-blur';
daysOffScreenBlur.setAttribute('aria-hidden', 'true');
document.body.appendChild(daysOffScreenBlur);
const daysOffNotifier = document.createElement('aside');
daysOffNotifier.className = 'days-off-notifier';
daysOffNotifier.setAttribute('role', 'status');
daysOffNotifier.setAttribute('aria-live', 'off');
daysOffNotifier.setAttribute('aria-atomic', 'true');
daysOffNotifier.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown ArrowLeft ArrowRight');
daysOffNotifier.tabIndex = 0;
daysOffNotifier.hidden = true;
const daysOffNotifierLabel = document.createElement('span');
daysOffNotifierLabel.className = 'days-off-notifier-label';
const daysOffNotifierCompactHours = document.createElement('strong');
daysOffNotifierCompactHours.className = 'days-off-notifier-compact-hours';
const daysOffNotifierHours = document.createElement('strong');
daysOffNotifierHours.className = 'days-off-notifier-hours';
const daysOffNotifierDetails = document.createElement('span');
daysOffNotifierDetails.className = 'days-off-notifier-details';
daysOffNotifier.append(
  daysOffNotifierLabel,
  daysOffNotifierCompactHours,
  daysOffNotifierHours,
  daysOffNotifierDetails
);
document.body.appendChild(daysOffNotifier);
let notifierSide = 'right';
let notifierPositioned = false;
let notifierSideAnimation = null;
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
let notifierDrag = null;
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
const finishNotifierDrag = (event) => {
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
};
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
function syncDaysOffScreenBlur() {
  const active =
    !daysOffNotifier.hidden &&
    (daysOffNotifier.matches(':hover') || daysOffNotifier.contains(document.activeElement));
  daysOffScreenBlur.classList.toggle('is-visible', active);
}
['pointerenter', 'pointerleave', 'focusin', 'focusout'].forEach((eventName) => {
  daysOffNotifier.addEventListener(eventName, syncDaysOffScreenBlur);
});
function syncThemeButton() {
  const light = document.documentElement.dataset.theme === 'light';
  themeToggle.textContent = t(light ? 'themeDark' : 'themeLight');
  themeToggle.setAttribute('aria-label', t(light ? 'switchDark' : 'switchLight'));
}
syncThemeButton();
themeToggle.addEventListener('click', () => {
  const light = document.documentElement.dataset.theme !== 'light';
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  try {
    localStorage.setItem(THEME_KEY, light ? 'light' : 'dark');
  } catch (e) {}
  syncThemeButton();
});
function applyLanguage() {
  languageToggle.textContent = language === 'ar' ? 'EN' : 'AR';
  languageToggle.setAttribute(
    'aria-label',
    language === 'ar' ? 'Switch to English' : 'Switch to Arabic'
  );
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  document.title = t('pageTitle');
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });
  encouragementArabic.hidden = language === 'en';
  encouragementEnglish.hidden = language === 'ar';
  encouragementDismiss.setAttribute('aria-label', t('dismissNotification'));
  daysOffNotifier.title = t('moveDaysOffNotifier');
  daysOffNotifier.setAttribute('aria-description', t('moveDaysOffNotifier'));
  syncThemeButton();
}
languageToggle.addEventListener('click', () => {
  language = language === 'ar' ? 'en' : 'ar';
  try {
    localStorage.setItem(LANG_KEY, language);
  } catch (e) {}
  applyLanguage();
  calc();
});

function count(isVac, ret) {
  let w = 0,
    v = 0;
  for (let t = today; t <= ret; t += D) isVac(t) ? v++ : w++;
  return { w, v };
}
const PLAN_FIELD_IDS = [
  'name',
  'pat',
  'daysOffStartTime',
  'sdate',
  'adate',
  'rdate'
];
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

const CHECKPOINT_KEY = 'vac-planner-checkpoints';
function readCheckpointState() {
  try {
    const stored = JSON.parse(localStorage.getItem(CHECKPOINT_KEY) || '{}');
    return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  } catch (e) {
    return {};
  }
}
function writeCheckpointState(state) {
  try {
    localStorage.setItem(CHECKPOINT_KEY, JSON.stringify(state));
  } catch (e) {}
}
function checkpointStatusText(checked, due, date) {
  return checked ? t('tlChecked') : due ? t('tlDue') : t('tlOpens', { date });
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
$('out').addEventListener('change', (event) => {
  const input = event.target;
  if (!input.classList || !input.classList.contains('tl-input')) return;
  const state = readCheckpointState();
  if (input.checked) state[input.dataset.key] = true;
  else delete state[input.dataset.key];
  writeCheckpointState(state);
  syncCheckpointCard(input.closest('.tl-card'), input.checked);
});
function renderNextDaysOffTimeline(timeline) {
  if (!timeline) return '';
  const { nodes } = timeline;
  const state = readCheckpointState();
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
      const card = `<div class="tl-card${node.kind === 'anyStatus' ? ' is-big' : ''}${checked ? ' is-done' : due ? ' is-due' : ''}" data-due="${due}" data-date="${shortDate(node.date)}"><label class="tl-check"><input type="checkbox" class="tl-input" data-key="${key}"${checked ? ' checked' : ''}><span class="tl-box" aria-hidden="true"></span><span class="tl-card-text"><b>${t(labelKey[node.kind])}</b><small>${span.toLocaleString(locale())} ${t('days')}</small><small class="tl-status">${checkpointStatusText(checked, due, shortDate(node.date))}</small></span></label></div>`;
      const bracket = `<div class="tl-bracket tl-on"></div>`;
      const isLast = i === nodes.length - 2;
      const marker =
        today >= node.date && (today < to || (isLast && today === to))
          ? `<span class="tl-today" style="--f:${Math.min(1, (today - node.date + D / 2) / (to - node.date)).toFixed(4)}"><span class="tl-smoke" aria-hidden="true"><i></i><i></i><i></i><i></i></span><img src="abrams-cutout.png" alt="${t('today')}" title="${t('today')}" draggable="false"></span>`
          : '';
      return `<li class="tl-seg" style="--days:${span}">${nodeHtml(node, false)}<div class="tl-zone tl-above">${above ? card + bracket : ''}</div><div class="tl-zone tl-below">${above ? '' : bracket + card}</div>${marker}</li>`;
    })
    .join('');
  return `<section class="panel tl-panel"><h2>${t('tlTitle')}</h2><div class="tl-scroll"><div class="tl-track"><ol class="tl-rail">${segments}<li class="tl-end">${nodeHtml(nodes[nodes.length - 1], true)}</li></ol></div></div><p class="note">${t('tlHint')}</p></section>`;
}
function calc() {
  const current = new Date();
  today = dateInTimeZone(current);
  const daysOffStartTime = $('daysOffStartTime').value || '00:00';
  clearInterval(window.cdTimer);
  clearInterval(window.serviceEndTimer);
  clearTimeout(boundaryTimer);
  updateDaysOffNotifier(0, false);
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
    localStorage.setItem(KEY, JSON.stringify(getCurrentSettings()));
  } catch (e) {}
  const nm = $('name').value.trim();
  $('title').textContent = nm ? t('namedPlanner', { name: nm }) : t('planner');

  const isVac = schedule(N, V, anchor);
  const { scheduleDay, isOnDaysOff } = getScheduleState(current, daysOffStartTime, isVac);
  const nextTimeline = getNextDaysOffTimeline(isVac, scheduleDay, start, ret, anchor);
  const days = Math.round((ret - today) / D) + 1,
    weeks = Math.floor(days / 7),
    rem = days % 7;
  const c = count(isVac, ret);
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

  const cmp = [
    [21, 7],
    [14, 7],
    [7, 7],
    [13, 8]
  ]
    .map(([n, v]) => {
      const r = count(schedule(n, v, anchor), ret);
      return `<tr class="${n === N && v === V ? 'sel' : ''}"><td>${n.toLocaleString(locale())} + ${v.toLocaleString(locale())}</td><td class="num">${r.w.toLocaleString(locale())}</td><td class="num">${r.v.toLocaleString(locale())}</td><td class="num">${Math.round((r.v / (r.w + r.v)) * 100).toLocaleString(locale())}%</td></tr>`;
    })
    .join('');

  const wd = TEXT[language].dows;
  const serviceEnd = new Date(ret);
  const cal = keys
    .map((k) => {
      const m = mm[k];
      const first = Date.UTC(m.y, m.m, 1),
        dim = new Date(Date.UTC(m.y, m.m + 1, 0)).getUTCDate(),
        off = new Date(first).getUTCDay();
      let h = wd.map((x) => `<div class="h">${x}</div>`).join('') + '<div></div>'.repeat(off);
      for (let i = 1; i <= dim; i++) {
        const x = Date.UTC(m.y, m.m, i);
        const completedDay = x >= start && x < today;
        let cl = 'd ' + (isVac(x) ? 'v' : 'w');
        if (completedDay) cl += ' complete';
        if (x < start || x < today || x > ret) cl += ' x';
        if (x === today) cl += ' t';
        if (x === ret) cl = 'd r';
        const endDay = x === ret;
        h += `<div class="${cl}"${endDay ? ` title="${t('serviceEndHere')}" aria-label="${t('serviceEndHere')}"` : completedDay ? ` aria-label="${i.toLocaleString(locale())} ${t('completedDay')}"` : ''}>${i.toLocaleString(locale())}${completedDay ? '<span class="completion-mark" aria-hidden="true">&#10003;</span>' : ''}${endDay ? '<span class="crown fireworks" aria-hidden="true">👑</span>' : ''}</div>`;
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
  ${renderNextDaysOffTimeline(nextTimeline)}
  <section class="panel"><h2>${t('cycleComparison')}</h2><div class="scroll" tabindex="0" role="region" aria-label="${t('cycleComparison')}"><table>
    <tr><th scope="col">${t('cycleName')}</th><th scope="col" class="num">${t('serviceDays')}</th><th scope="col" class="num">${t('daysOff')}</th><th scope="col" class="num">${t('off')}</th></tr>${cmp}</table></div>
    <p class="note">${t('highlighted')}</p></section>
  <section class="panel"><h2>${t('daysOffSchedule')}</h2><div class="scroll" tabindex="0" role="region" aria-label="${t('daysOffSchedule')}"><table class="days-off-table">
   <tr><th scope="col">${t('starts')}</th><th scope="col">${t('ends')}</th><th scope="col" class="num">${t('daysOff')}</th></tr>${daysOffRows || `<tr><td colspan="3">${t('noDaysOff')}</td></tr>`}</table></div></section>
  <section class="panel"><h2>${t('calendar')}</h2>
   <div class="legend"><span><i style="background:var(--workbg)"></i>${t('service')}</span><span><i style="background:var(--vacbg)"></i>${t('daysOff')}</span><span><i style="background:var(--ret)"></i>${t('serviceEndLegend')}</span><span><i style="outline:2px solid var(--today-outline);outline-offset:-2px"></i>${t('today')}</span></div>
   <div class="months">${cal}</div></section>`;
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
        language === 'ar'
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
      isNextDaysOff ? (ms) => updateDaysOffNotifier(ms, true) : null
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
let calcTimer,
  boundaryTimer,
  encouragementDismissTimer,
  encouragementHideTimer,
  previousEncouragement;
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
function hideEncouragement() {
  clearTimeout(encouragementDismissTimer);
  encouragementToast.classList.remove('is-visible');
  clearTimeout(encouragementHideTimer);
  encouragementHideTimer = setTimeout(() => {
    if (!encouragementToast.classList.contains('is-visible')) encouragementToast.hidden = true;
  }, 1250);
}
function scheduleEncouragementDismiss() {
  clearTimeout(encouragementDismissTimer);
  if (
    !encouragementToast.classList.contains('is-visible') ||
    encouragementToast.matches(':hover') ||
    encouragementToast.contains(document.activeElement)
  )
    return;
  encouragementDismissTimer = setTimeout(hideEncouragement, 8000);
}
function updateDaysOffNotifier(ms, isNextDaysOff) {
  const visible = isNextDaysOff && ms > 0 && ms < 40 * 36e5;
  daysOffNotifier.hidden = !visible;
  if (!visible) {
    daysOffScreenBlur.classList.remove('is-visible');
    return;
  }
  syncDaysOffScreenBlur();
  const totalSeconds = Math.floor(ms / 1000),
    hours = Math.floor(totalSeconds / 3600),
    minutes = Math.floor(totalSeconds / 60) % 60,
    seconds = totalSeconds % 60;
  const number = (value) => value.toLocaleString(locale());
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
function showRandomEncouragement() {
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
      (remaining !== null || typeof item.ar !== 'function') && item !== previousEncouragement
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
    encouragementToast.classList.add('is-visible');
    scheduleEncouragementDismiss();
  });
}
encouragementToast.addEventListener('pointerenter', () => clearTimeout(encouragementDismissTimer));
encouragementToast.addEventListener('pointerleave', scheduleEncouragementDismiss);
encouragementToast.addEventListener('focusin', () => clearTimeout(encouragementDismissTimer));
encouragementToast.addEventListener('focusout', scheduleEncouragementDismiss);
encouragementDismiss.addEventListener('click', hideEncouragement);
let midnightTimer;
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
function validPlanSettings(settings) {
  if (!settings || typeof settings !== 'object') return false;
  if (!PLAN_FIELD_IDS.every((id) => typeof settings[id] === 'string')) return false;
  if (!['21-7', '14-7', '7-7', '13-8'].includes(settings.pat)) return false;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(settings.daysOffStartTime)) return false;
  if (!['sdate', 'adate', 'rdate'].every((id) => validDateValue(settings[id]))) return false;
  const start = parse(settings.sdate);
  const anchor = parse(settings.adate);
  const end = parse(settings.rdate);
  return start < end && anchor >= start && anchor <= end;
}
const isStoredPlan = (plan) =>
  plan &&
  typeof plan.id === 'string' &&
  typeof plan.name === 'string' &&
  plan.name.trim() &&
  validPlanSettings(plan.settings);
let savedPlans = [];
let plansStorageAvailable = true;
function setPlanStatus(message, isError) {
  const status = $('planStatus');
  status.textContent = message;
  status.classList.toggle('is-error', Boolean(isError));
}
function refreshSavedPlanList(selectedId) {
  const select = $('savedPlanSelect');
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.dataset.i18n = 'selectPlan';
  placeholder.textContent = t('selectPlan');
  select.replaceChildren(placeholder);
  for (const plan of savedPlans) {
    const option = document.createElement('option');
    option.value = plan.id;
    option.textContent = plan.name;
    select.appendChild(option);
  }
  select.value = selectedId || '';
  const selected = savedPlans.some((plan) => plan.id === select.value);
  $('savePlan').disabled = !plansStorageAvailable;
  $('deletePlan').disabled = !plansStorageAvailable || !selected;
}
function initializeSavedPlans() {
  let serialized;
  try {
    serialized = localStorage.getItem(PLANS_KEY);
  } catch (error) {
    plansStorageAvailable = false;
    setPlanStatus(t('plansStorageError'), true);
    refreshSavedPlanList();
    return;
  }
  if (serialized) {
    let parsedPlans;
    try {
      parsedPlans = JSON.parse(serialized);
    } catch (error) {
      plansStorageAvailable = false;
      setPlanStatus(t('invalidSavedPlans'), true);
      refreshSavedPlanList();
      return;
    }
    if (!Array.isArray(parsedPlans) || parsedPlans.some((plan) => !isStoredPlan(plan))) {
      plansStorageAvailable = false;
      setPlanStatus(t('invalidSavedPlans'), true);
      refreshSavedPlanList();
      return;
    }
    savedPlans = parsedPlans;
  }
  refreshSavedPlanList();
}
function persistSavedPlans(plans) {
  try {
    localStorage.setItem(PLANS_KEY, JSON.stringify(plans));
    return true;
  } catch (error) {
    plansStorageAvailable = false;
    refreshSavedPlanList($('savedPlanSelect').value);
    setPlanStatus(t('plansStorageError'), true);
    return false;
  }
}
function savePlan() {
  const name = $('planName').value.trim();
  if (!name) {
    setPlanStatus(t('planNameRequired'), true);
    return;
  }
  const settings = getCurrentSettings();
  const dateError = getPlanDateError(settings, dateInTimeZone(new Date()));
  setDateValidationState(dateError);
  if (dateError) {
    setPlanStatus(t(dateError.key), true);
    return;
  }
  if (!validPlanSettings(settings)) {
    setPlanStatus(t('invalidPlanSettings'), true);
    return;
  }
  const existing = savedPlans.find(
    (plan) => plan.name.toLocaleLowerCase() === name.toLocaleLowerCase()
  );
  const plan = {
    id: existing ? existing.id : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    settings
  };
  const updatedPlans = existing
    ? savedPlans.map((item) => (item.id === existing.id ? plan : item))
    : [...savedPlans, plan];
  if (!persistSavedPlans(updatedPlans)) return;
  savedPlans = updatedPlans;
  refreshSavedPlanList(plan.id);
  setPlanStatus(t('planSaved', { name }), false);
}
function loadSelectedPlan() {
  const plan = savedPlans.find((item) => item.id === $('savedPlanSelect').value);
  if (!plan) return;
  for (const id of PLAN_FIELD_IDS) $(id).value = plan.settings[id];
  $('planName').value = plan.name;
  calc();
  scheduleMidnightCalc();
  setPlanStatus(t('planLoaded', { name: plan.name }), false);
}
function deleteSelectedPlan() {
  const plan = savedPlans.find((item) => item.id === $('savedPlanSelect').value);
  if (!plan || !window.confirm(t('confirmDeletePlan', { name: plan.name }))) return;
  const updatedPlans = savedPlans.filter((item) => item.id !== plan.id);
  if (!persistSavedPlans(updatedPlans)) return;
  savedPlans = updatedPlans;
  refreshSavedPlanList();
  $('planName').value = '';
  setPlanStatus(t('planDeleted', { name: plan.name }), false);
}
[
  'name',
  'pat',
  'daysOffStartTime',
  'sdate',
  'adate',
  'rdate'
].forEach((id) => {
  $(id).addEventListener('input', scheduleCalc);
  $(id).addEventListener('change', scheduleCalc);
});
initializeSavedPlans();
$('savedPlanSelect').addEventListener('change', () => {
  const plan = savedPlans.find((item) => item.id === $('savedPlanSelect').value);
  $('planName').value = plan ? plan.name : '';
  refreshSavedPlanList(plan ? plan.id : '');
  if (plan) loadSelectedPlan();
  else setPlanStatus('', false);
});
$('savePlan').addEventListener('click', savePlan);
$('deletePlan').addEventListener('click', deleteSelectedPlan);
applyLanguage();
calc();
scheduleMidnightCalc();
setInterval(showRandomEncouragement, 60000);
