import assert from "node:assert/strict";
import test from "node:test";

import {
  areComparisonFramesReady,
  canStartComparisonPlayback,
  getComparisonFrameIds,
  getComparisonPlaybackButtonMode,
  shouldKeepComparisonState,
  shouldShowComparisonPlaybackButton,
  isComparisonFrameSelected,
  isComparisonPlaybackActive,
  shouldRunComparisonAnimation,
  shouldStartComparisonAnimation,
  shouldStopComparisonAnimation,
  shouldStopIndividualAnimationForComparison,
  canCommitIndividualAnimationStart,
  isAnimationSessionCurrent,
  getComparisonFrameForecastTime,
  getComparisonFrameForecastTimeByReference,
  getNextComparisonForecastTime,
  getComparisonSyncUpdate,
  synchronizeComparisonFrames,
  getAnimationFrameState,
} from "../src/lib/comparisonPlayback.js";

const frames = [
  { id: 1, init: "2026-12-09 00z", forecastTime: "012", isPlaying: true },
  { id: 2, init: "2026-12-09 00z", forecastTime: "012", isPlaying: true },
  { id: 3, init: "2026-12-09 00z", forecastTime: "012", isPlaying: false },
];

const comparison = {
  active: true,
  frameIds: [1, 2],
};

const comparisonModels = [
  {
    value: "REF",
    periodStart: "000",
    periodEnd: "024",
    periodHours: 3,
    options: { products: [{ value: "t_2m" }] },
  },
  {
    value: "OTHER",
    periodStart: "000",
    periodEnd: "024",
    periodHours: 6,
    options: { products: [{ value: "t_2m" }] },
  },
];

const comparisonFramesWithDifferentRuns = [
  {
    id: 1,
    model: "REF",
    product: "t_2m",
    region: "ams",
    init: "2026-12-09 00z",
    forecastTime: "000",
  },
  {
    id: 2,
    model: "OTHER",
    product: "t_2m",
    region: "ams",
    init: "2026-12-09 06z",
    forecastTime: "000",
  },
];

test("returns only the visible frames marked for comparison", () => {
  assert.deepEqual(
    getComparisonFrameIds({
      frames,
      quantityFrames: 2,
      comparison,
    }),
    [1, 2]
  );

  assert.deepEqual(
    getComparisonFrameIds({
      frames,
      quantityFrames: 1,
      comparison,
    }),
    [1]
  );
});

test("requires at least two valid comparison frames before playback", () => {
  assert.equal(
    canStartComparisonPlayback({
      frames,
      quantityFrames: 2,
      comparison,
    }),
    true
  );

  assert.equal(
    areComparisonFramesReady({
      frames,
      quantityFrames: 2,
      comparison,
      loadedFrameIds: [1, 2],
    }),
    true
  );

  assert.equal(
    areComparisonFramesReady({
      frames,
      quantityFrames: 1,
      comparison,
      loadedFrameIds: [1],
    }),
    false
  );

  assert.equal(
    canStartComparisonPlayback({
      frames: [{ ...frames[0], forecastTime: null }, frames[1]],
      quantityFrames: 2,
      comparison,
    }),
    false
  );

  assert.equal(
    areComparisonFramesReady({
      frames: [{ ...frames[0], forecastTime: null }, frames[1]],
      quantityFrames: 2,
      comparison,
      loadedFrameIds: [1, 2],
    }),
    false
  );
});

test("allows different initialization dates when reference synchronization is enabled", () => {
  const framesWithUnavailableTarget = [
    {
      ...comparisonFramesWithDifferentRuns[0],
      forecastTime: "015",
    },
    comparisonFramesWithDifferentRuns[1],
  ];

  assert.equal(
    canStartComparisonPlayback({
      frames: framesWithUnavailableTarget,
      quantityFrames: 2,
      comparison: { active: true, frameIds: [1, 2], anchorFrameId: 1 },
      models: comparisonModels,
    }),
    true
  );

  assert.equal(
    canStartComparisonPlayback({
      frames: [
        {
          ...comparisonFramesWithDifferentRuns[0],
          forecastTime: "006",
        },
        comparisonFramesWithDifferentRuns[1],
      ],
      quantityFrames: 2,
      comparison: { active: true, frameIds: [1, 2], anchorFrameId: 1 },
      models: comparisonModels,
    }),
    true
  );
});

test("does not block comparison when a non-reference frame has another or missing hour", () => {
  const framesWithAnotherHour = [
    { ...comparisonFramesWithDifferentRuns[0], forecastTime: "000" },
    { ...comparisonFramesWithDifferentRuns[1], forecastTime: null },
  ];
  const comparisonWithReference = {
    active: true,
    frameIds: [1, 2],
    anchorFrameId: 1,
  };

  assert.equal(
    canStartComparisonPlayback({
      frames: framesWithAnotherHour,
      quantityFrames: 2,
      comparison: comparisonWithReference,
      models: comparisonModels,
      syncWithReference: true,
    }),
    true
  );
  assert.equal(
    canStartComparisonPlayback({
      frames: framesWithAnotherHour,
      quantityFrames: 2,
      comparison: comparisonWithReference,
      models: comparisonModels,
      syncWithReference: false,
    }),
    false
  );
});

test("rejects a selected frame after its product or region diverges", () => {
  const framesWithDifferentSelection = [
    {
      ...comparisonFramesWithDifferentRuns[0],
      product: "t_2m",
      region: "ams",
      city: null,
    },
    {
      ...comparisonFramesWithDifferentRuns[1],
      product: "precip",
      region: "sul",
      city: null,
    },
  ];

  assert.equal(
    canStartComparisonPlayback({
      frames: framesWithDifferentSelection,
      quantityFrames: 2,
      comparison: {
        active: true,
        frameIds: [1, 2],
        anchorFrameId: 1,
      },
    }),
    false
  );
});

test("allows independent comparison playback when reference synchronization is disabled", () => {
  const comparisonWithDifferentTargets = {
    active: true,
    frameIds: [1, 2],
    anchorFrameId: 1,
  };

  assert.equal(
    canStartComparisonPlayback({
      frames: comparisonFramesWithDifferentRuns,
      quantityFrames: 2,
      comparison: comparisonWithDifferentTargets,
      models: comparisonModels,
      syncWithReference: false,
    }),
    true
  );

  assert.equal(
    canStartComparisonPlayback({
      frames: comparisonFramesWithDifferentRuns,
      quantityFrames: 2,
      comparison: comparisonWithDifferentTargets,
      models: comparisonModels,
      syncWithReference: true,
    }),
    true
  );
});

test("marks comparison playback active only after all marked frames are ready", () => {
  assert.equal(
    isComparisonPlaybackActive({
      config: {
        isComparisonPlaying: true,
        comparisonFramesWithImagesLoaded: [1, 2],
      },
      frames,
      quantityFrames: 2,
      comparison,
    }),
    true
  );

  assert.equal(
    isComparisonPlaybackActive({
      config: {
        isComparisonPlaying: true,
        comparisonFramesWithImagesLoaded: [1],
      },
      frames,
      quantityFrames: 2,
      comparison,
    }),
    false
  );

  assert.equal(
    isComparisonPlaybackActive({
      config: {
        isComparisonPlaying: true,
        comparisonFramesWithImagesLoaded: [1, 2],
      },
      frames: frames.map((frame) =>
        frame.id === 2 ? { ...frame, isPlaying: false } : frame
      ),
      quantityFrames: 2,
      comparison,
    }),
    false
  );
});

test("shows pause as soon as comparison playback is requested", () => {
  assert.equal(
    getComparisonPlaybackButtonMode({ isComparisonPlaying: true }),
    "pause"
  );
  assert.equal(
    getComparisonPlaybackButtonMode({ isComparisonPlaying: false }),
    "play"
  );
});

test("keeps the comparison playback button visible while playback is active", () => {
  assert.equal(
    shouldShowComparisonPlaybackButton({
      canPlay: false,
      isPlaying: true,
    }),
    true
  );
  assert.equal(
    shouldShowComparisonPlaybackButton({
      canPlay: false,
      isPlaying: false,
    }),
    false
  );
  assert.equal(
    shouldShowComparisonPlaybackButton({
      canPlay: true,
      isPlaying: false,
    }),
    true
  );
  assert.equal(
    shouldShowComparisonPlaybackButton({
      hasComparison: true,
      canPlay: false,
      isPlaying: false,
    }),
    true
  );
});

test("keeps a comparison session after playback changes the current forecast times", () => {
  assert.equal(
    shouldKeepComparisonState({
      isAligned: false,
      config: { isComparisonPlaying: true },
    }),
    true
  );
  assert.equal(
    shouldKeepComparisonState({
      isAligned: false,
      config: { comparisonPlaybackSession: true },
    }),
    true
  );
  assert.equal(
    shouldKeepComparisonState({
      isAligned: false,
      config: { isComparisonPlaying: false, comparisonPlaybackSession: false },
    }),
    false
  );
});

test("selects only frames that belong to the comparison playback", () => {
  assert.equal(isComparisonFrameSelected(1, comparison), true);
  assert.equal(isComparisonFrameSelected(2, comparison), true);
  assert.equal(isComparisonFrameSelected(3, comparison), false);
});

test("does not restart comparison animation after the global play state is paused", () => {
  assert.equal(
    shouldRunComparisonAnimation({
      isComparisonPlaying: true,
      isComparisonFrame: true,
      allFramesLoaded: true,
    }),
    true
  );
  assert.equal(
    shouldRunComparisonAnimation({
      isComparisonPlaying: false,
      isComparisonFrame: true,
      allFramesLoaded: true,
    }),
    false
  );
  assert.equal(
    shouldRunComparisonAnimation({
      isComparisonPlaying: true,
      isComparisonFrame: true,
      allFramesLoaded: false,
    }),
    false
  );
});

test("starts comparison animation only once while the loaded playback state remains stable", () => {
  const readyReference = {
    isComparisonPlaying: true,
    isComparisonFrame: true,
    allFramesLoaded: true,
    isReference: true,
    syncWithReference: true,
  };

  assert.equal(
    shouldStartComparisonAnimation({
      ...readyReference,
      alreadyStarted: false,
    }),
    true
  );
  assert.equal(
    shouldStartComparisonAnimation({
      ...readyReference,
      alreadyStarted: true,
    }),
    false
  );
  assert.equal(
    shouldStartComparisonAnimation({
      ...readyReference,
      isReference: false,
      alreadyStarted: false,
    }),
    false
  );
});

test("does not write playing state back after a playback mode has been paused", () => {
  assert.deepEqual(
    getAnimationFrameState({
      animationMode: null,
      isAllPlaying: false,
      isComparisonPlaying: false,
      isPlaying: true,
      forecastTime: "003",
      frameForecastTime: "003",
      frameIsPlaying: false,
    }),
    { shouldSync: false, isPlaying: false }
  );

  assert.deepEqual(
    getAnimationFrameState({
      animationMode: "comparison",
      isAllPlaying: false,
      isComparisonPlaying: false,
      isPlaying: true,
      forecastTime: "006",
      frameForecastTime: "006",
      frameIsPlaying: false,
    }),
    { shouldSync: false, isPlaying: false }
  );

  assert.deepEqual(
    getAnimationFrameState({
      animationMode: "individual",
      isPlaying: true,
      forecastTime: "006",
      frameForecastTime: "003",
      frameIsPlaying: false,
    }),
    { shouldSync: true, isPlaying: true }
  );
});

test("ignores animation ticks from an interval that was paused or replaced", () => {
  assert.equal(
    isAnimationSessionCurrent({ sessionId: 4, currentSessionId: 4 }),
    true
  );
  assert.equal(
    isAnimationSessionCurrent({ sessionId: 3, currentSessionId: 4 }),
    false
  );
});

test("stops every comparison frame when the shared comparison state is paused", () => {
  assert.equal(
    shouldStopComparisonAnimation({
      isComparisonPlaying: false,
      isComparisonFrame: true,
    }),
    true
  );
  assert.equal(
    shouldStopComparisonAnimation({
      isComparisonPlaying: true,
      isComparisonFrame: false,
    }),
    true
  );
  assert.equal(
    shouldStopComparisonAnimation({
      isComparisonPlaying: true,
      isComparisonFrame: true,
    }),
    false
  );
  assert.equal(
    shouldStopComparisonAnimation({
      isComparisonPlaying: false,
      isComparisonFrame: true,
      animationMode: "individual",
    }),
    false
  );
});

test("stops an individual interval when its frame enters a comparison session", () => {
  assert.equal(
    shouldStopIndividualAnimationForComparison({
      isComparisonFrame: true,
      comparisonPlaybackSession: true,
      animationMode: "individual",
    }),
    true
  );
  assert.equal(
    shouldStopIndividualAnimationForComparison({
      isComparisonFrame: true,
      comparisonPlaybackSession: false,
      animationMode: "individual",
    }),
    false
  );
  assert.equal(
    shouldStopIndividualAnimationForComparison({
      isComparisonFrame: true,
      comparisonPlaybackSession: false,
      isComparisonPlaying: true,
      animationMode: "individual",
    }),
    true
  );
  assert.equal(
    shouldStopIndividualAnimationForComparison({
      isComparisonFrame: false,
      comparisonPlaybackSession: true,
      animationMode: "individual",
    }),
    false
  );
});

test("keeps independent playback isolated across six visible frames", () => {
  const comparisonFrameIds = new Set([2, 4, 6]);
  const shouldStopByFrame = Array.from({ length: 6 }, (_, index) =>
    shouldStopIndividualAnimationForComparison({
      isComparisonFrame: comparisonFrameIds.has(index + 1),
      comparisonPlaybackSession: true,
      animationMode: "individual",
    })
  );

  assert.deepEqual(shouldStopByFrame, [false, true, false, true, false, true]);
});

test("commits only current individual starts that do not conflict with global playback", () => {
  assert.equal(
    canCommitIndividualAnimationStart({
      isRequestCurrent: true,
      isMounted: true,
    }),
    true
  );
  assert.equal(
    canCommitIndividualAnimationStart({
      isRequestCurrent: false,
      isMounted: true,
    }),
    false
  );
  assert.equal(
    canCommitIndividualAnimationStart({
      isRequestCurrent: true,
      isMounted: true,
      isAllPlaying: true,
    }),
    false
  );
  assert.equal(
    canCommitIndividualAnimationStart({
      isRequestCurrent: true,
      isMounted: true,
      isComparisonFrame: true,
      comparisonPlaybackSession: true,
    }),
    false
  );
  assert.equal(
    canCommitIndividualAnimationStart({
      isRequestCurrent: true,
      isMounted: true,
      isComparisonFrame: false,
      isComparisonPlaying: true,
    }),
    true
  );
});

test("maps a reference valid time to the exact forecast step of another run", () => {
  assert.equal(
    getComparisonFrameForecastTime({
      frame: comparisonFramesWithDifferentRuns[1],
      model: comparisonModels[1],
      validTime: "2026-12-09T12:00:00.000Z",
    }),
    "006"
  );
});

test("uses the reference cadence without requiring an exact common valid time", () => {
  assert.equal(
    getNextComparisonForecastTime({
      frames: comparisonFramesWithDifferentRuns,
      models: comparisonModels,
      quantityFrames: 2,
      comparison: {
        active: true,
        frameIds: [1, 2],
        anchorFrameId: 1,
      },
      currentForecastTime: "000",
    }),
    "003"
  );
});

test("advances through consecutive common targets when runs have different offsets", () => {
  const frames = [
    {
      ...comparisonFramesWithDifferentRuns[0],
      forecastTime: "003",
    },
    {
      ...comparisonFramesWithDifferentRuns[1],
      init: "2026-12-08 12z",
      forecastTime: "039",
    },
  ];
  const comparisonState = {
    active: true,
    frameIds: [1, 2],
    anchorFrameId: 1,
  };
  const offsetModels = [
    comparisonModels[0],
    { ...comparisonModels[1], periodHours: 3 },
  ];

  const firstNext = getNextComparisonForecastTime({
    frames,
    models: offsetModels,
    quantityFrames: 2,
    comparison: comparisonState,
    currentForecastTime: "003",
  });
  const secondNext = getNextComparisonForecastTime({
    frames,
    models: offsetModels,
    quantityFrames: 2,
    comparison: comparisonState,
    currentForecastTime: firstNext,
  });

  assert.equal(firstNext, "006");
  assert.equal(secondNext, "009");
});

test("aligns compared frames to the reference forecast step when synchronization is enabled", () => {
  const frames = [
    {
      ...comparisonFramesWithDifferentRuns[0],
      forecastTime: "003",
    },
    {
      ...comparisonFramesWithDifferentRuns[1],
      init: "2026-12-08 12z",
      forecastTime: "039",
    },
  ];
  const comparisonState = {
    active: true,
    frameIds: [1, 2],
    anchorFrameId: 1,
  };
  const offsetModels = [
    comparisonModels[0],
    { ...comparisonModels[1], periodHours: 3 },
  ];

  const nextFrames = synchronizeComparisonFrames({
    frames: frames.map((frame) => ({
      ...frame,
      forecastTime: frame.id === 2 ? "000" : frame.forecastTime,
      isPlaying: true,
    })),
    models: offsetModels,
    comparison: comparisonState,
    quantityFrames: 2,
    syncWithReference: true,
  });

  assert.equal(nextFrames[0].forecastTime, "003");
  assert.equal(nextFrames[1].forecastTime, "003");
  assert.equal(nextFrames[1].isPlaying, true);
});

test("aligns every compared frame before any animation starts", () => {
  const frames = [
    { ...comparisonFramesWithDifferentRuns[0], forecastTime: "006" },
    { ...comparisonFramesWithDifferentRuns[1], forecastTime: "000" },
    {
      id: 3,
      model: "OTHER",
      product: "t_2m",
      region: "ams",
      init: "2026-12-11 00z",
      forecastTime: "012",
    },
  ];
  const nextFrames = synchronizeComparisonFrames({
    frames,
    models: comparisonModels,
    comparison: {
      active: true,
      frameIds: [1, 2, 3],
      anchorFrameId: 1,
    },
    quantityFrames: 3,
    syncWithReference: true,
  });

  assert.deepEqual(
    nextFrames.map((frame) => frame.forecastTime),
    ["006", "006", "006"]
  );
});

test("uses the next available forecast step when a model has a different cadence", () => {
  assert.equal(
    getComparisonFrameForecastTimeByReference({
      frame: comparisonFramesWithDifferentRuns[1],
      model: comparisonModels[1],
      referenceForecastTime: "003",
    }),
    "006"
  );
});

test("does not alter compared frames when reference synchronization is disabled", () => {
  const frames = [
    { ...comparisonFramesWithDifferentRuns[0], forecastTime: "003" },
    { ...comparisonFramesWithDifferentRuns[1], forecastTime: "000" },
  ];

  const nextFrames = synchronizeComparisonFrames({
    frames,
    models: comparisonModels,
    comparison: { active: true, frameIds: [1, 2], anchorFrameId: 1 },
    quantityFrames: 2,
    syncWithReference: false,
  });

  assert.strictEqual(nextFrames, frames);
});

test("toggles reference synchronization without discarding comparison frames", () => {
  const comparison = { active: true, frameIds: [1, 2, 3], anchorFrameId: 1 };
  const config = {
    comparison,
    comparisonSyncWithReference: true,
    isComparisonPlaying: true,
    comparisonFramesWithImagesLoaded: [1, 2, 3],
    comparisonPlaybackSession: true,
  };

  const disabled = getComparisonSyncUpdate({ config, enabled: false });

  assert.equal(disabled.comparisonSyncWithReference, false);
  assert.equal(disabled.isComparisonPlaying, false);
  assert.deepEqual(disabled.comparisonFramesWithImagesLoaded, []);
  assert.equal(disabled.comparisonPlaybackSession, true);
  assert.strictEqual(disabled.comparison, comparison);
  assert.deepEqual(disabled.comparison.frameIds, [1, 2, 3]);

  const enabled = getComparisonSyncUpdate({
    config: { ...disabled, comparisonSyncWithReference: false },
    enabled: true,
  });
  assert.equal(enabled.comparisonSyncWithReference, true);
  assert.equal(enabled.comparisonPlaybackSession, true);
  assert.deepEqual(enabled.comparison.frameIds, [1, 2, 3]);

  const inactive = getComparisonSyncUpdate({
    config: { ...config, comparison: { active: false, frameIds: [] } },
    enabled: false,
  });
  assert.equal(inactive.comparisonPlaybackSession, false);
});
