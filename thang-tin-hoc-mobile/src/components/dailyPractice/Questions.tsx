import { brandScale } from '../../theme/tokens';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { ArrowDown, ArrowUp, Check, GripVertical, Lock, X } from 'lucide-react-native';
import { triggerDewHaptic } from '../../utils/dewHaptics';
import type { DpAnswer, DpAnswerResult, DpQuestion, DpReveal } from '../../services/dailyPracticeApi';
import { dewShadows } from '../../theme/giaSuTinHoc24hTokens';
import { Draggable, DropZone, useDragState } from './DragKit';
import { DewGradientFill } from '../giasutinhoc24h/DewGradientFill';
import type { GameSound } from './useGameSounds';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

export type QuestionProps = {
  question: DpQuestion;
  reveal: DpReveal | null;
  result: DpAnswerResult | null;
  play: (sound: GameSound) => void;
  onChange: (answer: DpAnswer | null) => void;
};

const norm = (value: string) => value.trim().toLowerCase();

function Mark({ ok }: { ok: boolean }) {
  const pop = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    pop.setValue(0.45);
    Animated.spring(pop, {
      toValue: 1,
      friction: 5,
      tension: 160,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [ok, pop]);

  return (
    <Animated.View
      style={{
        width: 26,
        height: 26,
        borderRadius: 13,
        backgroundColor: ok ? '#22C55E' : '#EF4444',
        alignItems: 'center',
        justifyContent: 'center',
        transform: [{ scale: pop }],
      }}
    >
      {ok ? <Check size={16} color="#FFFFFF" strokeWidth={2} /> : <X size={16} color="#FFFFFF" strokeWidth={2} />}
    </Animated.View>
  );
}

function OptionBurstRays() {
  return (
    <View style={styles.optionBurstRays} pointerEvents="none">
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Path
          d="M5 14L2 11M10 10L8 5M15 11L16 6"
          stroke="#22C55E"
          strokeWidth={2.6}
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
}

function Chip({
  label,
  selected,
  locked,
  state,
  removable,
  compact,
  tone,
}: {
  label: string;
  selected?: boolean;
  locked?: boolean;
  state?: 'ok' | 'bad';
  removable?: boolean;
  compact?: boolean;
  tone?: string;
}) {
  return (
    <View style={[
      styles.chip,
      styles.chipPill,
      compact && styles.chipPillCompact,
      tone && !selected && !locked && !state ? { borderColor: `${tone}66`, backgroundColor: `${tone}10` } : null,
      selected && styles.chipSelected,
      locked && styles.chipLocked,
      state === 'ok' && styles.chipOk,
      state === 'bad' && styles.chipBad,
    ]}
    >
      {locked ? <Lock size={14} color="#F59E0B" /> : <GripVertical size={14} color={selected ? '#16A34A' : (tone || '#4ADE80')} />}
      <Text
        style={[
          styles.chipText,
          styles.chipPillText,
          compact && styles.chipPillCompactText,
          tone && !selected && !locked && !state ? { color: '#0F172A' } : null,
          selected && styles.chipTextSelected,
        ]}
      >
        {label}
      </Text>
      {removable && !locked ? <X size={14} color={tone || '#15803D'} strokeWidth={2} /> : null}
    </View>
  );
}

// ── Trắc nghiệm ──────────────────────────────────────────────────────────────
export function McqQuestion({ question, reveal, result, chosen, onSubmit, play }: {
  question: DpQuestion;
  reveal: DpReveal | null;
  result: DpAnswerResult | null;
  chosen: number | null;
  onSubmit: (answer: DpAnswer) => void;
  play: (sound: GameSound) => void;
}) {
  const { width } = useWindowDimensions();
  const twoColumns = useMemo(() => {
    const MIN_COL_DP = 180;
    const COLUMN_GAP = 10;
    const CONTENT_INSET = 56;
    if (width < 600) return false;
    const contentWidth = Math.max(0, width - CONTENT_INSET);
    const colWidth = (contentWidth - COLUMN_GAP) / 2;
    if (colWidth < MIN_COL_DP) return false;
    const options = question.options || [];
    return options.length > 0 && options.every((opt) => String(opt || '').length <= 24);
  }, [width, question.options]);
  const eliminated = new Set(reveal?.eliminate || []);
  const locked = Boolean(result);

  return (
    <View style={[styles.mcqList, twoColumns && styles.mcqGrid]}>
      {(question.options || []).map((option, index) => {
        const isCorrect = locked && (
          result?.correctAnswer?.correctIndex === index
          || (result?.correct && chosen === index)
        );
        const isWrong = locked && chosen === index && !isCorrect;
        const isChosen = chosen === index && !isCorrect && !isWrong;
        const out = eliminated.has(index);
        return (
          <View
            key={`${index}-${option}`}
            style={twoColumns ? styles.optionHalf : styles.optionFull}
          >
            <Pressable
              disabled={locked || out}
              onPress={() => {
                play('submitTap');
                onSubmit({ index });
              }}
              style={({ pressed }) => [
                styles.option,
                styles.optionDew,
                isChosen && styles.optionSelected,
                isCorrect && styles.optionCorrect,
                isWrong && styles.optionWrong,
                out && styles.optionOut,
                pressed && !locked && !out && styles.optionPressed,
              ]}
              accessibilityRole="button"
            >
              {isCorrect ? <OptionBurstRays /> : null}
              <View style={[
                styles.letter,
                isChosen && { backgroundColor: '#DCFCE7', borderColor: '#4ADE80' },
                isCorrect && { backgroundColor: '#22C55E', borderColor: '#16A34A' },
                isWrong && { backgroundColor: '#EF4444', borderColor: brandScale[600] },
              ]}>
                <Text style={[
                  styles.letterText,
                  isChosen && { color: '#15803D' },
                  (isCorrect || isWrong) && { color: '#FFFFFF' },
                ]}>{String.fromCharCode(65 + index)}</Text>
              </View>
              <Text
                style={[
                  styles.optionText,
                  isChosen && { color: '#166534', fontWeight: '700' },
                  isCorrect && { color: '#14532D', fontWeight: '800' },
                  isWrong && { color: brandScale[800], fontWeight: '800' },
                  out && styles.optionTextOut,
                ]}
                maxFontSizeMultiplier={1.35}
              >
                {option}
              </Text>
              {isCorrect || isWrong ? (
                <View style={styles.optionMarkSlot}>
                  <Mark ok={Boolean(isCorrect)} />
                </View>
              ) : (
                <View style={styles.optionMarkPlaceholder} />
              )}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

// ── Đúng / Sai ───────────────────────────────────────────────────────────────
export function TrueFalseQuestion({ result, chosen, onSubmit, play }: {
  result: DpAnswerResult | null;
  chosen: boolean | null;
  onSubmit: (answer: DpAnswer) => void;
  play: (sound: GameSound) => void;
}) {
  const locked = Boolean(result);
  return (
    <View style={styles.row}>
      {[true, false].map((value) => {
        const isCorrect = locked && result?.correctAnswer.answerBool === value;
        const isWrong = locked && chosen === value && !isCorrect;
        return (
          <Pressable
            key={String(value)}
            disabled={locked}
            onPress={() => {
              play('submitTap');
              onSubmit({ value });
            }}
            style={({ pressed }) => [
              styles.tf,
              styles.tfDew,
              isCorrect && styles.chipOk,
              isWrong && styles.chipBad,
              pressed && !locked && styles.optionPressed,
            ]}
            accessibilityRole="button"
          >
            <View style={[styles.tfIcon, { backgroundColor: value ? '#22C55E' : '#EF4444' }]}>
              {value ? <Check size={26} color="#FFFFFF" strokeWidth={2} /> : <X size={26} color="#FFFFFF" strokeWidth={2} />}
            </View>
            <Text style={styles.tfText}>{value ? 'Đúng' : 'Sai'}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ── Sắp xếp ──────────────────────────────────────────────────────────────────
export function OrderQuestion({ question, reveal, result, play, onChange }: QuestionProps) {
  const locked = Boolean(result);
  const [list, setList] = useState<string[]>(() => question.items || []);
  const [selected, setSelected] = useState<string | null>(null);
  const lockedItem = reveal?.first || null;

  useEffect(() => {
    if (lockedItem) setList((prev) => [lockedItem, ...prev.filter((item) => item !== lockedItem)]);
  }, [lockedItem]);
  useEffect(() => { onChange({ items: list }); }, [list]); // eslint-disable-line react-hooks/exhaustive-deps

  const swap = (a: number, b: number) => {
    if (a === b || a < 0 || b < 0) return;
    setList((prev) => {
      if (lockedItem && (prev[a] === lockedItem || prev[b] === lockedItem)) return prev;
      const next = [...prev];
      [next[a], next[b]] = [next[b], next[a]];
      return next;
    });
  };

  return (
    <View style={styles.gap}>
      {list.map((item, index) => {
        const isLocked = item === lockedItem;
        const ok = locked && result?.correctAnswer.items?.[index] === item;
        return (
          <DropZone
            key={item}
            id={`order-${index}`}
            priority={2}
            disabled={locked}
            onPress={selected && selected !== item ? () => { swap(list.indexOf(selected), index); play('drop'); setSelected(null); } : undefined}
            style={styles.orderRow}
          >
            <View style={styles.orderNum}>
              <Text style={styles.orderNumText}>{index + 1}</Text>
            </View>
            <Draggable
              id={item}
              dragLabel={item}
              disabled={locked || isLocked}
              onPick={() => play('pick')}
              onDrop={(id, zone) => { swap(list.indexOf(id), Number(zone.replace('order-', ''))); play('drop'); setSelected(null); }}
              onTap={(id) => {
                if (selected && selected !== id) { swap(list.indexOf(selected), list.indexOf(id)); play('drop'); setSelected(null); } else {
                  play('tap');
                  setSelected(selected === id ? null : id);
                }
              }}
              style={styles.flex}
            >
              <View style={[styles.chip, styles.orderChip, selected === item && styles.chipSelected, isLocked && styles.chipLocked, locked && (ok ? styles.chipOk : styles.chipBad)]}>
                {isLocked ? <Lock size={14} color="#F59E0B" /> : <GripVertical size={16} color={locked ? (ok ? '#22C55E' : '#F87171') : '#4ADE80'} />}
                <Text style={[styles.chipText, styles.flex, locked && !ok && styles.chipTextBad]}>{item}</Text>
                {locked ? (
                  ok ? <Check size={16} color="#16A34A" strokeWidth={2} /> : <X size={16} color="#E11D48" strokeWidth={2} />
                ) : null}
              </View>
            </Draggable>
            {!locked ? (
              <View style={styles.orderArrowsCol}>
                <Pressable
                  disabled={index === 0 || isLocked || (lockedItem !== null && list[index - 1] === lockedItem)}
                  onPress={() => {
                    swap(index, index - 1);
                    play('drop');
                    setSelected(null);
                  }}
                  style={[
                    styles.orderArrowBtn,
                    (index === 0 || isLocked || (lockedItem !== null && list[index - 1] === lockedItem)) && styles.orderArrowBtnDisabled,
                  ]}
                  accessibilityRole="button"
                  hitSlop={{ top: 9, bottom: 2, left: 9, right: 9 }}
                  accessibilityLabel="Di chuyển lên"
                >
                  <ArrowUp size={14} color="#16A34A" strokeWidth={2} />
                </Pressable>
                <Pressable
                  disabled={index === list.length - 1 || isLocked}
                  onPress={() => {
                    swap(index, index + 1);
                    play('drop');
                    setSelected(null);
                  }}
                  style={[
                    styles.orderArrowBtn,
                    (index === list.length - 1 || isLocked) && styles.orderArrowBtnDisabled,
                  ]}
                  accessibilityRole="button"
                  hitSlop={{ top: 2, bottom: 9, left: 9, right: 9 }}
                  accessibilityLabel="Di chuyển xuống"
                >
                  <ArrowDown size={14} color="#16A34A" strokeWidth={2} />
                </Pressable>
              </View>
            ) : null}
          </DropZone>
        );
      })}
    </View>
  );
}

// ── Ghép cặp ─────────────────────────────────────────────────────────────────
export function MatchQuestion({ question, reveal, result, play, onChange }: QuestionProps) {
  const lefts = question.lefts || [];
  const [assign, setAssign] = useState<Array<string | null>>(() => lefts.map(() => null));
  const [selected, setSelected] = useState<string | null>(null);
  const locked = Boolean(result);
  const lockedIndex = reveal?.pair ? lefts.indexOf(reveal.pair.left) : -1;

  useEffect(() => {
    if (lockedIndex < 0 || !reveal?.pair) return;
    const right = reveal.pair.right;
    setAssign((prev) => prev.map((value, index) => (index === lockedIndex ? right : value === right ? null : value)));
  }, [lockedIndex, reveal?.pair]);
  useEffect(() => {
    onChange(assign.every(Boolean) ? { pairs: lefts.map((left, index) => ({ left, right: assign[index] as string })) } : null);
  }, [assign]); // eslint-disable-line react-hooks/exhaustive-deps

  const place = (right: string, slot: number) => {
    if (slot === lockedIndex) return;
    setAssign((prev) => prev.map((value, index) => (index === slot ? right : value === right ? null : value)));
  };
  const correct = new Map((result?.correctAnswer.pairs || []).map((pair) => [pair.left, pair.right]));
  const bank = (question.rights || []).filter((right) => !assign.includes(right));
  const { draggingId } = useDragState();

  return (
    <View style={styles.gapLg}>
      <View style={styles.gap}>
        {lefts.map((left, index) => {
          const value = assign[index];
          const ok = locked && correct.get(left) === value;
          const inviteTap = Boolean(!locked && index !== lockedIndex && selected && !draggingId && !value);
          return (
            <DropZone
              key={left}
              id={`match-${index}`}
              priority={2}
              disabled={locked || index === lockedIndex}
              onPress={() => {
                if (selected) { place(selected, index); play('drop'); setSelected(null); } else if (value) {
                  play('tap');
                  setAssign((prev) => prev.map((v, i) => (i === index ? null : v)));
                }
              }}
              style={styles.matchRowDrop}
              activeStyle={styles.matchRowDropActive}
            >
              <View style={styles.matchLeft}><Text style={styles.matchLeftText}>{left}</Text></View>
              <View style={styles.flex}>
                <View
                  style={[
                    styles.slot,
                    inviteTap && styles.slotInvite,
                    value ? styles.slotFilled : null,
                    index === lockedIndex && styles.chipLocked,
                    locked && (ok ? styles.chipOk : styles.chipBad),
                  ]}
                >
                  {index === lockedIndex ? <Lock size={14} color="#F59E0B" /> : null}
                  {value && !locked && index !== lockedIndex ? (
                    <Draggable
                      id={value}
                      dragLabel={value}
                      onPick={() => play('pick')}
                      onDrop={(id, zone) => {
                        if (zone === 'match-bank') {
                          setAssign((prev) => prev.map((v, i) => (i === index ? null : v)));
                        } else if (zone.startsWith('match-')) {
                          const targetIdx = Number(zone.replace('match-', ''));
                          if (Number.isFinite(targetIdx) && targetIdx !== index && targetIdx !== lockedIndex) {
                            setAssign((prev) => {
                              const next = [...prev];
                              const displaced = next[targetIdx];
                              next[targetIdx] = id;
                              next[index] = displaced || null;
                              return next;
                            });
                          }
                        }
                        play('drop');
                        setSelected(null);
                      }}
                      onDropOutside={() => {
                        setAssign((prev) => prev.map((v, i) => (i === index ? null : v)));
                        play('tap');
                      }}
                      onTap={() => {
                        if (selected) {
                          place(selected, index);
                          play('drop');
                          setSelected(null);
                        } else {
                          play('tap');
                          setAssign((prev) => prev.map((v, i) => (i === index ? null : v)));
                        }
                      }}
                      style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}
                    >
                      <GripVertical size={14} color="#0EA5E9" />
                      <Text style={[styles.slotText, styles.slotTextFilled]}>{value}</Text>
                      <X size={14} color="#0284C7" strokeWidth={2} />
                    </Draggable>
                  ) : (
                    <Text style={[styles.slotText, inviteTap && styles.slotTextInvite, value ? styles.slotTextFilled : null]}>
                      {value || (inviteTap ? 'Chạm để ghép vào đây' : 'Thả thẻ vào đây')}
                    </Text>
                  )}
                  {locked ? <Mark ok={ok} /> : null}
                </View>
              </View>
            </DropZone>
          );
        })}
      </View>
      {!locked ? (
        <View style={{ gap: 6 }}>
          {bank.length ? (
            <Text style={[styles.bankHintText, selected ? styles.bankHintTextActive : null]}>
              {selected
                ? `Đang chọn "${selected}" — chạm vào hàng tương ứng để ghép`
                : 'Kéo thẻ hoặc chạm chọn thẻ rồi chạm vào hàng tương ứng'}
            </Text>
          ) : null}
          <DropZone id="match-bank" priority={0} disabled={locked} style={styles.bank}>
            {bank.length ? bank.map((right) => (
              <Draggable
                key={right}
                id={right}
                dragLabel={right}
                onPick={() => play('pick')}
                onDrop={(id, zone) => {
                  if (zone.startsWith('match-') && zone !== 'match-bank') {
                    place(id, Number(zone.replace('match-', '')));
                    play('drop');
                    setSelected(null);
                  }
                }}
                onTap={(id) => { play('tap'); triggerDewHaptic('tap'); setSelected(selected === id ? null : id); }}
              >
                <Chip label={right} selected={selected === right} />
              </Draggable>
            )) : <Text style={styles.bankDone}>Đã ghép hết - kéo thẻ ra ngoài hoặc bấm Kiểm tra nhé!</Text>}
          </DropZone>
        </View>
      ) : null}
    </View>
  );
}

// ── Điền vào chỗ trống ───────────────────────────────────────────────────────
export function FillQuestion({ question, reveal, result, play, onChange }: QuestionProps) {
  const locked = Boolean(result);
  const segments = question.segments || [];
  const bankWords = question.bank || [];
  const blankCount = segments.filter((s) => s.blank !== undefined).length;
  const [blanks, setBlanks] = useState<Array<number | null>>(() => Array(blankCount).fill(null));
  const [selected, setSelected] = useState<number | null>(null);
  const lockedBlank = reveal?.blank || null;

  useEffect(() => {
    if (!lockedBlank) return;
    const chip = bankWords.findIndex((word) => word === lockedBlank.word);
    if (chip < 0) return;
    setBlanks((prev) => prev.map((value, index) => (index === lockedBlank.index ? chip : value === chip ? null : value)));
  }, [lockedBlank?.index, lockedBlank?.word]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    onChange(blanks.every((b) => b !== null) ? { blanks: blanks.map((i) => bankWords[i as number]) } : null);
  }, [blanks]); // eslint-disable-line react-hooks/exhaustive-deps

  const place = (chip: number, slot: number) => {
    if (lockedBlank && slot === lockedBlank.index) return;
    setBlanks((prev) => prev.map((value, index) => (index === slot ? chip : value === chip ? null : value)));
  };
  const answers = result?.correctAnswer.answers || [];

  return (
    <View style={styles.gapLg}>
      <View style={styles.fillText}>
        {segments.map((segment, index) => {
          if (segment.blank === undefined) {
            return segment.text?.split(/(\s+)/).filter(Boolean).map((word, wi) => (
              <Text key={`${index}-${wi}`} style={styles.fillWord}>{word}</Text>
            ));
          }
          const slot = segment.blank;
          const chip = blanks[slot];
          const word = chip === null ? '' : bankWords[chip];
          const isLocked = lockedBlank?.index === slot;
          const ok = locked && norm(answers[slot] || '') === norm(word);
          return (
            <DropZone
              key={index}
              id={`fill-${slot}`}
              priority={2}
              disabled={locked || isLocked}
              onPress={() => {
                if (selected !== null) { place(selected, slot); play('drop'); setSelected(null); } else if (chip !== null) {
                  play('tap');
                  setBlanks((prev) => prev.map((v, i) => (i === slot ? null : v)));
                }
              }}
              style={[
                styles.blank,
                selected !== null && chip === null && !locked && !isLocked && styles.blankInvite,
                chip !== null && styles.blankFilled,
                isLocked && styles.chipLocked,
                locked && (ok ? styles.blankOk : styles.blankBad),
              ]}
            >
              {chip !== null && !locked && !isLocked ? (
                <Draggable
                  id={String(chip)}
                  dragLabel={word}
                  onPick={() => play('pick')}
                  onDrop={(id, zone) => {
                    if (zone === 'fill-bank') {
                      setBlanks((prev) => prev.map((v, i) => (i === slot ? null : v)));
                    } else if (zone.startsWith('fill-')) {
                      const targetSlot = Number(zone.replace('fill-', ''));
                      if (Number.isFinite(targetSlot) && targetSlot !== slot && !(lockedBlank && targetSlot === lockedBlank.index)) {
                        setBlanks((prev) => {
                          const next = [...prev];
                          const displaced = next[targetSlot];
                          next[targetSlot] = Number(id);
                          next[slot] = displaced ?? null;
                          return next;
                        });
                      }
                    }
                    play('drop');
                    setSelected(null);
                  }}
                  onDropOutside={() => {
                    setBlanks((prev) => prev.map((v, i) => (i === slot ? null : v)));
                    play('tap');
                  }}
                  onTap={() => {
                    if (selected !== null) {
                      place(selected, slot);
                      play('drop');
                      setSelected(null);
                    } else {
                      play('tap');
                      setBlanks((prev) => prev.map((v, i) => (i === slot ? null : v)));
                    }
                  }}
                >
                  <Text style={styles.blankText}>{word}</Text>
                </Draggable>
              ) : (
                <Text
                  style={[
                    styles.blankText,
                    !word && styles.blankPlaceholder,
                    locked && !ok && styles.blankTextBad,
                  ]}
                >
                  {word || '···'}
                </Text>
              )}
              {locked && ok ? <Check size={14} color="#16A34A" strokeWidth={2} /> : null}
              {locked && !ok ? <Text style={styles.blankFix}>{`(${answers[slot]})`}</Text> : null}
            </DropZone>
          );
        })}
      </View>
      {!locked ? (
        <View style={{ gap: 6 }}>
          {bankWords.some((_, i) => !blanks.includes(i)) ? (
            <Text style={[styles.bankHintText, selected !== null ? styles.bankHintTextActive : null]}>
              {selected !== null
                ? `Đang chọn "${bankWords[selected]}" — chạm vào chỗ trống để điền`
                : 'Kéo từ vào chỗ trống hoặc chạm chọn từ rồi chạm chỗ trống'}
            </Text>
          ) : null}
          <DropZone id="fill-bank" priority={0} disabled={locked} style={styles.bank}>
            {bankWords.map((word, index) => (blanks.includes(index) ? null : (
              <Draggable
                key={`${word}-${index}`}
                id={String(index)}
                dragLabel={word}
                onPick={() => play('pick')}
                onDrop={(id, zone) => {
                  if (zone.startsWith('fill-') && zone !== 'fill-bank') {
                    place(Number(id), Number(zone.replace('fill-', '')));
                    play('drop');
                    setSelected(null);
                  }
                }}
                onTap={(id) => { play('tap'); triggerDewHaptic('tap'); setSelected(selected === Number(id) ? null : Number(id)); }}
              >
                <Chip label={word} selected={selected === index} />
              </Draggable>
            )))}
          </DropZone>
        </View>
      ) : null}
    </View>
  );
}

// ── Phân loại ────────────────────────────────────────────────────────────────
const BIN_TONES = ['#0EA5E9', '#9333EA', '#F97316', '#22C55E'];
const BIN_GRADIENTS: Array<readonly [string, string]> = [
  ['#38BDF8', '#0284C7'],
  ['#C084FC', '#7E22CE'],
  ['#FB923C', '#EA580C'],
  ['#4ADE80', '#16A34A'],
];

export function SortQuestion({ question, reveal, result, play, onChange }: QuestionProps) {
  const groups = question.groups || [];
  const items = question.items || [];
  const [placed, setPlaced] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const { activeZoneId, draggingId } = useDragState();
  const locked = Boolean(result);
  const lockedItem = reveal?.item || null;

  useEffect(() => {
    if (lockedItem) setPlaced((prev) => ({ ...prev, [lockedItem.name]: lockedItem.group }));
  }, [lockedItem?.name, lockedItem?.group]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    onChange(
      items.every((item) => placed[item])
        ? {
          placements: placed,
          entries: Object.entries(placed).map(([item, group]) => ({ item, group })),
        }
        : null,
    );
  }, [placed]); // eslint-disable-line react-hooks/exhaustive-deps

  const place = (item: string, group: string) => {
    if (lockedItem?.name === item) return;
    setPlaced((prev) => ({ ...prev, [item]: group }));
  };
  const expected = useMemo(() => {
    const map = new Map<string, string>();
    (result?.correctAnswer.groups || []).forEach((group) => group.items.forEach((item) => map.set(item, group.name)));
    return map;
  }, [result]);
  const bank = items.filter((item) => !placed[item]);

  return (
    <View style={styles.gapLg}>
      <View style={styles.bins}>
        {groups.map((group, groupIndex) => {
          const tone = BIN_TONES[groupIndex % BIN_TONES.length];
          const grad = BIN_GRADIENTS[groupIndex % BIN_GRADIENTS.length];
          const zoneId = `sort-${groupIndex}`;
          const isHoveringThisBin = !locked && activeZoneId === zoneId;
          const isTapInvite = Boolean(!locked && selected && !draggingId);
          return (
            <View key={group} style={styles.binWrap}>
              <DropZone
                id={zoneId}
                priority={2}
                disabled={locked}
                onPress={selected ? () => { place(selected, group); play('drop'); setSelected(null); } : undefined}
                style={[
                  styles.bin,
                  { borderColor: `${tone}66` },
                  isTapInvite && { borderColor: tone, backgroundColor: `${tone}08`, borderStyle: 'dashed', borderWidth: 2 },
                ]}
                activeStyle={{
                  borderColor: tone,
                  borderStyle: 'solid',
                  borderWidth: 2.5,
                  backgroundColor: `${tone}16`,
                  borderRadius: 20,
                  shadowColor: tone,
                  shadowOffset: { width: 0, height: 6 },
                  shadowOpacity: 0.24,
                  shadowRadius: 14,
                  elevation: 4,
                }}
              >
                <View style={styles.binHeaderPill}>
                  <DewGradientFill colors={grad} direction="vertical" borderRadius={999} />
                  <View pointerEvents="none" style={styles.binHeaderGloss} />
                  <Text style={styles.binTitle}>
                    {isHoveringThisBin ? `Thả vào ${group}` : group}
                  </Text>
                </View>
                <View style={styles.binItems}>
                  {items.filter((item) => placed[item] === group).map((item) => {
                    const isLocked = lockedItem?.name === item;
                    const ok = locked && expected.get(item) === group;
                    return (
                      <Draggable
                        key={item}
                        id={item}
                        dragLabel={item}
                        disabled={locked || isLocked}
                        onPick={() => play('pick')}
                        onDrop={(id, zone) => {
                          if (zone === 'sort-bank') {
                            setPlaced((prev) => {
                              const next = { ...prev };
                              delete next[id];
                              return next;
                            });
                          } else if (zone.startsWith('sort-')) {
                            const targetGroup = groups[Number(zone.replace('sort-', ''))];
                            if (targetGroup) place(id, targetGroup);
                          }
                          play('drop');
                          setSelected(null);
                        }}
                        onDropOutside={(id) => {
                          setPlaced((prev) => {
                            const next = { ...prev };
                            delete next[id];
                            return next;
                          });
                          play('tap');
                        }}
                        onTap={(id) => {
                          play('tap');
                          setPlaced((prev) => {
                            const next = { ...prev };
                            delete next[id];
                            return next;
                          });
                        }}
                        style={{ maxWidth: '100%' }}
                      >
                        <Chip
                          label={item}
                          locked={isLocked}
                          removable={!locked}
                          compact
                          tone={tone}
                          state={locked ? (ok ? 'ok' : 'bad') : undefined}
                        />
                      </Draggable>
                    );
                  })}
                </View>
                {isTapInvite ? (
                  <View pointerEvents="none" style={[styles.binTapInvitePill, { borderColor: `${tone}88`, backgroundColor: `${tone}12` }]}>
                    <Text numberOfLines={1} style={[styles.binTapInviteText, { color: tone }]}>
                      Chạm để xếp vào đây
                    </Text>
                  </View>
                ) : null}
              </DropZone>
            </View>
          );
        })}
      </View>
      {!locked ? (
        <View style={{ gap: 6 }}>
          {bank.length ? (
            <Text style={[styles.bankHintText, selected ? styles.bankHintTextActive : null]}>
              {selected
                ? `Đang chọn "${selected}" — chạm vào ô nhóm ở trên để bỏ vào`
                : 'Kéo thẻ vào ô hoặc chạm thẻ rồi chạm ô nhóm'}
            </Text>
          ) : null}
          <DropZone id="sort-bank" priority={0} disabled={locked} style={styles.bank}>
            {bank.length ? bank.map((item) => (
              <Draggable
                key={item}
                id={item}
                dragLabel={item}
                onPick={() => play('pick')}
                onDrop={(id, zone) => {
                  if (zone.startsWith('sort-') && zone !== 'sort-bank') {
                    const targetGroup = groups[Number(zone.replace('sort-', ''))];
                    if (targetGroup) {
                      place(id, targetGroup);
                      play('drop');
                      setSelected(null);
                    }
                  }
                }}
                onTap={(id) => { play('tap'); triggerDewHaptic('tap'); setSelected(selected === id ? null : id); }}
              >
                <Chip label={item} selected={selected === item} />
              </Draggable>
            )) : <Text style={styles.bankDone}>Đã phân loại hết - kéo thẻ ra ngoài hoặc bấm Kiểm tra nhé!</Text>}
          </DropZone>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  gap: { gap: 10 },
  mcqList: { gap: 10, width: '100%' },
  gapLg: { gap: 14 },
  row: { flexDirection: 'row', gap: 10 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 14,
    borderWidth: 1.5, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF',
  },
  chipSelected: { borderColor: '#38BDF8', backgroundColor: '#F0F9FF' },
  chipLocked: { borderColor: '#FCD34D', backgroundColor: '#FFFBEB' },
  chipOk: { borderColor: '#4ADE80', backgroundColor: '#F0FDF4' },
  chipBad: { borderColor: '#FCA5A5', backgroundColor: '#FEF2F2' },
  chipText: { color: '#1E293B', fontSize: 14, fontWeight: '800' },
  chipTextSelected: { color: '#075985' },
  mcqGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between' },
  optionFull: { width: '100%' },
  option: {
    position: 'relative',
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    minHeight: 44,
    borderBottomWidth: 2,
    borderBottomColor: '#CBD5E1',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  optionPressed: { opacity: 0.92, transform: [{ translateY: 1 }] },
  optionDew: {
    borderRadius: 20,
    borderWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.96)',
    borderBottomColor: 'rgba(255, 255, 255, 0.96)',
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    ...dewShadows.card,
  },
  optionSelected: { borderColor: '#4ADE80', backgroundColor: '#F0FDF4', borderBottomColor: '#22C55E' },
  optionCorrect: { borderColor: '#22C55E', backgroundColor: '#F0FDF4', borderBottomColor: '#4ADE80' },
  optionWrong: { borderColor: '#F87171', backgroundColor: '#FEF2F2', borderBottomColor: '#FCA5A5' },
  optionBurstRays: { position: 'absolute', left: -8, top: -10, zIndex: 5 },
  optionHalf: { width: '48.5%', maxWidth: '48.5%', minWidth: 180, flexGrow: 1 },
  optionOut: { opacity: 0.45, backgroundColor: '#F8FAFC' },
  optionText: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    color: '#1E293B',
    fontSize: 13.5,
    fontWeight: '700',
    lineHeight: 19,
    textAlign: 'left',
  },
  optionMarkSlot: { flexShrink: 0, width: 28, alignItems: 'center', justifyContent: 'center' },
  optionMarkPlaceholder: { flexShrink: 0, width: 28 },
  optionTextOut: { textDecorationLine: 'line-through', color: '#64748B' },
  letter: {
    flexShrink: 0,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
  },
  letterText: { color: '#475569', fontSize: 14, fontWeight: '900' },
  tf: {
    flex: 1, alignItems: 'center', gap: 6, paddingVertical: 13, borderRadius: 14, borderWidth: 1.5,
    borderColor: '#E2E8F0', backgroundColor: '#FFFFFF',
  },
  tfDew: {
    borderRadius: 16,
    borderColor: 'rgba(255, 255, 255, 0.96)',
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    ...dewShadows.card,
  },
  tfIcon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFFFFF', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.15, shadowRadius: 3, elevation: 3 },
  tfText: { color: '#0F172A', fontSize: 15.5, fontWeight: '900' },
  orderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 2, borderRadius: 18 },
  orderNum: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0EA5E9',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
    shadowColor: '#0284C7',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.24,
    shadowRadius: 6,
    elevation: 3,
  },
  orderNumText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '900' },
  orderChip: { flex: 1, borderRadius: 18 },
  orderArrowsCol: { flexDirection: 'column', gap: 4, flexShrink: 0 },
  orderArrowBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#DCFCE7',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  orderArrowBtnDisabled: { opacity: 0.32 },
  chipPill: {
    borderRadius: 999,
    borderColor: '#BBF7D0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    maxWidth: '100%',
  },
  chipPillCompact: {
    borderRadius: 18,
    paddingHorizontal: 10,
    paddingVertical: 6,
    maxWidth: '100%',
  },
  chipPillText: { color: '#15803D', fontWeight: '800', flexShrink: 1 },
  chipPillCompactText: { fontSize: 12.5, lineHeight: 16, flexShrink: 1 },
  chipTextBad: { color: '#9F1239' },
  matchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  matchRowDrop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 3,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  matchRowDropActive: {
    borderColor: '#0EA5E9',
    backgroundColor: 'rgba(14, 165, 233, 0.1)',
    borderStyle: 'dashed',
    borderRadius: 16,
  },
  matchLeft: { width: '38%', paddingHorizontal: 12, paddingVertical: 12, borderRadius: 14, backgroundColor: '#0284C7', borderWidth: 1.5, borderColor: '#0369A1' },
  matchLeftText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  slot: {
    flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 46, paddingHorizontal: 12, borderRadius: 14,
    borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#CBD5E1', backgroundColor: '#F8FAFC',
  },
  slotInvite: { borderColor: '#0EA5E9', backgroundColor: '#F0F9FF' },
  slotFilled: { borderStyle: 'solid', borderColor: '#38BDF8', backgroundColor: '#F0F9FF' },
  slotText: { flex: 1, color: '#64748B', fontSize: 14, fontWeight: '700' },
  slotTextInvite: { color: '#0369A1', fontWeight: '800' },
  slotTextFilled: { color: '#075985', fontWeight: '900' },
  bankHintText: { fontSize: 11.5, fontWeight: '700', color: '#64748B', paddingHorizontal: 4 },
  bankHintTextActive: { color: '#0369A1', fontWeight: '800' },
  bank: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, minHeight: 54, padding: 12, borderRadius: 18, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0' },
  bankDone: { color: '#64748B', fontSize: 13, fontWeight: '700', padding: 6 },
  fillText: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', rowGap: 10, padding: 14, borderRadius: 18, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
  fillWord: { color: '#0F172A', fontSize: 15.5, fontWeight: '700' },
  blank: {
    minWidth: 92, minHeight: 36, marginHorizontal: 4, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5,
    borderStyle: 'dashed', borderColor: '#86EFAC', backgroundColor: '#F0FDF4', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 5,
  },
  blankInvite: { borderColor: '#0EA5E9', backgroundColor: '#F0F9FF' },
  blankFilled: { borderStyle: 'solid', borderColor: '#4ADE80', backgroundColor: '#F0FDF4' },
  blankOk: { borderStyle: 'solid', borderColor: '#22C55E', backgroundColor: '#F0FDF4' },
  blankBad: { borderStyle: 'solid', borderColor: '#FDA4AF', backgroundColor: '#FFF1F2' },
  blankText: { color: '#15803D', fontSize: 14.5, fontWeight: '800' },
  blankPlaceholder: { color: '#86EFAC', letterSpacing: 2 },
  blankTextBad: { color: '#BE123C' },
  blankFix: { color: '#15803D', fontSize: 12, fontWeight: '800' },
  bins: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  binWrap: { flexGrow: 1, flexBasis: '45%', minWidth: 0, maxWidth: '48.2%' },
  bin: { position: 'relative', minHeight: 140, padding: 10, paddingBottom: 30, borderRadius: 20, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#CBD5E1', backgroundColor: '#FFFFFF', gap: 8, width: '100%' },
  binHeaderPill: { position: 'relative', borderRadius: 999, paddingVertical: 8, paddingHorizontal: 10, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  binHeaderGloss: { position: 'absolute', top: 2, left: 10, right: 10, height: '42%', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.28)' },
  binTitle: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '900', textAlign: 'center', lineHeight: 16, zIndex: 1 },
  binItems: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, width: '100%' },
  binTapInvitePill: {
    position: 'absolute',
    left: 8,
    right: 8,
    bottom: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderStyle: 'dashed',
    paddingHorizontal: 8,
    paddingVertical: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  binTapInviteText: { fontSize: 10.5, fontWeight: '800', textAlign: 'center' },
});
