import assert from "node:assert/strict";
import test from "node:test";

import {
  PLAYBACK_STATUS,
  commitIndividualPlayback,
  createPlaybackState,
  getFramePlayback,
  getPlaybackToken,
  isPlaybackStatusActive,
  isPlaybackTokenCurrent,
  markAllFrameLoaded,
  markComparisonFrameLoaded,
  pauseAllPlayback,
  pauseComparisonPlayback,
  pauseIndividualPlayback,
  requestIndividualPlayback,
  startAllPlayback,
  startComparisonPlayback,
} from "../src/lib/playbackController.js";

const sixFrameIds = [1, 2, 3, 4, 5, 6];

function playIndividual(state, frameId) {
  const request = requestIndividualPlayback(state, frameId);
  assert.equal(request.accepted, true);
  return commitIndividualPlayback(request.state, {
    frameId,
    requestId: request.requestId,
  });
}

test("isolates individual playback for six frames", () => {
  let state = createPlaybackState(sixFrameIds);
  state = playIndividual(state, 1);
  state = playIndividual(state, 3);
  state = playIndividual(state, 6);

  assert.equal(getFramePlayback(state, 1).mode, "individual");
  assert.equal(getFramePlayback(state, 1).status, PLAYBACK_STATUS.PLAYING);
  assert.equal(getFramePlayback(state, 3).status, PLAYBACK_STATUS.PLAYING);
  assert.equal(getFramePlayback(state, 6).status, PLAYBACK_STATUS.PLAYING);
  assert.equal(getFramePlayback(state, 2).status, PLAYBACK_STATUS.IDLE);

  state = pauseIndividualPlayback(state, 3);

  assert.equal(getFramePlayback(state, 1).status, PLAYBACK_STATUS.PLAYING);
  assert.equal(getFramePlayback(state, 3).status, PLAYBACK_STATUS.IDLE);
  assert.equal(getFramePlayback(state, 6).status, PLAYBACK_STATUS.PLAYING);
});

test("runs comparison only on selected frames while unrelated individual frames continue", () => {
  let state = createPlaybackState(sixFrameIds);
  state = playIndividual(state, 1);
  state = playIndividual(state, 5);

  const comparison = startComparisonPlayback(state, [2, 4, 6]);
  state = comparison.state;

  assert.equal(comparison.accepted, true);
  assert.equal(getFramePlayback(state, 1).mode, "individual");
  assert.equal(getFramePlayback(state, 1).status, PLAYBACK_STATUS.PLAYING);
  assert.equal(getFramePlayback(state, 5).status, PLAYBACK_STATUS.PLAYING);
  assert.equal(getFramePlayback(state, 2).status, PLAYBACK_STATUS.LOADING);
  assert.equal(getFramePlayback(state, 4).status, PLAYBACK_STATUS.LOADING);

  state = markComparisonFrameLoaded(state, {
    frameId: 2,
    sessionId: comparison.sessionId,
  });
  state = markComparisonFrameLoaded(state, {
    frameId: 4,
    sessionId: comparison.sessionId,
  });
  state = markComparisonFrameLoaded(state, {
    frameId: 6,
    sessionId: comparison.sessionId,
  });

  assert.equal(getFramePlayback(state, 2).mode, "comparison");
  assert.equal(getFramePlayback(state, 2).status, PLAYBACK_STATUS.PLAYING);
  assert.equal(getFramePlayback(state, 4).status, PLAYBACK_STATUS.PLAYING);
  assert.equal(getFramePlayback(state, 6).status, PLAYBACK_STATUS.PLAYING);
  assert.equal(getFramePlayback(state, 1).status, PLAYBACK_STATUS.PLAYING);
  assert.equal(getFramePlayback(state, 5).status, PLAYBACK_STATUS.PLAYING);
});

test("allows an unrelated individual request while comparison is active", () => {
  let state = createPlaybackState(sixFrameIds);
  const comparison = startComparisonPlayback(state, [2, 4]);
  state = comparison.state;

  const request = requestIndividualPlayback(state, 6);
  assert.equal(request.accepted, true);

  state = commitIndividualPlayback(request.state, {
    frameId: 6,
    requestId: request.requestId,
  });

  assert.equal(getFramePlayback(state, 6).mode, "individual");
  assert.equal(getFramePlayback(state, 6).status, PLAYBACK_STATUS.PLAYING);
  assert.equal(getFramePlayback(state, 2).mode, "comparison");
});

test("pausing comparison releases only comparison-owned frames", () => {
  let state = createPlaybackState(sixFrameIds);
  state = playIndividual(state, 1);
  const comparison = startComparisonPlayback(state, [2, 3]);
  state = comparison.state;
  state = markComparisonFrameLoaded(state, {
    frameId: 2,
    sessionId: comparison.sessionId,
  });
  state = markComparisonFrameLoaded(state, {
    frameId: 3,
    sessionId: comparison.sessionId,
  });

  state = pauseComparisonPlayback(state);

  assert.equal(getFramePlayback(state, 1).status, PLAYBACK_STATUS.PLAYING);
  assert.equal(getFramePlayback(state, 2).status, PLAYBACK_STATUS.IDLE);
  assert.equal(getFramePlayback(state, 3).status, PLAYBACK_STATUS.IDLE);
  assert.equal(state.comparison.status, PLAYBACK_STATUS.PAUSED);
});

test("keeps comparison ownership isolated from a general pause transition", () => {
  let state = createPlaybackState(sixFrameIds);
  const comparison = startComparisonPlayback(state, [2, 3]);
  state = comparison.state;
  state = markComparisonFrameLoaded(state, {
    frameId: 2,
    sessionId: comparison.sessionId,
  });
  state = markComparisonFrameLoaded(state, {
    frameId: 3,
    sessionId: comparison.sessionId,
  });

  state = pauseAllPlayback(state);

  assert.equal(state.comparison.status, PLAYBACK_STATUS.PLAYING);
  assert.equal(getFramePlayback(state, 2).mode, "comparison");
  assert.equal(getFramePlayback(state, 3).mode, "comparison");
});

test("pausing an inactive comparison does not change another playback owner", () => {
  let state = createPlaybackState(sixFrameIds);
  const all = startAllPlayback(state, [1, 2]);
  state = all.state;
  state = markAllFrameLoaded(state, {
    frameId: 1,
    sessionId: all.sessionId,
  });
  state = markAllFrameLoaded(state, {
    frameId: 2,
    sessionId: all.sessionId,
  });

  const paused = pauseComparisonPlayback(state);

  assert.strictEqual(paused, state);
  assert.equal(paused.all.status, PLAYBACK_STATUS.PLAYING);
  assert.equal(paused.comparison.status, PLAYBACK_STATUS.IDLE);
});

test("invalidates a stale frame timer token after pause and restart", () => {
  let state = createPlaybackState(sixFrameIds);
  state = playIndividual(state, 2);
  const firstToken = getFramePlayback(state, 2);

  state = pauseIndividualPlayback(state, 2);
  assert.equal(
    isPlaybackTokenCurrent(firstToken, getFramePlayback(state, 2)),
    false
  );

  state = playIndividual(state, 2);
  const secondToken = getFramePlayback(state, 2);

  assert.notEqual(getPlaybackToken(firstToken), getPlaybackToken(secondToken));
  assert.equal(isPlaybackTokenCurrent(firstToken, secondToken), false);
  assert.equal(isPlaybackTokenCurrent(secondToken, secondToken), true);
});

test("invalidates both individual timers across comparison play and pause", () => {
  let state = createPlaybackState(sixFrameIds);
  state = playIndividual(state, 1);
  state = playIndividual(state, 2);
  const individualToken1 = getFramePlayback(state, 1);
  const individualToken2 = getFramePlayback(state, 2);

  const comparison = startComparisonPlayback(state, [1, 2]);
  state = comparison.state;
  state = markComparisonFrameLoaded(state, {
    frameId: 1,
    sessionId: comparison.sessionId,
  });
  state = markComparisonFrameLoaded(state, {
    frameId: 2,
    sessionId: comparison.sessionId,
  });
  const comparisonToken1 = getFramePlayback(state, 1);
  const comparisonToken2 = getFramePlayback(state, 2);

  assert.equal(isPlaybackTokenCurrent(individualToken1, comparisonToken1), false);
  assert.equal(isPlaybackTokenCurrent(individualToken2, comparisonToken2), false);

  state = pauseComparisonPlayback(state);

  assert.equal(
    isPlaybackTokenCurrent(comparisonToken1, getFramePlayback(state, 1)),
    false
  );
  assert.equal(
    isPlaybackTokenCurrent(comparisonToken2, getFramePlayback(state, 2)),
    false
  );
  assert.equal(getFramePlayback(state, 1).status, PLAYBACK_STATUS.IDLE);
  assert.equal(getFramePlayback(state, 2).status, PLAYBACK_STATUS.IDLE);
});

test("rejects an individual start on a frame owned by active comparison", () => {
  let state = createPlaybackState(sixFrameIds);
  const comparison = startComparisonPlayback(state, [2, 4]);
  state = comparison.state;

  const request = requestIndividualPlayback(state, 2);

  assert.equal(request.accepted, false);
  assert.strictEqual(request.state, state);
});

test("invalidates a stale individual request after pause", () => {
  const state = createPlaybackState(sixFrameIds);
  const request = requestIndividualPlayback(state, 2);
  const paused = pauseIndividualPlayback(request.state, 2);
  const committed = commitIndividualPlayback(paused, {
    frameId: 2,
    requestId: request.requestId,
  });

  assert.equal(getFramePlayback(committed, 2).status, PLAYBACK_STATUS.IDLE);
});

test("ignores a loaded frame from an older comparison session", () => {
  let state = createPlaybackState(sixFrameIds);
  const first = startComparisonPlayback(state, [2, 4]);
  state = first.state;
  state = pauseComparisonPlayback(state);
  const second = startComparisonPlayback(state, [2, 4]);
  state = second.state;

  state = markComparisonFrameLoaded(state, {
    frameId: 2,
    sessionId: first.sessionId,
  });

  assert.equal(state.comparison.loadedFrameIds.length, 0);

  state = markComparisonFrameLoaded(state, {
    frameId: 2,
    sessionId: second.sessionId,
  });
  assert.deepEqual(state.comparison.loadedFrameIds, [2]);
});

test("mode all takes ownership of every visible frame and releases it on pause", () => {
  let state = createPlaybackState(sixFrameIds);
  state = playIndividual(state, 1);
  const all = startAllPlayback(state, sixFrameIds);
  state = all.state;

  assert.equal(all.accepted, true);
  assert.equal(getFramePlayback(state, 1).mode, "all");
  assert.equal(getFramePlayback(state, 6).status, PLAYBACK_STATUS.LOADING);

  for (const frameId of sixFrameIds) {
    state = markAllFrameLoaded(state, {
      frameId,
      sessionId: all.sessionId,
    });
  }

  assert.equal(getFramePlayback(state, 4).status, PLAYBACK_STATUS.PLAYING);
  state = pauseAllPlayback(state);
  assert.equal(getFramePlayback(state, 1).status, PLAYBACK_STATUS.IDLE);
  assert.equal(getFramePlayback(state, 6).status, PLAYBACK_STATUS.IDLE);
});

test("global pause also invalidates independent playback on hidden or visible frames", () => {
  let state = createPlaybackState(sixFrameIds);
  state = playIndividual(state, 2);
  state = playIndividual(state, 6);

  state = pauseAllPlayback(state);

  for (const frameId of sixFrameIds) {
    assert.equal(getFramePlayback(state, frameId).status, PLAYBACK_STATUS.IDLE);
  }
});

test("all playback clears stale individual ownership outside the visible layout", () => {
  let state = createPlaybackState(sixFrameIds);
  state = playIndividual(state, 6);

  const all = startAllPlayback(state, [1, 2]);
  state = all.state;

  assert.equal(getFramePlayback(state, 6).status, PLAYBACK_STATUS.IDLE);
  assert.equal(getFramePlayback(state, 1).mode, "all");
});

test("reports only loading and playing as active playback statuses", () => {
  assert.equal(isPlaybackStatusActive(PLAYBACK_STATUS.LOADING), true);
  assert.equal(isPlaybackStatusActive(PLAYBACK_STATUS.PLAYING), true);
  assert.equal(isPlaybackStatusActive(PLAYBACK_STATUS.PAUSED), false);
  assert.equal(isPlaybackStatusActive(PLAYBACK_STATUS.IDLE), false);
});
