(function (root) {
  'use strict';
  const Planner = (root.Planner = root.Planner || {});
  const TEXT = Planner.translations;

  let language = 'en';

  const getLanguage = () => language;
  const setLanguage = (value) => {
    language = value === 'ar' ? 'ar' : 'en';
  };
  const locale = () => (language === 'ar' ? 'ar-u-ca-gregory' : 'en-GB');

  const fmt = (value) =>
    new Date(value).toLocaleDateString(locale(), {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC'
    });

  const t = (key, values = {}) =>
    (TEXT[language][key] || TEXT.en[key] || key).replace(
      /\{(\w+)\}/g,
      (_, name) => values[name] ?? ''
    );

  Planner.i18n = {
    getLanguage,
    setLanguage,
    locale,
    fmt,
    t
  };
})(typeof window !== 'undefined' ? window : globalThis);
