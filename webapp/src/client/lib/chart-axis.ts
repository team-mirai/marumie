const MIN_TICK_INTERVAL = 100;

interface SymmetricYAxisScale {
  min: number;
  max: number;
  tickInterval: number;
}

export function calcNiceTickInterval(value: number): number {
  const target = Math.abs(value);
  if (!Number.isFinite(target) || target <= MIN_TICK_INTERVAL) {
    return MIN_TICK_INTERVAL;
  }

  const magnitude = 10 ** Math.floor(Math.log10(target));
  const normalized = target / magnitude;
  if (normalized <= 1) return magnitude;
  if (normalized <= 2) return magnitude * 2;
  if (normalized <= 5) return magnitude * 5;
  return magnitude * 10;
}

export function calcSymmetricYAxisScale(
  maxAbsValue: number,
  marginRatio = 1.2,
): SymmetricYAxisScale {
  const tickInterval = calcNiceTickInterval((Math.abs(maxAbsValue) * marginRatio) / 2);
  return {
    min: -tickInterval * 2,
    max: tickInterval * 2,
    tickInterval,
  };
}
