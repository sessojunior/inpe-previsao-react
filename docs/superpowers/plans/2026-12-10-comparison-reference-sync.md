# Comparison Reference Sync Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a clear reference-synchronization switch and make comparison playback use the reference frame's valid-time sequence.

**Architecture:** Keep the current per-frame animation path when synchronization is disabled. When enabled, only the reference frame advances its local animation; helper functions calculate the next reference step that has exact valid-time matches in every compared frame, and the other frames map to that shared valid time.

**Tech Stack:** React 18, existing ConfigContext state, plain JavaScript helpers, Node test runner, Tailwind classes.

**Spec:** `docs/superpowers/specs/2026-12-10-comparison-reference-sync-design.md`

## Global Constraints

- Preserve model, product, region, initialization and user-selected frame state.
- Never substitute a nearby valid time for a missing exact image.
- Keep synchronization enabled by default.
- Keep the switch description accessible and understandable for non-specialist users.

## Review Focus

- Reference and compared models with different initialization times must resolve the same UTC valid time.
- A reference cadence step without an exact image in every compared model must be skipped globally.
- Pause/resume must use the current reference frame time instead of resetting to the period start.
- Disabling synchronization must retain the existing independent-frame animation behavior.
- The dropdown must expose the switch and explanatory copy without changing existing comparison controls.

### Task 1: Shared comparison-time helpers

**Files:**
- Modify: `src/lib/comparisonPlayback.js`
- Test: `tests/comparisonPlayback.test.js`

- [ ] Add failing tests for mapping a valid UTC time to a frame forecast step and for finding the next reference step with exact matches in all compared frames.
- [ ] Run the focused comparison tests and confirm the expected missing-export failures.
- [ ] Implement helpers that derive each frame's valid forecast steps from its model/product period, map exact valid times, and skip unsupported reference steps.
- [ ] Run the focused tests and then the complete test suite.

### Task 2: Reference-synchronized playback

**Files:**
- Modify: `src/components/FrameTop.jsx`
- Modify: `src/contexts/ConfigContext.jsx`
- Modify: `src/lib/comparisonPlayback.js`
- Test: `tests/comparisonPlayback.test.js`

- [ ] Add failing tests for the default synchronization state and for the reference-only animation path.
- [ ] Add `comparisonSyncWithReference` to sanitized/initial configuration with default `true`.
- [ ] When synchronization is enabled, advance only the reference frame and map other frames to its exact valid time; preserve the current frame time on first play and resume.
- [ ] Keep current independent-frame behavior when synchronization is disabled.
- [ ] Stop/reset comparison playback state safely when the user changes the comparison selection or leaves comparison mode.
- [ ] Run the complete test suite and lint.

### Task 3: Dropdown switch and explanatory copy

**Files:**
- Modify: `src/components/TopBar.jsx`
- Test: `tests/frameVisualState.test.js`

- [ ] Add a failing source/UI regression test for the switch label, small description, default checked state and accessible label.
- [ ] Add the switch below the active comparison details with the approved explanatory sentence.
- [ ] Pause and invalidate the current comparison preload state when the mode changes so the next play starts with the chosen mode.
- [ ] Run the complete test suite and lint.

### Task 4: Final verification

**Files:**
- No production files beyond Tasks 1–3.

- [ ] Run `npm test`, `npm run lint`, `npm run build` and `git diff --check`.
- [ ] Start the local app and attempt browser validation of the dropdown, first play, pause/resume and a model pair with different forecast offsets.
- [ ] If the browser controller is unavailable, report that limitation separately from the successful automated and HTTP checks.
