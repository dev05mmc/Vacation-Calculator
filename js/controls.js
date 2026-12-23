(function (root) {
  'use strict';
  const Planner = (root.Planner = root.Planner || {});
  const { STORAGE_KEYS, $ } = Planner.config;
  const { t } = Planner.i18n;

  let calcCallback = () => {};

  function syncThemeButton() {
    const themeToggle = $('themeToggle');
    if (!themeToggle) return;
    const light = document.documentElement.dataset.theme === 'light';
    themeToggle.textContent = t(light ? 'themeDark' : 'themeLight');
    themeToggle.setAttribute('aria-label', t(light ? 'switchDark' : 'switchLight'));
  }

  function applyLanguage() {
    const language = Planner.i18n.getLanguage();
    const languageToggle = $('languageToggle');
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
    Planner.encouragement.applyLanguage();
    Planner.notifier.applyLanguage();
    syncThemeButton();
  }

  function init(options = {}) {
    if (typeof options.calc === 'function') calcCallback = options.calc;

    // Restore persisted appearance and language preferences before any UI renders.
    try {
      if (localStorage.getItem(STORAGE_KEYS.theme) === 'light') {
        document.documentElement.dataset.theme = 'light';
      }
    } catch (e) {}
    try {
      if (localStorage.getItem(STORAGE_KEYS.language) === 'ar') {
        Planner.i18n.setLanguage('ar');
      }
    } catch (e) {}

    const themeToggle = $('themeToggle');
    const languageToggle = $('languageToggle');

    syncThemeButton();
    themeToggle.addEventListener('click', () => {
      const light = document.documentElement.dataset.theme !== 'light';
      document.documentElement.dataset.theme = light ? 'light' : 'dark';
      try {
        localStorage.setItem(STORAGE_KEYS.theme, light ? 'light' : 'dark');
      } catch (e) {}
      syncThemeButton();
    });
    languageToggle.addEventListener('click', () => {
      Planner.i18n.setLanguage(
        Planner.i18n.getLanguage() === 'ar' ? 'en' : 'ar'
      );
      try {
        localStorage.setItem(STORAGE_KEYS.language, Planner.i18n.getLanguage());
      } catch (e) {}
      applyLanguage();
      calcCallback();
    });
  }

  Planner.controls = {
    init,
    applyLanguage,
    syncThemeButton
  };
})(typeof window !== 'undefined' ? window : globalThis);
