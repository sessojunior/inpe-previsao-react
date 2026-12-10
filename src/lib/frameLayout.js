export const FRAME_LAYOUTS = [1, 2, 3, 4, 5, 6];
export const MAX_FRAME_COUNT = 6;

export const FRAME_LAYOUT_CELLS = {
  1: [{ x: 4, y: 4, width: 16, height: 16 }],
  2: [
    { x: 3, y: 4, width: 8, height: 16 },
    { x: 13, y: 4, width: 8, height: 16 },
  ],
  3: [
    { x: 3, y: 4, width: 5, height: 16 },
    { x: 9.5, y: 4, width: 5, height: 16 },
    { x: 16, y: 4, width: 5, height: 16 },
  ],
  4: [
    { x: 3, y: 3, width: 8, height: 8 },
    { x: 13, y: 3, width: 8, height: 8 },
    { x: 3, y: 13, width: 8, height: 8 },
    { x: 13, y: 13, width: 8, height: 8 },
  ],
  5: [
    { x: 3, y: 3, width: 5, height: 8 },
    { x: 9.5, y: 3, width: 5, height: 8 },
    { x: 16, y: 3, width: 5, height: 8 },
    { x: 3.75, y: 13, width: 8.25, height: 8 },
    { x: 12, y: 13, width: 8.25, height: 8 },
  ],
  6: [
    { x: 3, y: 3, width: 5, height: 8 },
    { x: 9.5, y: 3, width: 5, height: 8 },
    { x: 16, y: 3, width: 5, height: 8 },
    { x: 3, y: 13, width: 5, height: 8 },
    { x: 9.5, y: 13, width: 5, height: 8 },
    { x: 16, y: 13, width: 5, height: 8 },
  ],
};

export function getFrameLayoutCells(quantity) {
  return FRAME_LAYOUT_CELLS[quantity] ?? FRAME_LAYOUT_CELLS[1];
}

export function isSupportedFrameCount(value) {
  return Number.isInteger(value) && FRAME_LAYOUTS.includes(value);
}
