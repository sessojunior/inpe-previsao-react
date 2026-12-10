# Smart Model Comparison Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a `Comparar` action beside `Tela cheia` that finds exact same-valid-time model configurations and fills the next available frame without replacing visible user selections.

**Architecture:** Keep the existing frame grid and manual selectors. Add pure UTC/candidate resolution helpers, load candidate date lists with TanStack Query when the menu opens, and let `TopBar` apply one selected candidate through `updateLocalFrames` plus `updateLocalConfig`.

**Tech Stack:** React, TanStack Query, Node test runner, existing frame-selection helpers, Tailwind utility classes.

**Spec:** `docs/superpowers/specs/2026-12-09-smart-model-comparison-design.md`

## Global Constraints

- The normal single-frame and manual multi-frame flows remain unchanged.
- Only exact matching valid UTC instants are eligible.
- Candidate products must have the same product value and support the reference region.
- Existing visible frames are never overwritten automatically.
- Comparison animation is not part of this change.

## Review Focus

- An initialization with a 12Z turn must resolve to the correct UTC valid instant.
- A candidate with the same product but no reference region must be excluded.
- A candidate model with no exact valid step must be excluded rather than rounded.
- The newest matching candidate run must win when multiple runs produce the same valid instant.
- A fully occupied four-frame layout must not be modified.

### Task 1: Valid-time comparison resolver

**Files:**
- Create: `src/lib/modelComparison.js`
- Test: `tests/modelComparison.test.js`

**Interfaces:**
- Produces `getForecastValidTime(init, forecastTime)` returning an ISO UTC string or `null`.
- Produces `findComparisonCandidate({ anchorFrame, anchorModel, candidateModel, candidateDates })` returning a candidate frame patch or `null`.

- [ ] Write failing tests for exact valid-time matching, turn handling, region/product incompatibility, missing exact steps, and newest-run preference.
- [ ] Run `node --test tests/modelComparison.test.js` and observe the expected missing-export failures.
- [ ] Implement the resolver using `getForecastPeriod`, `expandForecastInits`, and UTC date arithmetic.
- [ ] Run the focused test and then `npm test`.
- [ ] Commit as `feat: add valid-time comparison resolver`.

### Task 2: Smart comparison menu in the top bar

**Files:**
- Modify: `src/components/TopBar.jsx`
- Modify: `src/contexts/ConfigContext.jsx`
- Test: `tests/modelComparison.test.js` for pure frame-target selection if needed.

**Interfaces:**
- Consumes the resolver from Task 1 and `createForecastDatesQuery`.
- Uses `ConfigContext` values `activeFrameId`, `frames`, `models`, `updateLocalFrames`, and `updateLocalConfig`.

- [ ] Add the failing pure test for rejecting a comparison target when all four frame slots are visible.
- [ ] Implement menu-open `useQueries`, candidate summaries, and a button beside `Tela cheia`.
- [ ] Apply a candidate to the next hidden frame and increase `quantityFrames` to reveal it; never overwrite visible frames.
- [ ] Preserve the existing top-bar controls and add a clear unavailable/loading state to the menu.
- [ ] Run focused tests, `npm test`, `npm run lint`, and `npm run build`.
- [ ] Commit as `feat: add smart model comparison menu`.

### Task 3: Browser verification and final review

**Files:**
- No new source files unless verification exposes a defect.

- [ ] Start or reuse the test server and verify the provided MONAN route renders the new button beside fullscreen.
- [ ] Open the menu and verify the reference summary, compatible candidates, and no overwrite when the layout is full.
- [ ] Add one candidate and verify the second frame uses the same valid UTC time with its own run/lead.
- [ ] Run the complete verification suite and inspect git diff/status.
- [ ] Commit any necessary verification fix separately and record evidence.
