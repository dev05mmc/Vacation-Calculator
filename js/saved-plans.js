(function (root) {
  'use strict';
  const Planner = (root.Planner = root.Planner || {});
  const { PLAN_FIELD_IDS, STORAGE_KEYS, $ } = Planner.config;
  const { parse, validDateValue, getPlanDateError, dateInTimeZone } = Planner.dates;
  const { t } = Planner.i18n;

  // --- Pure plan validation and serialization ---------------------------------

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

  function parseStoredPlans(serialized) {
    if (!serialized) return { ok: true, plans: [] };
    let parsed;
    try {
      parsed = JSON.parse(serialized);
    } catch (e) {
      return { ok: false, plans: [] };
    }
    if (!Array.isArray(parsed) || parsed.some((plan) => !isStoredPlan(plan))) {
      return { ok: false, plans: [] };
    }
    return { ok: true, plans: parsed };
  }

  function upsertSavedPlan(plans, name, settings, idFactory) {
    const existing = plans.find(
      (plan) => plan.name.toLocaleLowerCase() === name.toLocaleLowerCase()
    );
    const plan = {
      id: existing ? existing.id : idFactory(),
      name,
      settings
    };
    const updatedPlans = existing
      ? plans.map((item) => (item.id === existing.id ? plan : item))
      : [...plans, plan];
    return { plans: updatedPlans, plan };
  }

  function removeSavedPlan(plans, id) {
    return plans.filter((plan) => plan.id !== id);
  }

  // --- Saved-plans UI manager -------------------------------------------------

  let savedPlans = [];
  let plansStorageAvailable = true;
  let deps = {
    getCurrentSettings: () => ({}),
    setDateValidationState: () => {},
    calc: () => {},
    scheduleMidnightCalc: () => {}
  };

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
      serialized = localStorage.getItem(STORAGE_KEYS.plans);
    } catch (error) {
      plansStorageAvailable = false;
      setPlanStatus(t('plansStorageError'), true);
      refreshSavedPlanList();
      return;
    }
    const parsed = parseStoredPlans(serialized);
    if (!parsed.ok) {
      plansStorageAvailable = false;
      setPlanStatus(t('invalidSavedPlans'), true);
      refreshSavedPlanList();
      return;
    }
    savedPlans = parsed.plans;
    refreshSavedPlanList();
  }

  function persistSavedPlans(plans) {
    try {
      localStorage.setItem(STORAGE_KEYS.plans, JSON.stringify(plans));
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
    const settings = deps.getCurrentSettings();
    const dateError = getPlanDateError(settings, dateInTimeZone(new Date()));
    deps.setDateValidationState(dateError);
    if (dateError) {
      setPlanStatus(t(dateError.key), true);
      return;
    }
    if (!validPlanSettings(settings)) {
      setPlanStatus(t('invalidPlanSettings'), true);
      return;
    }
    const { plans: updatedPlans, plan } = upsertSavedPlan(
      savedPlans,
      name,
      settings,
      () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    );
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
    deps.calc();
    deps.scheduleMidnightCalc();
    setPlanStatus(t('planLoaded', { name: plan.name }), false);
  }

  function deleteSelectedPlan() {
    const plan = savedPlans.find((item) => item.id === $('savedPlanSelect').value);
    if (!plan || !window.confirm(t('confirmDeletePlan', { name: plan.name }))) return;
    const updatedPlans = removeSavedPlan(savedPlans, plan.id);
    if (!persistSavedPlans(updatedPlans)) return;
    savedPlans = updatedPlans;
    refreshSavedPlanList();
    $('planName').value = '';
    setPlanStatus(t('planDeleted', { name: plan.name }), false);
  }

  function initUI(callbacks) {
    deps = { ...deps, ...callbacks };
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
  }

  Planner.savedPlans = {
    validPlanSettings,
    isStoredPlan,
    parseStoredPlans,
    upsertSavedPlan,
    removeSavedPlan,
    initUI
  };
})(typeof window !== 'undefined' ? window : globalThis);
