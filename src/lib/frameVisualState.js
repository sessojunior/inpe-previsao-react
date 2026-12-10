export const COMPARED_FRAME_CLASS = "frame-compared";

export function getComparisonToggleFrameIds({
  frames = [],
  quantityFrames,
}) {
  return frames
    .filter((frame) => frame.id <= quantityFrames)
    .map((frame) => frame.id);
}

export function getComparisonIndicatorRightOffset(
  toolbarButtonSize,
  indicatorSize
) {
  return (toolbarButtonSize - indicatorSize) / 2;
}

export function isFrameInComparison(frameId, comparison) {
  return Boolean(
    comparison?.active &&
      Array.isArray(comparison.frameIds) &&
      comparison.frameIds.includes(frameId)
  );
}
