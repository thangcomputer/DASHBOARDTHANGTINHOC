import RIBBON_PRESETS from '../../../shared/dailyPractice/ribbonPresets.json';

export type RibbonCommand = {
  id: string;
  label: string;
  icon?: string;
};

export type RibbonTab = {
  id: string;
  label: string;
  commands: RibbonCommand[];
};

export type RibbonPreset = {
  app: string;
  name: string;
  accent: string;
  tabs: RibbonTab[];
};

const PRESET_MAP = RIBBON_PRESETS as Record<string, RibbonPreset>;

export const RIBBON_APPS = ['word', 'excel', 'powerpoint'] as const;

export function getRibbonPreset(app = 'word'): RibbonPreset {
  const key = String(app || 'word').trim().toLowerCase();
  return PRESET_MAP[key] || PRESET_MAP.word;
}

export function getRibbonPresetTabs(app = 'word'): RibbonTab[] {
  const preset = getRibbonPreset(app);
  return Array.isArray(preset?.tabs) ? preset.tabs : [];
}

export function findRibbonCommand(tabs: RibbonTab[] = [], tabId = '', commandId = '') {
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

export function resolveInitialRibbonTabId(tabs: RibbonTab[] = [], correctTabId = ''): string {
  const list = Array.isArray(tabs) ? tabs : [];
  if (!list.length) return 'home';
  const normCorrect = String(correctTabId || '').trim().toLowerCase();
  const homeTab = list.find((t) => String(t?.id || '').trim().toLowerCase() === 'home');
  if (homeTab && normCorrect !== 'home') return homeTab.id;
  const firstOther = list.find((t) => String(t?.id || '').trim().toLowerCase() !== normCorrect);
  return (firstOther || list[0]).id;
}

export { RIBBON_PRESETS };
