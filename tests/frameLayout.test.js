import assert from "node:assert/strict";
import test from "node:test";

import {
  FRAME_LAYOUT_CELLS,
  FRAME_LAYOUTS,
  MAX_FRAME_COUNT,
  getFrameLayoutCells,
  isSupportedFrameCount,
} from "../src/lib/frameLayout.js";

test("supports six frames as a valid two-row layout", () => {
  assert.equal(MAX_FRAME_COUNT, 6);
  assert.deepEqual(FRAME_LAYOUTS, [1, 2, 3, 4, 5, 6]);
  assert.equal(isSupportedFrameCount(6), true);
});

test("rejects unsupported frame counts", () => {
  assert.equal(isSupportedFrameCount(0), false);
  assert.equal(isSupportedFrameCount(7), false);
  assert.equal(isSupportedFrameCount("6"), false);
});

test("defines a custom SVG cell geometry for every frame layout", () => {
  for (const quantity of FRAME_LAYOUTS) {
    assert.equal(getFrameLayoutCells(quantity).length, quantity);
  }

  assert.deepEqual(getFrameLayoutCells(5), FRAME_LAYOUT_CELLS[5]);
  assert.equal(
    getFrameLayoutCells(5).filter((cell) => cell.y === 3).length,
    3
  );
  assert.equal(
    getFrameLayoutCells(5).filter((cell) => cell.y === 13).length,
    2
  );
});
