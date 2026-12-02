import RIBBON_PRESETS from './ribbonPresets.json' with { type: 'json' };

export const RIBBON_APPS = ['word', 'excel', 'powerpoint'];

export function getRibbonPreset(app = 'word') {
  const key = String(app || 'word').trim().toLowerCase();
  return RIBBON_PRESETS[key] || RIBBON_PRESETS.word;
}

export function getRibbonPresetTabs(app = 'word') {
  const preset = getRibbonPreset(app);
  return Array.isArray(preset?.tabs) ? preset.tabs : [];
}

export function findRibbonCommand(tabs = [], tabId = '', commandId = '') {
  const list = Array.isArray(tabs) ? tabs : [];
  const normTab = String(tabId || '').trim().toLowerCase();
  const normCmd = String(commandId || '').trim().toLowerCase();
  const tab = list.find((item) => String(item?.id || '').trim().toLowerCase() === normTab) || null;
  const command = tab && Array.isArray(tab.commands)
    ? tab.commands.find((cmd) => String(cmd?.id || '').trim().toLowerCase() === normCmd) || null
    : null;
  const tabLabel = tab?.label || String(tabId || '');
  const commandLabel = command?.label || String(commandId || '');
  return {
    tab,
    command,
    tabLabel,
    commandLabel,
    pathText: tabLabel && commandLabel ? `Vào thẻ ${tabLabel} → chọn ${commandLabel}` : '',
  };
}

export function gradeRibbonAnswer(question = {}, answer = {}) {
  const expectedTab = String(question?.correctTabId || '').trim().toLowerCase();
  const expectedCmd = String(question?.correctCommandId || '').trim().toLowerCase();
  const actualTab = String(answer?.tabId || '').trim().toLowerCase();
  const actualCmd = String(answer?.commandId || '').trim().toLowerCase();
  return Boolean(expectedTab && expectedCmd && actualTab === expectedTab && actualCmd === expectedCmd);
}

export function resolveInitialRibbonTabId(tabs = [], correctTabId = '') {
  const list = Array.isArray(tabs) ? tabs : [];
  if (!list.length) return 'home';
  const normCorrect = String(correctTabId || '').trim().toLowerCase();
  const homeTab = list.find((t) => String(t?.id || '').trim().toLowerCase() === 'home');
  if (homeTab && normCorrect !== 'home') return homeTab.id;
  const firstOther = list.find((t) => String(t?.id || '').trim().toLowerCase() !== normCorrect);
  return (firstOther || list[0]).id;
}

export { RIBBON_PRESETS };
