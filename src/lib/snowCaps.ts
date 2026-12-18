export interface SnowCapEntry {
  el: HTMLCanvasElement;
  bins: Float32Array;
  inset: number;
  binWidth: number;
  dirtyDraw: boolean;
  draw: () => void;
}

export const MAX_CAP_HEIGHT = 13;
export const CAP_HEIGHT_PX = 18;
export const CAP_BIN_PX = 6;

const snowCaps = new Set<SnowCapEntry>();

export function registerSnowCap(entry: SnowCapEntry): () => void {
  snowCaps.add(entry);
  return () => {
    snowCaps.delete(entry);
  };
}

export function getSnowCaps(): Set<SnowCapEntry> {
  return snowCaps;
}

export function createInitialCapBins(usableWidth: number): Float32Array {
  const count = Math.max(12, Math.floor(usableWidth / CAP_BIN_PX));
  const bins = new Float32Array(count);
  const phase = Math.random() * Math.PI * 2;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const edgeFade = Math.sin(t * Math.PI);
    const wave =
      6.5 +
      1.6 * Math.sin(t * Math.PI * 2.5 + phase) +
      0.7 * Math.cos(t * Math.PI * 5.2 + phase * 0.5);
    bins[i] = Math.max(0, Math.min(MAX_CAP_HEIGHT, wave * Math.pow(edgeFade, 0.45)));
  }
  bins[0] = 0;
  bins[count - 1] = 0;
  return bins;
}

export function resampleCapBins(
  oldBins: Float32Array,
  nextCount: number
): Float32Array {
  const next = new Float32Array(nextCount);
  if (oldBins.length < 2 || nextCount < 2) return next;
  for (let i = 0; i < nextCount; i++) {
    const srcPos = (i / (nextCount - 1)) * (oldBins.length - 1);
    const lo = Math.floor(srcPos);
    const hi = Math.min(oldBins.length - 1, lo + 1);
    const frac = srcPos - lo;
    next[i] = oldBins[lo] * (1 - frac) + oldBins[hi] * frac;
  }
  next[0] = 0;
  next[nextCount - 1] = 0;
  return next;
}

export function relaxCapBins(bins: Float32Array): void {
  const maxSlope = 1.3;
  for (let i = 1; i < bins.length - 2; i++) {
    const diff = bins[i] - bins[i + 1];
    if (diff > maxSlope) {
      const move = (diff - maxSlope) * 0.35;
      bins[i] -= move;
      bins[i + 1] = Math.min(MAX_CAP_HEIGHT, bins[i + 1] + move);
    } else if (-diff > maxSlope) {
      const move = (-diff - maxSlope) * 0.35;
      bins[i + 1] -= move;
      bins[i] = Math.min(MAX_CAP_HEIGHT, bins[i] + move);
    }
  }
  bins[0] = 0;
  bins[bins.length - 1] = 0;
}
