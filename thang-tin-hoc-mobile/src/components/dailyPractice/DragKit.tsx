import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { GripVertical } from 'lucide-react-native';
import { triggerDewHaptic } from '../../utils/dewHaptics';

type ViewType = React.ComponentRef<typeof View>;
type Rect = { x: number; y: number; w: number; h: number };
type ZoneEntry = {
  ref: React.RefObject<ViewType | null>;
  rect?: Rect;
  priority: number;
  disabled: boolean;
};

type DragCtx = {
  register: (id: string, ref: React.RefObject<ViewType | null>, priority: number, disabled: boolean) => () => void;
  measureZone: (id: string) => void;
  measureAll: () => void;
  findZone: (x: number, y: number, options?: { ghostOffsetY?: number }) => string | null;
  setDragging: (dragging: boolean, id?: string | null) => void;
  setScrollLock: (locked: boolean) => void;
  startGhost: (id: string, label: string, pageX: number, pageY: number) => void;
  moveGhost: (pageX: number, pageY: number) => void;
  stopGhost: () => void;
  activeZoneId: string | null;
  getActiveZoneId: () => string | null;
  setActiveZoneId: (id: string | null) => void;
  draggingId: string | null;
};

const Ctx = createContext<DragCtx | null>(null);
const SNAP_PADDING = 14;
const NATIVE_GHOST_OFFSET_Y = 28;
const USE_NATIVE_DRIVER = Platform.OS !== 'web';

export function useDragState() {
  const ctx = useContext(Ctx);
  return {
    activeZoneId: ctx?.activeZoneId ?? null,
    draggingId: ctx?.draggingId ?? null,
  };
}

function readPointerCoords(
  evt: { nativeEvent?: Record<string, unknown> } | null | undefined,
  g: { moveX: number; moveY: number; x0: number; y0: number; dx: number; dy: number },
): { x: number; y: number } {
  const ne = evt?.nativeEvent as {
    clientX?: number;
    clientY?: number;
    pageX?: number;
    pageY?: number;
    touches?: Array<{ clientX?: number; clientY?: number; pageX?: number; pageY?: number }>;
    changedTouches?: Array<{ clientX?: number; clientY?: number; pageX?: number; pageY?: number }>;
  } | undefined;
  const touch = ne?.changedTouches?.[0] || ne?.touches?.[0];

  if (Platform.OS === 'web') {
    if (typeof touch?.clientX === 'number' && typeof touch?.clientY === 'number') {
      return { x: touch.clientX, y: touch.clientY };
    }
    if (typeof ne?.clientX === 'number' && typeof ne?.clientY === 'number') {
      return { x: ne.clientX, y: ne.clientY };
    }
    const sx = typeof window !== 'undefined' ? (window.scrollX || 0) : 0;
    const sy = typeof window !== 'undefined' ? (window.scrollY || 0) : 0;
    if (typeof ne?.pageX === 'number' && typeof ne?.pageY === 'number') {
      return { x: ne.pageX - sx, y: ne.pageY - sy };
    }
    const px = g.moveX || (g.x0 + g.dx);
    const py = g.moveY || (g.y0 + g.dy);
    return { x: px - sx, y: py - sy };
  }

  if (typeof touch?.pageX === 'number' && typeof touch?.pageY === 'number' && (touch.pageX !== 0 || touch.pageY !== 0)) {
    return { x: touch.pageX, y: touch.pageY };
  }
  if (typeof ne?.pageX === 'number' && typeof ne?.pageY === 'number' && (ne.pageX !== 0 || ne.pageY !== 0)) {
    return { x: ne.pageX, y: ne.pageY };
  }
  return { x: g.moveX || (g.x0 + g.dx), y: g.moveY || (g.y0 + g.dy) };
}

function measureNode(
  node: ViewType | null,
  onRect: (rect: Rect) => void,
) {
  if (!node) return;
  const measurable = node as unknown as {
    getBoundingClientRect?: () => DOMRect;
    measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void;
  };
  if (Platform.OS === 'web' && typeof measurable.getBoundingClientRect === 'function') {
    const r = measurable.getBoundingClientRect();
    onRect({ x: r.left, y: r.top, w: r.width, h: r.height });
    return;
  }
  measurable.measureInWindow?.((x, y, w, h) => {
    if (Number.isFinite(x) && Number.isFinite(y) && w > 0 && h > 0) {
      onRect({ x, y, w, h });
    }
  });
}

function distanceToCenterSq(px: number, py: number, rect: Rect) {
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy;
}

function pickBestZone(
  candidates: Array<[string, ZoneEntry]>,
  px: number,
  py: number,
  padding = 0,
): string | null {
  let bestId: string | null = null;
  let bestPriority = -Infinity;
  let bestDist = Infinity;

  for (const [id, zone] of candidates) {
    const r = zone.rect;
    if (!r) continue;
    const hit = px >= r.x - padding && px <= r.x + r.w + padding && py >= r.y - padding && py <= r.y + r.h + padding;
    if (!hit) continue;
    const dist = distanceToCenterSq(px, py, r);
    if (zone.priority > bestPriority || (zone.priority === bestPriority && dist < bestDist)) {
      bestId = id;
      bestPriority = zone.priority;
      bestDist = dist;
    }
  }
  return bestId;
}

/** Bọc khu vực kéo thả; khóa cuộn ngay khi chạm, hiện thẻ nổi trên ngón tay & bắt vùng thả chính xác. */
export function DragProvider({ onDraggingChange, children }: { onDraggingChange?: (dragging: boolean) => void; children: React.ReactNode }) {
  const containerRef = useRef<ViewType | null>(null);
  const containerOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const zones = useRef(new Map<string, ZoneEntry>());
  const [activeZoneId, setActiveZoneIdState] = useState<string | null>(null);
  const activeZoneRef = useRef<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [ghostMeta, setGhostMeta] = useState<{ id: string; label: string } | null>(null);
  const ghostPos = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const ghostScale = useRef(new Animated.Value(0.95)).current;
  const ghostSizeRef = useRef<{ w: number; h: number }>({ w: 180, h: 44 });
  const onDraggingChangeRef = useRef(onDraggingChange);
  onDraggingChangeRef.current = onDraggingChange;
  const scrollLockedRef = useRef(false);

  const measureContainer = useCallback(() => {
    measureNode(containerRef.current, (rect) => {
      containerOriginRef.current = { x: rect.x, y: rect.y };
    });
  }, []);

  const measureZone = useCallback((id: string) => {
    const entry = zones.current.get(id);
    if (!entry) return;
    measureNode(entry.ref.current, (rect) => {
      entry.rect = rect;
    });
  }, []);

  const measureAll = useCallback(() => {
    measureContainer();
    zones.current.forEach((zone) => {
      measureNode(zone.ref.current, (rect) => {
        zone.rect = rect;
      });
    });
  }, [measureContainer]);

  const register = useCallback((id: string, ref: React.RefObject<ViewType | null>, priority: number, disabled: boolean) => {
    const prev = zones.current.get(id);
    const entry: ZoneEntry = {
      ref,
      rect: prev?.rect,
      priority,
      disabled,
    };
    zones.current.set(id, entry);
    measureNode(ref.current, (rect) => {
      entry.rect = rect;
    });
    return () => {
      if (zones.current.get(id)?.ref === ref) {
        zones.current.delete(id);
      }
    };
  }, []);

  const findZone = useCallback((x: number, y: number, options?: { ghostOffsetY?: number }) => {
    if (Platform.OS === 'web') {
      measureAll();
    }
    const activeCandidates = Array.from(zones.current.entries()).filter(
      ([, zone]) => !zone.disabled && Boolean(zone.rect),
    );
    if (!activeCandidates.length) return null;

    // Pass 1: exact containment at pointer coordinates (higher priority wins, closest center breaks ties)
    const exactHit = pickBestZone(activeCandidates, x, y, 0);
    if (exactHit) return exactHit;

    const targetCandidates = activeCandidates.filter(([, zone]) => zone.priority > 0);
    const offsetY = Number(options?.ghostOffsetY) || 0;

    // Pass 2: touch ghost-center containment on target zones
    if (offsetY > 0 && targetCandidates.length > 0) {
      const ghostHit = pickBestZone(targetCandidates, x, y - offsetY, 0);
      if (ghostHit) return ghostHit;
    }

    // Pass 3: forgiving edge snap on target zones
    if (targetCandidates.length > 0) {
      const snapPointer = pickBestZone(targetCandidates, x, y, SNAP_PADDING);
      if (snapPointer) return snapPointer;
      if (offsetY > 0) {
        const snapGhost = pickBestZone(targetCandidates, x, y - offsetY, SNAP_PADDING);
        if (snapGhost) return snapGhost;
      }
    }
    return null;
  }, [measureAll]);

  const setActiveZoneId = useCallback((nextId: string | null) => {
    if (activeZoneRef.current === nextId) return;
    activeZoneRef.current = nextId;
    setActiveZoneIdState(nextId);
    if (nextId) {
      triggerDewHaptic('tap');
    }
  }, []);

  const getActiveZoneId = useCallback(() => activeZoneRef.current, []);

  const setScrollLock = useCallback((locked: boolean) => {
    if (scrollLockedRef.current === locked) return;
    scrollLockedRef.current = locked;
    onDraggingChangeRef.current?.(locked);
  }, []);

  const setDragging = useCallback((d: boolean, id?: string | null) => {
    if (!d) {
      activeZoneRef.current = null;
      setActiveZoneIdState(null);
      setDraggingId(null);
    } else if (id !== undefined) {
      setDraggingId(id);
    }
  }, []);

  const touchOffsetY = Platform.OS === 'web' ? 0 : NATIVE_GHOST_OFFSET_Y;

  const updateGhostCoords = useCallback((pageX: number, pageY: number) => {
    const ox = containerOriginRef.current.x;
    const oy = containerOriginRef.current.y;
    const hw = ghostSizeRef.current.w / 2;
    const hh = ghostSizeRef.current.h / 2;
    ghostPos.setValue({
      x: pageX - ox - hw,
      y: pageY - oy - hh - touchOffsetY,
    });
  }, [ghostPos, touchOffsetY]);

  const startGhost = useCallback((id: string, label: string, pageX: number, pageY: number) => {
    setGhostMeta({ id, label });
    updateGhostCoords(pageX, pageY);
    ghostScale.setValue(0.95);
    Animated.spring(ghostScale, {
      toValue: 1.04,
      friction: 6,
      tension: 220,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [ghostScale, updateGhostCoords]);

  const moveGhost = useCallback((pageX: number, pageY: number) => {
    updateGhostCoords(pageX, pageY);
  }, [updateGhostCoords]);

  const stopGhost = useCallback(() => {
    setGhostMeta(null);
    ghostScale.setValue(0.95);
  }, [ghostScale]);

  const handleGhostLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0 && height > 0) {
      ghostSizeRef.current = { w: width, h: height };
    }
  }, []);

  useEffect(() => () => {
    if (scrollLockedRef.current) {
      scrollLockedRef.current = false;
      onDraggingChangeRef.current?.(false);
    }
  }, []);

  const value = useMemo(
    () => ({
      register,
      measureZone,
      measureAll,
      findZone,
      setDragging,
      setScrollLock,
      startGhost,
      moveGhost,
      stopGhost,
      activeZoneId,
      getActiveZoneId,
      setActiveZoneId,
      draggingId,
    }),
    [
      activeZoneId,
      draggingId,
      findZone,
      getActiveZoneId,
      measureAll,
      measureZone,
      moveGhost,
      register,
      setActiveZoneId,
      setDragging,
      setScrollLock,
      startGhost,
      stopGhost,
    ],
  );

  return (
    <Ctx.Provider value={value}>
      <View
        ref={containerRef}
        collapsable={false}
        onLayout={measureContainer}
        style={styles.providerRoot}
      >
        {children}
        {ghostMeta ? (
          <View pointerEvents="none" style={styles.ghostLayer}>
            <Animated.View
              onLayout={handleGhostLayout}
              style={[
                styles.ghostPill,
                {
                  transform: [
                    { translateX: ghostPos.x },
                    { translateY: ghostPos.y },
                    { scale: ghostScale },
                    { rotate: '1.5deg' },
                  ],
                },
              ]}
            >
              <GripVertical size={14} color="#16A34A" />
              <Text numberOfLines={2} style={styles.ghostText}>
                {ghostMeta.label}
              </Text>
            </Animated.View>
          </View>
        ) : null}
      </View>
    </Ctx.Provider>
  );
}

/** Ô nhận thả; tự phát sáng viền xanh ngọc khi kéo thẻ lướt qua, hoặc chạm để đặt thẻ đang chọn. */
export function DropZone({ id, priority = 1, style, activeStyle, onPress, disabled, children }: {
  id: string;
  priority?: number;
  style?: StyleProp<ViewStyle>;
  activeStyle?: StyleProp<ViewStyle>;
  onPress?: () => void;
  disabled?: boolean;
  children?: React.ReactNode;
}) {
  const ctx = useContext(Ctx);
  const ref = useRef<ViewType | null>(null);
  const isOver = !disabled && ctx?.activeZoneId === id;

  useEffect(() => ctx?.register(id, ref, priority, Boolean(disabled)), [ctx, id, priority, disabled]);

  const handleLayout = useCallback(() => {
    ctx?.measureZone(id);
  }, [ctx, id]);

  return (
    <View ref={ref} collapsable={false} onLayout={handleLayout}>
      <Pressable
        onPress={onPress}
        disabled={disabled || !onPress}
        style={[
          style,
          isOver
            ? (activeStyle || {
              borderColor: '#22C55E',
              borderWidth: 2,
              borderStyle: 'dashed',
              backgroundColor: 'rgba(34, 197, 94, 0.12)',
              borderRadius: 14,
            })
            : null,
        ]}
      >
        {children}
      </Pressable>
    </View>
  );
}

/** Thẻ kéo được: khóa cuộn ngay khi chạm, hiện thẻ nổi 60fps trên ngón tay & hỗ trợ chạm để chọn. */
export function Draggable({ id, dragLabel, disabled, onDrop, onDropOutside, onTap, onPick, style, children }: {
  id: string;
  dragLabel?: string;
  disabled?: boolean;
  onDrop: (id: string, zoneId: string) => void;
  onDropOutside?: (id: string) => void;
  onTap: (id: string) => void;
  onPick?: () => void;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const ctx = useContext(Ctx);
  const [dragging, setDragging] = useState(false);
  const grantMovedRef = useRef(false);
  const handlers = useRef({ onDrop, onDropOutside, onTap, onPick, disabled, ctx, id, dragLabel });
  handlers.current = { onDrop, onDropOutside, onTap, onPick, disabled, ctx, id, dragLabel };

  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => !handlers.current.disabled,
    onMoveShouldSetPanResponder: () => !handlers.current.disabled,
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
    onPanResponderGrant: () => {
      const h = handlers.current;
      grantMovedRef.current = false;
      h.ctx?.setScrollLock(true);
      h.ctx?.measureAll();
    },
    onPanResponderMove: (evt, g) => {
      const h = handlers.current;
      const dist = Math.hypot(g.dx, g.dy);
      if (dist <= 5 && !grantMovedRef.current) return;

      const pt = readPointerCoords(evt as unknown as { nativeEvent?: Record<string, unknown> }, g);
      if (!grantMovedRef.current) {
        grantMovedRef.current = true;
        setDragging(true);
        h.ctx?.setDragging(true, h.id);
        h.ctx?.startGhost(h.id, h.dragLabel || h.id, pt.x, pt.y);
        h.onPick?.();
      } else {
        h.ctx?.moveGhost(pt.x, pt.y);
      }

      const over = h.ctx?.findZone(pt.x, pt.y, {
        ghostOffsetY: Platform.OS === 'web' ? 0 : NATIVE_GHOST_OFFSET_Y,
      }) || null;
      if (over !== h.ctx?.getActiveZoneId()) {
        h.ctx?.setActiveZoneId(over);
      }
    },
    onPanResponderRelease: (evt, g) => {
      const h = handlers.current;
      const moved = grantMovedRef.current || Math.hypot(g.dx, g.dy) > 6;
      const pt = readPointerCoords(evt as unknown as { nativeEvent?: Record<string, unknown> }, g);

      if (!moved) {
        h.onTap(h.id);
      } else {
        const hasCoords = Number.isFinite(pt.x) && Number.isFinite(pt.y) && (pt.x !== 0 || pt.y !== 0);
        const zone = hasCoords
          ? h.ctx?.findZone(pt.x, pt.y, {
            ghostOffsetY: Platform.OS === 'web' ? 0 : NATIVE_GHOST_OFFSET_Y,
          })
          : h.ctx?.getActiveZoneId();
        if (zone) h.onDrop(h.id, zone);
        else h.onDropOutside?.(h.id);
      }

      grantMovedRef.current = false;
      setDragging(false);
      h.ctx?.stopGhost();
      h.ctx?.setActiveZoneId(null);
      h.ctx?.setDragging(false);
      h.ctx?.setScrollLock(false);
    },
    onPanResponderTerminate: () => {
      const h = handlers.current;
      grantMovedRef.current = false;
      setDragging(false);
      h.ctx?.stopGhost();
      h.ctx?.setActiveZoneId(null);
      h.ctx?.setDragging(false);
      h.ctx?.setScrollLock(false);
    },
  }), []);

  return (
    <View
      {...responder.panHandlers}
      style={[
        style,
        Platform.OS === 'web' && !disabled
          ? ({ cursor: dragging ? 'grabbing' : 'grab', userSelect: 'none' } as unknown as ViewStyle)
          : null,
        dragging ? styles.draggingPlaceholder : null,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  providerRoot: {
    position: 'relative',
  },
  ghostLayer: {
    ...StyleSheet.absoluteFill,
    zIndex: 9999,
    elevation: 999,
  },
  ghostPill: {
    position: 'absolute',
    left: 0,
    top: 0,
    maxWidth: 230,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#22C55E',
    shadowColor: '#16A34A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.34,
    shadowRadius: 18,
    elevation: 18,
  },
  ghostText: {
    flexShrink: 1,
    fontSize: 13.5,
    fontWeight: '800',
    color: '#14532D',
  },
  draggingPlaceholder: {
    opacity: 0.28,
  },
});
