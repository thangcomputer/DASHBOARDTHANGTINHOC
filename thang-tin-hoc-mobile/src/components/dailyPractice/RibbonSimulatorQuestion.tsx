import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  ArrowUpDown, BarChart3, Bold, BookOpen, Braces, CheckCircle2, Clipboard, Clock,
  Columns2, Copy, Droplets, Eye, FileDown, FilePlus, FileText, Filter, GitBranch, Grid3X3,
  Hash, Heading1, Image as ImageIcon, Layers, LayoutGrid, LayoutTemplate, ListTree, Mail,
  Maximize2, Merge, PaintBucket, Palette, PanelTop, Percent, Play, PlayCircle, Printer,
  Quote, RotateCw, Save, Scissors, Search, Shapes, ShieldCheck, Sigma, Snowflake, Sparkles,
  Square, Star, Superscript, Table, TableProperties, Tag, Timer, TrendingUp, UserCheck,
  Users, Video, Volume2, Wand2, WrapText, Zap, ZoomIn,
  type LucideIcon,
} from 'lucide-react-native';
import {
  findRibbonCommand,
  getRibbonPreset,
  getRibbonPresetTabs,
  resolveInitialRibbonTabId,
} from '../../constants/ribbonPresets';
import type { DpAnswer, DpAnswerResult, DpQuestion, DpReveal } from '../../services/dailyPracticeApi';
import type { GameSound } from './useGameSounds';

const COMMAND_ICONS: Record<string, LucideIcon> = {
  save: Save,
  'file-plus': FilePlus,
  printer: Printer,
  'file-down': FileDown,
  clipboard: Clipboard,
  bold: Bold,
  palette: Palette,
  heading: Heading1,
  search: Search,
  'book-open': BookOpen,
  table: Table,
  image: ImageIcon,
  'panel-top': PanelTop,
  hash: Hash,
  sparkles: Sparkles,
  droplets: Droplets,
  'paint-bucket': PaintBucket,
  square: Square,
  maximize: Maximize2,
  'rotate-cw': RotateCw,
  'file-text': FileText,
  columns: Columns2,
  scissors: Scissors,
  'list-tree': ListTree,
  'refresh-table': TableProperties,
  footnote: Superscript,
  quote: Quote,
  mail: Mail,
  users: Users,
  'user-check': UserCheck,
  braces: Braces,
  'check-circle': CheckCircle2,
  combine: Merge,
  'wrap-text': WrapText,
  percent: Percent,
  'layout-grid': LayoutGrid,
  'bar-chart': BarChart3,
  'trending-up': TrendingUp,
  filter: Filter,
  'function-square': Sigma,
  sigma: Sigma,
  tag: Tag,
  'git-branch': GitBranch,
  eye: Eye,
  'arrow-up-down': ArrowUpDown,
  layers: Layers,
  'shield-check': ShieldCheck,
  snowflake: Snowflake,
  grid: Grid3X3,
  'zoom-in': ZoomIn,
  video: Video,
  'volume-2': Volume2,
  wand: Wand2,
  clock: Clock,
  copy: Copy,
  star: Star,
  zap: Zap,
  play: Play,
  'play-circle': PlayCircle,
  timer: Timer,
  layout: LayoutTemplate,
  shapes: Shapes,
};

function renderCommandIcon(iconKey: string | undefined, color: string, size = 20) {
  const Icon = COMMAND_ICONS[String(iconKey || '').toLowerCase()] || Sparkles;
  return <Icon size={size} strokeWidth={2} color={color} />;
}

export function RibbonSimulatorQuestion({
  question,
  reveal = null,
  result = null,
  onChange,
  busy = false,
  play,
}: {
  question: DpQuestion;
  reveal?: DpReveal | null;
  result?: DpAnswerResult | null;
  onChange?: (answer: DpAnswer | null) => void;
  busy?: boolean;
  play?: (s: GameSound) => void;
}) {
  const preset = useMemo(() => getRibbonPreset(question?.app || 'word'), [question?.app]);
  const tabs = useMemo(
    () => (Array.isArray(question?.tabs) && question.tabs.length > 0 ? question.tabs : getRibbonPresetTabs(question?.app || 'word')),
    [question?.tabs, question?.app],
  );
  const [activeTabId, setActiveTabId] = useState(() => resolveInitialRibbonTabId(tabs, question?.correctTabId));
  const [selected, setSelected] = useState<{ tabId: string; commandId: string } | null>(null);

  useEffect(() => {
    setActiveTabId(resolveInitialRibbonTabId(tabs, question?.correctTabId));
    setSelected(null);
  }, [question?.id, tabs, question?.correctTabId]);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) || tabs[0] || { id: 'home', label: 'Home', commands: [] },
    [tabs, activeTabId],
  );

  const locked = Boolean(result);
  const hintedTabId = String(reveal?.tabId || '').toLowerCase();

  const correctTabId = String(result?.correctAnswer?.tabId || question?.correctTabId || '').toLowerCase();
  const correctCommandId = String(result?.correctAnswer?.commandId || question?.correctCommandId || '').toLowerCase();
  const correctInfo = useMemo(
    () => findRibbonCommand(tabs, correctTabId, correctCommandId),
    [tabs, correctTabId, correctCommandId],
  );
  const correctPathText = result?.correctAnswer?.text || correctInfo.pathText;

  const handleSelectCommand = (tabId: string, commandId: string) => {
    if (locked || busy) return;
    play?.('tap');
    const nextAnswer = { tabId, commandId };
    setSelected(nextAnswer);
    onChange?.(nextAnswer);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.frame}>
        <View style={styles.tabBarWrap}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabBarContent}>
            {tabs.map((tab) => {
              const isActive = tab.id === activeTab.id;
              const isHinted = !locked && Boolean(hintedTabId) && tab.id.toLowerCase() === hintedTabId;
              const isCorrectTargetTab = locked && !result?.correct && Boolean(correctTabId) && tab.id.toLowerCase() === correctTabId;

              return (
                <Pressable
                  key={tab.id}
                  onPress={() => {
                    play?.('tap');
                    setActiveTabId(tab.id);
                  }}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: isActive }}
                  style={[
                    styles.tabBtn,
                    isActive && { borderBottomColor: preset.accent || '#2563EB', backgroundColor: '#FFFFFF' },
                    !isActive && isCorrectTargetTab && styles.tabBtnCorrectTarget,
                    !isActive && !isCorrectTargetTab && isHinted && styles.tabBtnHinted,
                  ]}
                >
                  <Text
                    style={[
                      styles.tabText,
                      isActive && { color: preset.accent || '#2563EB' },
                      !isActive && isCorrectTargetTab && { color: '#047857' },
                      !isActive && !isCorrectTargetTab && isHinted && { color: '#92400E' },
                    ]}
                  >
                    {tab.label}
                  </Text>
                  {isHinted ? <View style={styles.hintDot} /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <View style={styles.commandsGrid}>
          {(activeTab.commands || []).map((cmd) => {
            const isSelected = selected?.tabId === activeTab.id && selected?.commandId === cmd.id;
            const isChosenCorrect = locked && Boolean(result?.correct) && isSelected;
            const isChosenWrong = locked && !result?.correct && isSelected;
            const isExpectedCmd = locked && !result?.correct
              && activeTab.id.toLowerCase() === correctTabId
              && cmd.id.toLowerCase() === correctCommandId;

            const highlightSuccess = isChosenCorrect || isExpectedCmd;
            const iconColor = isChosenWrong
              ? '#BE123C'
              : (highlightSuccess || isSelected)
                ? '#047857'
                : '#334155';

            return (
              <View key={`${activeTab.id}:${cmd.id}`} style={styles.commandWrap}>
                <Pressable
                  disabled={locked || busy}
                  onPress={() => handleSelectCommand(activeTab.id, cmd.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected, disabled: locked || busy }}
                  style={[
                    styles.commandBtn,
                    highlightSuccess && styles.commandBtnCorrect,
                    isChosenWrong && styles.commandBtnWrong,
                    !highlightSuccess && !isChosenWrong && isSelected && styles.commandBtnSelected,
                  ]}
                >
                  <View
                    style={[
                      styles.commandIconBox,
                      (isSelected || isExpectedCmd || isChosenCorrect) && styles.commandIconBoxActive,
                      isChosenWrong && styles.commandIconBoxWrong,
                    ]}
                  >
                    {renderCommandIcon(cmd.icon, iconColor, 20)}
                  </View>
                  <Text
                    numberOfLines={2}
                    style={[
                      styles.commandLabel,
                      highlightSuccess && { color: '#065F46' },
                      isChosenWrong && { color: '#9F1239' },
                      !highlightSuccess && !isChosenWrong && isSelected && { color: '#065F46' },
                    ]}
                  >
                    {cmd.label}
                  </Text>
                </Pressable>

                {isSelected && !locked ? (
                  <View style={styles.chosenBadge}>
                    <Text style={styles.chosenBadgeText}>Chạm để chọn ✓</Text>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>

        {/* Xem trước trang tài liệu mờ mô phỏng */}
        <View style={styles.previewStrip}>
          <View style={styles.previewSheet}>
            <View style={styles.previewLines}>
              <View style={[styles.previewBar, { width: '66%', height: 7, backgroundColor: '#CBD5E1' }]} />
              <View style={[styles.previewBar, { width: '100%', height: 5, backgroundColor: '#E2E8F0' }]} />
              <View style={[styles.previewBar, { width: '80%', height: 5, backgroundColor: '#E2E8F0' }]} />
            </View>
            <View style={styles.previewThumb} />
          </View>
        </View>
      </View>

      {locked && !result?.correct && correctPathText ? (
        <View style={styles.correctPathBox}>
          <Text style={styles.correctPathText}>{`Đường dẫn đúng: ${correctPathText}`}</Text>
          {correctTabId && activeTab.id.toLowerCase() !== correctTabId ? (
            <Pressable
              onPress={() => setActiveTabId(correctInfo.tab?.id || correctTabId)}
              style={styles.jumpTabBtn}
              accessibilityRole="button"
            >
              <Text style={styles.jumpTabBtnText}>{`Mở thẻ ${correctInfo.tabLabel}`}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  frame: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  tabBarWrap: {
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    paddingTop: 6,
  },
  tabBarContent: {
    paddingHorizontal: 10,
    gap: 4,
    alignItems: 'flex-end',
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  tabBtnCorrectTarget: {
    borderBottomColor: '#10B981',
    backgroundColor: '#ECFDF5',
  },
  tabBtnHinted: {
    borderBottomColor: '#F59E0B',
    backgroundColor: '#FFFBEB',
  },
  tabText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#475569',
  },
  hintDot: {
    width: 7,
    height: 7,
    borderRadius: 99,
    backgroundColor: '#F59E0B',
  },
  commandsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
  },
  commandWrap: {
    alignItems: 'center',
  },
  commandBtn: {
    minWidth: 88,
    maxWidth: 118,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 11,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  commandBtnSelected: {
    borderColor: '#34D399',
    backgroundColor: '#ECFDF5',
  },
  commandBtnCorrect: {
    borderColor: '#10B981',
    backgroundColor: '#ECFDF5',
  },
  commandBtnWrong: {
    borderColor: '#FB7185',
    backgroundColor: '#FFF1F2',
  },
  commandIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  commandIconBoxActive: {
    borderColor: '#A7F3D0',
    backgroundColor: '#FFFFFF',
  },
  commandIconBoxWrong: {
    borderColor: '#FECDD3',
    backgroundColor: '#FFFFFF',
  },
  commandLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#334155',
    textAlign: 'center',
    lineHeight: 15,
  },
  chosenBadge: {
    marginTop: 5,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    backgroundColor: '#FFFFFF',
  },
  chosenBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#047857',
  },
  previewStrip: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  previewSheet: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    opacity: 0.85,
  },
  previewLines: {
    flex: 1,
    gap: 5,
  },
  previewBar: {
    borderRadius: 99,
  },
  previewThumb: {
    width: 40,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  correctPathBox: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  correctPathText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#065F46',
    flexShrink: 1,
  },
  jumpTabBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#6EE7B7',
    backgroundColor: '#FFFFFF',
  },
  jumpTabBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#047857',
  },
});
