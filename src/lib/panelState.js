export const COMPARISON_PANEL_ID = "model-comparison";

export function getFrameConfigPanelId(frameId) {
  return `frame-config-${frameId}`;
}

export function getFrameTimePanelId(frameId) {
  return `frame-time-${frameId}`;
}

export function togglePanel(currentPanel, panelId) {
  return currentPanel === panelId ? null : panelId;
}

export function isPointerOutsidePanel(panelElement, target) {
  return !panelElement || !panelElement.contains(target);
}
