(function (root) {
  'use strict';
  const Planner = (root.Planner = root.Planner || {});

  const D = 864e5;
  const SCHEDULE_TIME_ZONE = 'Africa/Cairo';
  const STORAGE_KEYS = {
    settings: 'vac-planner-v2',
    theme: 'vac-planner-theme',
    language: 'vac-planner-language',
    plans: 'vac-planner-saved-plans',
    compact: 'vac-planner-timeline-compact',
    checkpoints: 'vac-planner-checkpoints',
    dayNotes: 'vac-planner-day-notes'
  };
  const DATE_FIELD_IDS = ['sdate', 'adate', 'rdate'];
  const PLAN_FIELD_IDS = ['name', 'pat', 'daysOffStartTime', 'sdate', 'adate', 'rdate'];
  const CYCLE_OPTIONS = [
    [21, 7],
    [14, 7],
    [7, 7],
    [13, 8]
  ];
  const $ = (id) => document.getElementById(id);

  Planner.config = {
    D,
    SCHEDULE_TIME_ZONE,
    STORAGE_KEYS,
    DATE_FIELD_IDS,
    PLAN_FIELD_IDS,
    CYCLE_OPTIONS,
    $
  };
})(typeof window !== 'undefined' ? window : globalThis);
