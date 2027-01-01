import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Zap } from 'lucide-react';
import { gameSounds } from '../../../utils/sound';
import { prefersReducedMotion } from '../../../utils/motionPreference';
import {
  COMBO_RAYS,
  comboParticles,
  comboScaleStops,
  comboTier,
  comboTimeline,
} from '../../../../../shared/dailyPractice/comboCelebration.mjs';
import './comboCelebration.css';

const SHAKE = [0, 9, -8, 6, -4, 2, 0];

/** Chạy mọi lớp trên cùng một trục thời gian; trạng thái đứng yên trong CSS chính là khung hình cuối. */
function playCombo(root, combo) {
  const { ticks, hit, end } = comboTimeline(combo);
  const run = (selector, frames, delayOf = () => 0) => root.querySelectorAll(selector).forEach((el, i) => {
    const list = typeof frames === 'function' ? frames(el, i) : frames;
    el.animate(
      list.map(([at, style, easing]) => ({ ...style, offset: Math.min(1, (at + delayOf(i)) / end), ...(easing ? { easing } : {}) })),
      { duration: end, fill: 'both' },
    );
  });
  const scale = comboScaleStops(combo);
  run('[data-combo="emblem"]', scale.at.map((at, i) => [at, { transform: `scale(${scale.value[i]})` }, 'ease-out']));
  run('[data-combo="stage"]', [
    [0, { transform: 'none' }],
    ...SHAKE.map((x, i) => [hit + i * 40, { transform: `translate(${x}px, ${-x / 2}px)` }]),
    [end, { transform: 'none' }],
  ]);
  run('[data-combo="rays"]', [
    [0, { opacity: 0, transform: 'scale(.4) rotate(0deg)' }],
    [hit - 40, { opacity: 0, transform: 'scale(.4) rotate(0deg)' }, 'ease-out'],
    [hit + 240, { opacity: 1, transform: 'scale(1) rotate(14deg)' }],
    [end, { opacity: 1, transform: 'scale(1) rotate(60deg)' }],
  ]);
  run('[data-combo="ring"]', (_, i) => [
    [0, { opacity: 0, transform: 'scale(.5)' }],
    [hit + i * 100, { opacity: 0, transform: 'scale(.5)' }],
    [hit + i * 100 + 20, { opacity: 0.9, transform: 'scale(.6)' }, 'ease-out'],
    [hit + i * 100 + 460, { opacity: 0, transform: 'scale(2.3)' }],
    [end, { opacity: 0, transform: 'scale(2.3)' }],
  ]);
  const particles = comboParticles(combo);
  run('[data-combo="spark"]', (_, i) => {
    const { x, y } = particles[i];
    return [
      [0, { opacity: 0, transform: 'translate(0,0) scale(.4)' }],
      [hit - 10, { opacity: 0, transform: 'translate(0,0) scale(.4)' }],
      [hit + 20, { opacity: 1, transform: `translate(${x * 0.3}px,${y * 0.3}px) scale(1.2)` }, 'cubic-bezier(.1,.7,.3,1)'],
      [hit + 420, { opacity: 1, transform: `translate(${x}px,${y}px) scale(.9)` }],
      [hit + 720, { opacity: 0, transform: `translate(${x * 1.08}px,${y * 1.08 + 26}px) scale(.2)` }],
      [end, { opacity: 0, transform: `translate(${x * 1.08}px,${y * 1.08 + 26}px) scale(.2)` }],
    ];
  });
  run('[data-combo="dot"]', (_, i) => [
    [0, { transform: 'scale(0)' }],
    [ticks[i] - 15, { transform: 'scale(0)' }],
    [ticks[i] + 30, { transform: 'scale(1.5)' }],
    [ticks[i] + 110, { transform: 'scale(1)' }],
    [end, { transform: 'scale(1)' }],
  ]);
  run('[data-combo="text"]', (_, i) => [
    [0, { opacity: 0, transform: 'translateY(18px) scale(.92)' }],
    [hit + 40 + i * 70, { opacity: 0, transform: 'translateY(18px) scale(.92)' }, 'cubic-bezier(.2,.9,.3,1.4)'],
    [hit + 280 + i * 70, { opacity: 1, transform: 'none' }],
    [end, { opacity: 1, transform: 'none' }],
  ]);
}

/** Mốc đúng liên tiếp ×3 / ×5 / ×10: đếm nhịp, bung biểu tượng, rung khớp nhịp. Chạm để bỏ qua. */
export default function ComboCelebrationOverlay({ combo = 3, bonusXp = 0, onDone }) {
  const look = comboTier(combo);
  const { tier, shine } = look;
  const particles = useMemo(() => comboParticles(tier), [tier]);
  const [count, setCount] = useState(() => (prefersReducedMotion() ? tier : 1));
  const [exiting, setExiting] = useState(false);
  const rootRef = useRef(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useLayoutEffect(() => {
    if (!prefersReducedMotion() && typeof Element.prototype.animate === 'function') playCombo(rootRef.current, tier);
  }, [tier]);

  useEffect(() => {
    const { ticks, hit, end, displayMs } = comboTimeline(tier);
    const reduced = prefersReducedMotion();
    setExiting(false);
    setCount(reduced ? tier : 1);
    const timers = [
      ...(reduced ? [] : ticks.map((at, i) => window.setTimeout(() => setCount(i + 1), at))),
      window.setTimeout(() => gameSounds.lightningCombo(), reduced ? 0 : hit - 60),
      window.setTimeout(() => setExiting(true), end),
      window.setTimeout(() => onDoneRef.current?.(), displayMs),
    ];
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [tier]);

  return createPortal(
    <div
      ref={rootRef}
      className={`dp-combo-overlay${exiting ? ' dp-combo-overlay--exit' : ''}`}
      style={{ '--combo-main': look.main, '--combo-ray': look.ray, '--combo-edge': look.edge }}
      role="status"
      aria-label={`Combo ${tier} câu đúng liên tiếp`}
      onClick={() => onDoneRef.current?.()}
    >
      <div className="dp-combo-dim" aria-hidden="true" />
      <div className="dp-combo-stage" data-combo="stage" aria-hidden="true">
        <div className="dp-combo-burst">
          <svg className="dp-combo-rays" data-combo="rays" viewBox="0 0 400 400"><path d={COMBO_RAYS} fill={look.ray} /></svg>
          <span className="dp-combo-ring" data-combo="ring" />
          <span className="dp-combo-ring" data-combo="ring" />
          {particles.map((spark, i) => (
            <span
              key={i}
              className="dp-combo-spark"
              data-combo="spark"
              style={{ width: spark.size, height: spark.size, margin: -spark.size / 2, background: spark.color }}
            />
          ))}
          <div className="dp-combo-emblem" data-combo="emblem">
            <svg viewBox="-10 -6 220 232">
              <path d={look.shape} fill={look.edge} stroke="#FFFFFF" strokeWidth="16" strokeLinejoin="round" transform="translate(0 6)" />
              <path d={look.shape} fill={look.main} />
              <path d={look.core} fill={look.coreColor} />
              <ellipse cx={shine.cx} cy={shine.cy} rx={shine.rx} ry={shine.ry} fill="#FFFFFF" opacity=".6" transform={`rotate(${shine.tilt} ${shine.cx} ${shine.cy})`} />
            </svg>
            <span className={`dp-combo-number${count >= 10 ? ' dp-combo-number--wide' : ''}`}>×{count}</span>
          </div>
        </div>
        <div className="dp-combo-dots">
          {Array.from({ length: tier }, (_, i) => <span key={i}><i data-combo="dot" /></span>)}
        </div>
        <p className="dp-combo-title" data-combo="text">{look.title}</p>
        <p className="dp-combo-message" data-combo="text">{look.message}</p>
        {bonusXp > 0 ? (
          <span className="dp-combo-pill" data-combo="text">
            <Zap size={14} aria-hidden="true" />
            +{bonusXp} XP Combo!
          </span>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
