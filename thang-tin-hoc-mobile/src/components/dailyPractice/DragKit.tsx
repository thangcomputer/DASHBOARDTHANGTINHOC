import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Platform, Pressable, type StyleProp, View, type ViewStyle } from 'react-native';

type ViewType = React.ComponentRef<typeof View>;
type Rect = { x: number; y: number; w: number; h: number };
type DragCtx = {
  register: (id: string, ref: React.RefObject<ViewType | null>) => () => void;
  measureAll: () => void;
  findZone: (x: number, y: number) => string | null;
  setDragging: (dragging: boolean, id?: string | null) => void;
  activeZoneId: string | null;
  setActiveZoneId: (id: string | null) => void;
  draggingId: string | null;
};

const Ctx = createContext<DragCtx | null>(null);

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
  if (Platform.OS === 'web') {
    const touch = ne?.changedTouches?.[0] || ne?.touches?.[0];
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
  return { x: g.moveX || (g.x0 + g.dx), y: g.moveY || (g.y0 + g.dy) };
}

/** Bọc khu vực kéo thả; khóa cuộn màn hình khi đang kéo & làm nổi bật vùng nhận thả. */
export function DragProvider({ onDraggingChange, children }: { onDraggingChange?: (dragging: boolean) => void; children: React.ReactNode }) {
  const zones = useRef(new Map<string, { ref: React.RefObject<ViewType | null>; rect?: Rect }>());
  const [activeZoneId, setActiveZoneId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const register = useCallback((id: string, ref: React.RefObject<ViewType | null>) => {
    zones.current.set(id, { ref });
    return () => { zones.current.delete(id); };
  }, []);

  const measureAll = useCallback(() => {
    zones.current.forEach((zone) => {
      const node = zone.ref.current as unknown as {
        getBoundingClientRect?: () => DOMRect;
        measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void;
      } | null;
      if (Platform.OS === 'web' && typeof node?.getBoundingClientRect === 'function') {
        const r = node.getBoundingClientRect();
        zone.rect = { x: r.left, y: r.top, w: r.width, h: r.height };
        return;
      }
      node?.measureInWindow?.((x, y, w, h) => { zone.rect = { x, y, w, h }; });
    });
  }, []);

  const findZone = useCallback((x: number, y: number) => {
    if (Platform.OS === 'web') {
      measureAll();
    }
    for (const [id, zone] of zones.current) {
      const r = zone.rect;
      if (r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return id;
    }
    return null;
  }, [measureAll]);

  const setDragging = useCallback((d: boolean, id?: string | null) => {
    if (!d) {
      setActiveZoneId(null);
      setDraggingId(null);
    } else if (id !== undefined) {
      setDraggingId(id);
    }
    onDraggingChange?.(d);
  }, [onDraggingChange]);

  const value = useMemo(
    () => ({ register, measureAll, findZone, setDragging, activeZoneId, setActiveZoneId, draggingId }),
    [activeZoneId, draggingId, findZone, measureAll, register, setDragging],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Ô nhận thả; tự phát sáng viền xanh ngọc khi kéo thẻ lướt qua, hoặc chạm để đặt thẻ đang chọn. */
export function DropZone({ id, style, activeStyle, onPress, disabled, children }: {
  id: string;
  style?: StyleProp<ViewStyle>;
  activeStyle?: StyleProp<ViewStyle>;
  onPress?: () => void;
  disabled?: boolean;
  children?: React.ReactNode;
}) {
  const ctx = useContext(Ctx);
  const ref = useRef<ViewType | null>(null);
  const isOver = !disabled && ctx?.activeZoneId === id;
  useEffect(() => ctx?.register(id, ref), [ctx, id]);
  return (
    <View ref={ref} collapsable={false}>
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

/** Thẻ kéo được: kéo thả mượt vào DropZone (hiệu ứng nổi + bóng xanh ngọc), hoặc chạm để chọn. */
export function Draggable({ id, disabled, onDrop, onDropOutside, onTap, onPick, style, children }: {
  id: string;
  disabled?: boolean;
  onDrop: (id: string, zoneId: string) => void;
  onDropOutside?: (id: string) => void;
  onTap: (id: string) => void;
  onPick?: () => void;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const ctx = useContext(Ctx);
  const pan = useRef(new Animated.ValueXY()).current;
  const liftScale = useRef(new Animated.Value(1)).current;
  const [dragging, setDragging] = useState(false);
  const handlers = useRef({ onDrop, onDropOutside, onTap, onPick, disabled, ctx, id });
  handlers.current = { onDrop, onDropOutside, onTap, onPick, disabled, ctx, id };

  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => !handlers.current.disabled,
    onMoveShouldSetPanResponder: () => !handlers.current.disabled,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      handlers.current.ctx?.measureAll();
    },
    onPanResponderMove: (evt, g) => {
      const h = handlers.current;
      if (Math.hypot(g.dx, g.dy) > 6) {
        setDragging((prev) => {
          if (!prev) {
            h.ctx?.setDragging(true, h.id);
            h.onPick?.();
            Animated.spring(liftScale, { toValue: 1.03, friction: 6, tension: 200, useNativeDriver: false }).start();
          }
          return true;
        });
        const pt = readPointerCoords(evt as unknown as { nativeEvent?: Record<string, unknown> }, g);
        const over = h.ctx?.findZone(pt.x, pt.y) || null;
        if (over !== h.ctx?.activeZoneId) {
          h.ctx?.setActiveZoneId(over);
        }
      }
      pan.setValue({ x: g.dx, y: g.dy });
    },
    onPanResponderRelease: (evt, g) => {
      const h = handlers.current;
      const moved = Math.hypot(g.dx, g.dy) > 6;
      if (!moved) h.onTap(h.id);
      else {
        const pt = readPointerCoords(evt as unknown as { nativeEvent?: Record<string, unknown> }, g);
        const zone = h.ctx?.findZone(pt.x, pt.y) || h.ctx?.activeZoneId;
        if (zone) h.onDrop(h.id, zone);
        else h.onDropOutside?.(h.id);
      }
      setDragging(false);
      h.ctx?.setActiveZoneId(null);
      h.ctx?.setDragging(false);
      Animated.parallel([
        Animated.spring(pan, { toValue: { x: 0, y: 0 }, friction: 7, useNativeDriver: false }),
        Animated.spring(liftScale, { toValue: 1, friction: 7, useNativeDriver: false }),
      ]).start();
    },
    onPanResponderTerminate: () => {
      setDragging(false);
      handlers.current.ctx?.setActiveZoneId(null);
      handlers.current.ctx?.setDragging(false);
      pan.setValue({ x: 0, y: 0 });
      liftScale.setValue(1);
    },
  }), [liftScale, pan]);

  return (
    <Animated.View
      {...responder.panHandlers}
      style={[
        style,
        Platform.OS === 'web' && !disabled ? ({ cursor: dragging ? 'grabbing' : 'grab', userSelect: 'none' } as unknown as ViewStyle) : null,
        {
          transform: [
            ...pan.getTranslateTransform(),
            { scale: liftScale },
            ...(dragging ? [{ rotate: '1.8deg' }] : []),
          ],
        },
        dragging
          ? ({
            zIndex: 999,
            elevation: 14,
            opacity: 0.98,
            borderRadius: 20,
            shadowColor: '#22C55E',
            shadowOffset: { width: 0, height: 12 },
            shadowOpacity: 0.35,
            shadowRadius: 20,
            boxShadow: '0px 14px 28px rgba(34, 197, 94,0.34), 0px 0px 0px 2px #4ADE80',
          } as ViewStyle)
          : null,
      ]}
    >
      {children}
    </Animated.View>
  );
}
