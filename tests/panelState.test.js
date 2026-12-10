import assert from "node:assert/strict";
import test from "node:test";

import {
  COMPARISON_PANEL_ID,
  getFrameConfigPanelId,
  getFrameTimePanelId,
  isPointerOutsidePanel,
  togglePanel,
} from "../src/lib/panelState.js";

test("opens only one panel at a time and toggles the active panel closed", () => {
  const configPanel = getFrameConfigPanelId(2);
  const timePanel = getFrameTimePanelId(2);

  assert.equal(togglePanel(null, configPanel), configPanel);
  assert.equal(togglePanel(configPanel, COMPARISON_PANEL_ID), COMPARISON_PANEL_ID);
  assert.equal(togglePanel(COMPARISON_PANEL_ID, COMPARISON_PANEL_ID), null);
  assert.equal(togglePanel(timePanel, configPanel), configPanel);
});

test("detects pointer events outside a panel boundary", () => {
  const insideTarget = {};
  const outsideTarget = {};
  const panel = {
    contains(target) {
      return target === insideTarget;
    },
  };

  assert.equal(isPointerOutsidePanel(panel, insideTarget), false);
  assert.equal(isPointerOutsidePanel(panel, outsideTarget), true);
  assert.equal(isPointerOutsidePanel(null, outsideTarget), true);
});
