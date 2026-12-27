const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { JSDOM } = require('jsdom');

const root = __dirname;
const DAY = 864e5;
const STORAGE = {
  settings: 'vac-planner-v2',
  theme: 'vac-planner-theme',
  language: 'vac-planner-language',
  checkpoints: 'vac-planner-checkpoints'
};

const html = fs
  .readFileSync(path.join(root, 'index.html'), 'utf8')
  .replace(/<script src="(js\/[^"]+)" defer><\/script>/g, (_, file) => {
    const code = fs.readFileSync(path.join(root, file), 'utf8');
    return `<script>\n${code}\n</script>`;
  });

const cairoToday = () => {
  const parts = new Intl.DateTimeFormat('en-u-ca-gregory-nu-latn', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());
  const part = (type) => Number(parts.find((item) => item.type === type).value);
  return Date.UTC(part('year'), part('month') - 1, part('day'));
};
const isoDay = (time) => new Date(time).toISOString().slice(0, 10);

function makeSettings(overrides = {}) {
  const today = cairoToday();
  // The most recent Tuesday is the first service day after the previous days off.
  const lastTuesday = today - ((new Date(today).getUTCDay() + 7 - 2) % 7) * DAY;
  return {
    name: '',
    pat: '14-7',
    daysOffStartTime: '00:00',
    sdate: isoDay(today - 30 * DAY),
    adate: isoDay(lastTuesday),
    rdate: isoDay(today + 90 * DAY),
    ...overrides
  };
}

function loadApp({ storage = {}, phone = false } = {}) {
  const dom = new JSDOM(html, {
    url: 'http://localhost/',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(window) {
      window.matchMedia = (query) => ({
        matches: phone && query.includes('max-width: 600px'),
        media: query,
        addEventListener() {},
        removeEventListener() {},
        addListener() {},
        removeListener() {}
      });
      for (const [key, value] of Object.entries(storage)) {
        window.localStorage.setItem(key, value);
      }
    }
  });
  return dom;
}

function withApp(options, run) {
  const dom = loadApp(options);
  try {
    return run(dom.window, dom);
  } finally {
    dom.window.close();
  }
}

const THEME_LABELS = {
  light: 'Light theme',
  dark: 'Dark theme',
  switchLight: 'Switch to light theme',
  switchDark: 'Switch to dark theme'
};

test('theme toggle updates the page, button labels, and persisted choice', () => {
  withApp({ storage: { [STORAGE.settings]: JSON.stringify(makeSettings()) } }, (window) => {
    const doc = window.document;
    const toggle = doc.getElementById('themeToggle');

    assert.equal(doc.documentElement.dataset.theme, undefined);
    assert.equal(toggle.textContent, THEME_LABELS.light);
    assert.equal(toggle.getAttribute('aria-label'), THEME_LABELS.switchLight);

    toggle.click();
    assert.equal(doc.documentElement.dataset.theme, 'light');
    assert.equal(window.localStorage.getItem(STORAGE.theme), 'light');
    assert.equal(toggle.textContent, THEME_LABELS.dark);
    assert.equal(toggle.getAttribute('aria-label'), THEME_LABELS.switchDark);

    toggle.click();
    assert.equal(doc.documentElement.dataset.theme, 'dark');
    assert.equal(window.localStorage.getItem(STORAGE.theme), 'dark');
    assert.equal(toggle.textContent, THEME_LABELS.light);
    assert.equal(toggle.getAttribute('aria-label'), THEME_LABELS.switchLight);
  });
});

test('language toggle switches direction, translated copy, and persisted choice', () => {
  withApp({ storage: { [STORAGE.settings]: JSON.stringify(makeSettings()) } }, (window) => {
    const doc = window.document;
    const toggle = doc.getElementById('languageToggle');

    assert.equal(doc.documentElement.lang, 'en');
    assert.equal(doc.documentElement.dir, 'ltr');
    assert.equal(toggle.textContent, 'AR');

    toggle.click();
    assert.equal(doc.documentElement.lang, 'ar');
    assert.equal(doc.documentElement.dir, 'rtl');
    assert.equal(toggle.textContent, 'EN');
    assert.equal(window.localStorage.getItem(STORAGE.language), 'ar');
    assert.equal(doc.title, 'مخطط الخدمة العسكرية وأيام الراحة');
    assert.equal(
      doc.querySelector('[data-i18n="intro"]').textContent,
      'حدّث بياناتك وهنحسب لك جدولك تلقائيًا.'
    );
    assert.equal(doc.querySelector('.tl-head h2').textContent, 'الطريق لأيام الراحة الجاية');

    toggle.click();
    assert.equal(doc.documentElement.lang, 'en');
    assert.equal(doc.documentElement.dir, 'ltr');
    assert.equal(toggle.textContent, 'AR');
    assert.equal(window.localStorage.getItem(STORAGE.language), 'en');
    assert.equal(doc.title, 'Military Service and Days Off Planner');
  });
});

test('saved language and theme are restored on load', () => {
  withApp(
    {
      storage: {
        [STORAGE.settings]: JSON.stringify(makeSettings()),
        [STORAGE.theme]: 'light',
        [STORAGE.language]: 'ar'
      }
    },
    (window) => {
      const doc = window.document;
      assert.equal(doc.documentElement.dataset.theme, 'light');
      assert.equal(doc.documentElement.lang, 'ar');
      assert.equal(doc.documentElement.dir, 'rtl');
      assert.equal(doc.getElementById('languageToggle').textContent, 'EN');
      assert.equal(doc.getElementById('themeToggle').textContent, 'الوضع الغامق');
      assert.equal(doc.getElementById('themeToggle').getAttribute('aria-label'), 'بدّل للوضع الغامق');
      assert.equal(doc.title, 'مخطط الخدمة العسكرية وأيام الراحة');
      assert.equal(doc.querySelector('.tl-head h2').textContent, 'الطريق لأيام الراحة الجاية');
    }
  );
});

test('days-off notifier shows countdown, reacts to focus and arrow keys, and localizes', () => {
  withApp({ storage: { [STORAGE.settings]: JSON.stringify(makeSettings()) } }, (window) => {
    const doc = window.document;
    const notifier = doc.querySelector('.days-off-notifier');
    const blur = doc.querySelector('.days-off-screen-blur');
    assert.ok(notifier);
    assert.ok(blur);
    assert.equal(notifier.hidden, true);

    window.Planner.notifier.update((5 * 3600 + 30 * 60 + 15) * 1000, true);
    assert.equal(notifier.hidden, false);
    assert.equal(
      notifier.querySelector('.days-off-notifier-label').textContent,
      'Days off start in'
    );
    assert.equal(notifier.querySelector('.days-off-notifier-hours').textContent, '5 hours');
    assert.equal(notifier.querySelector('.days-off-notifier-compact-hours').textContent, '5h');
    assert.equal(
      notifier.querySelector('.days-off-notifier-details').textContent,
      '30 minutes, 15 seconds'
    );
    assert.equal(
      notifier.getAttribute('aria-label'),
      'Days off start in 5 hours, 30 minutes, 15 seconds'
    );

    notifier.focus();
    assert.equal(notifier.contains(doc.activeElement), true);
    assert.equal(blur.classList.contains('is-visible'), true);
    notifier.blur();
    assert.equal(blur.classList.contains('is-visible'), false);

    // jsdom drops unsupported CSS max()/env() inline values, so assert the cleared side.
    notifier.dispatchEvent(
      new window.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true })
    );
    assert.equal(notifier.style.right, 'auto');
    assert.notEqual(notifier.style.left, 'auto');
    assert.equal(notifier.style.top, '8px');
    notifier.dispatchEvent(
      new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })
    );
    assert.equal(notifier.style.left, 'auto');

    doc.getElementById('languageToggle').click();
    const t = window.Planner.i18n.t;
    assert.equal(notifier.title, t('moveDaysOffNotifier'));
    assert.equal(notifier.getAttribute('aria-description'), t('moveDaysOffNotifier'));

    window.Planner.notifier.update((60 * 60 + 5 * 60 + 9) * 1000, true);
    assert.equal(notifier.querySelector('.days-off-notifier-label').textContent, 'أيام الراحة هتبدأ بعد');
    assert.equal(notifier.querySelector('.days-off-notifier-hours').textContent, '1 ساعة');
    assert.equal(notifier.querySelector('.days-off-notifier-compact-hours').textContent, '1 س');
    assert.equal(
      notifier.querySelector('.days-off-notifier-details').textContent,
      '5 دقيقة، 9 ثانية'
    );

    window.Planner.notifier.update(0, false);
    assert.equal(notifier.hidden, true);
    assert.equal(blur.classList.contains('is-visible'), false);
  });
});

test('timeline checkpoints persist, sync card status, and select segments', () => {
  const settings = JSON.stringify(makeSettings());
  let checkpointKey;
  let savedCheckpoints;

  withApp({ storage: { [STORAGE.settings]: settings } }, (window) => {
    const doc = window.document;
    const input = doc.querySelector('.tl-input');
    assert.ok(input, 'timeline should render at least one checkpoint');
    checkpointKey = input.dataset.key;
    const card = input.closest('.tl-card');
    const segments = [...doc.querySelectorAll('.tl-seg')];
    assert.ok(segments.length >= 2);
    assert.ok(doc.querySelector('.tl-remaining').textContent.trim().length > 0);
    const due = card.dataset.due === 'true';
    const t = window.Planner.i18n.t;
    assert.equal(card.classList.contains('is-due'), due);
    assert.equal(card.classList.contains('is-done'), false);
    assert.equal(
      card.querySelector('.tl-status').textContent,
      due ? t('tlDue') : t('tlOpens', { date: card.dataset.date })
    );

    input.click();
    assert.equal(input.checked, true);
    assert.deepEqual(JSON.parse(window.localStorage.getItem(STORAGE.checkpoints)), {
      [checkpointKey]: true
    });
    assert.equal(card.classList.contains('is-done'), true);
    assert.equal(card.classList.contains('is-due'), false);
    assert.equal(card.querySelector('.tl-status').textContent, 'Checked');
    assert.equal(input.closest('.tl-seg').classList.contains('is-active'), true);

    segments[1].querySelector('.tl-card').click();
    assert.equal(segments[0].classList.contains('is-active'), false);
    assert.equal(segments[1].classList.contains('is-active'), true);

    savedCheckpoints = window.localStorage.getItem(STORAGE.checkpoints);
  });

  withApp(
    {
      storage: {
        [STORAGE.settings]: settings,
        [STORAGE.checkpoints]: savedCheckpoints
      }
    },
    (window) => {
      const doc = window.document;
      const input = doc.querySelector(`.tl-input[data-key="${checkpointKey}"]`);
      const card = input.closest('.tl-card');
      const due = card.dataset.due === 'true';
      const t = window.Planner.i18n.t;
      assert.equal(input.checked, true);
      assert.equal(card.classList.contains('is-done'), true);
      assert.equal(card.querySelector('.tl-status').textContent, 'Checked');

      input.click();
      assert.equal(input.checked, false);
      assert.deepEqual(JSON.parse(window.localStorage.getItem(STORAGE.checkpoints)), {});
      assert.equal(card.classList.contains('is-done'), false);
      assert.equal(card.classList.contains('is-due'), due);
      assert.equal(
        card.querySelector('.tl-status').textContent,
        due ? t('tlDue') : t('tlOpens', { date: card.dataset.date })
      );
    }
  );
});

test('compact timeline is automatic on phones and has no toggle button', () => {
  const settings = JSON.stringify(makeSettings());

  withApp({ storage: { [STORAGE.settings]: settings }, phone: true }, (window) => {
    const doc = window.document;
    const panel = doc.querySelector('.tl-panel');
    assert.ok(panel);
    assert.equal(panel.classList.contains('is-compact'), true);
    assert.equal(doc.querySelector('.tl-compact-toggle, [data-action="toggle-compact"]'), null);
  });

  withApp({ storage: { [STORAGE.settings]: settings }, phone: false }, (window) => {
    const doc = window.document;
    const panel = doc.querySelector('.tl-panel');
    assert.ok(panel);
    assert.equal(panel.classList.contains('is-compact'), false);
    assert.equal(doc.querySelector('.tl-compact-toggle, [data-action="toggle-compact"]'), null);
  });
});
