/** Đường lộ trình uốn lượn: độ lệch ngang của từng vòng và đoạn cong nối các vòng (dùng chung app + web). */
const OFFSETS = [0, 26, 40, 26];

export const ROAD_NODE_SIZE = 54;
export const ROAD_WIDTH = ROAD_NODE_SIZE + Math.max(...OFFSETS);

export function roadNodeLeft(index) {
  const i = Math.max(0, Math.trunc(Number(index) || 0));
  return OFFSETS[i % OFFSETS.length];
}

const centerX = (index) => roadNodeLeft(index) + ROAD_NODE_SIZE / 2;

/**
 * Hai nửa đoạn đường trong một hàng, vẽ trên khung ROAD_WIDTH x 100.
 * Nửa trên bắt đầu đúng chỗ nửa dưới của hàng trước kết thúc nên đường liền mạch dù hàng cao thấp khác nhau.
 */
export function roadSegments(index, total) {
  const x = centerX(index);
  const topX = index > 0 ? (centerX(index - 1) + x) / 2 : null;
  const bottomX = index < total - 1 ? (centerX(index + 1) + x) / 2 : null;
  return {
    top: topX == null ? '' : `M ${topX} 0 Q ${x} 18 ${x} 50`,
    bottom: bottomX == null ? '' : `M ${x} 50 Q ${x} 82 ${bottomX} 100`,
  };
}

/** Màn rộng: các vòng xếp ngang, vòng lẻ hạ thấp để thành đường lượn sóng. */
export const ROAD_WAVE_DROP = 26;
export function roadWaveTop(index) {
  return Math.trunc(Number(index) || 0) % 2 ? ROAD_WAVE_DROP : 0;
}
