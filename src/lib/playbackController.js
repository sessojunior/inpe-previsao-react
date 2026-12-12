export const PLAYBACK_STATUS = Object.freeze({
  IDLE: "idle",
  LOADING: "loading",
  PLAYING: "playing",
  PAUSED: "paused",
});

const ACTIVE_STATUSES = new Set([
  PLAYBACK_STATUS.LOADING,
  PLAYBACK_STATUS.PLAYING,
]);

function normalizeFrameIds(frameIds = []) {
  return frameIds.filter(
    (frameId, index, values) =>
      Number.isInteger(frameId) && values.indexOf(frameId) === index
  );
}

function createIndividualFrameState() {
  return {
    status: PLAYBACK_STATUS.IDLE,
    requestId: 0,
  };
}

function createIndividualFrames(frameIds) {
  return Object.fromEntries(
    normalizeFrameIds(frameIds).map((frameId) => [
      frameId,
      createIndividualFrameState(),
    ])
  );
}

function getIndividualFrameState(state, frameId) {
  return state.individualByFrameId[frameId] ?? createIndividualFrameState();
}

function updateIndividualFrame(state, frameId, updates) {
  return {
    ...state,
    individualByFrameId: {
      ...state.individualByFrameId,
      [frameId]: {
        ...getIndividualFrameState(state, frameId),
        ...updates,
      },
    },
  };
}

function stopIndividualFrames(state, frameIds) {
  return normalizeFrameIds(frameIds).reduce(
    (nextState, frameId) => {
      const current = getIndividualFrameState(nextState, frameId);
      return updateIndividualFrame(nextState, frameId, {
        status: PLAYBACK_STATUS.IDLE,
        requestId: current.requestId + 1,
      });
    },
    state
  );
}

function createComparisonPlayback(sessionId = 0) {
  return {
    status: PLAYBACK_STATUS.IDLE,
    sessionId,
    frameIds: [],
    loadedFrameIds: [],
  };
}

function createAllPlayback(sessionId = 0) {
  return {
    status: PLAYBACK_STATUS.IDLE,
    sessionId,
    frameIds: [],
    loadedFrameIds: [],
  };
}

export function createPlaybackState(frameIds = []) {
  return {
    individualByFrameId: createIndividualFrames(frameIds),
    comparison: createComparisonPlayback(),
    all: createAllPlayback(),
  };
}

export function isPlaybackStatusActive(status) {
  return ACTIVE_STATUSES.has(status);
}

export function getPlaybackToken(playback) {
  if (!playback?.mode) {
    return null;
  }

  const token =
    playback.mode === "individual"
      ? playback.requestId
      : playback.sessionId;

  return `${playback.mode}:${token ?? "none"}`;
}

export function isPlaybackTokenCurrent(expectedPlayback, currentPlayback) {
  return Boolean(
    expectedPlayback &&
      currentPlayback &&
      expectedPlayback.mode === currentPlayback.mode &&
      getPlaybackToken(expectedPlayback) === getPlaybackToken(currentPlayback)
  );
}

export function getFramePlayback(state, frameId) {
  if (
    isPlaybackStatusActive(state.all.status) &&
    state.all.frameIds.includes(frameId)
  ) {
    return {
      mode: "all",
      status: state.all.status,
      sessionId: state.all.sessionId,
      requestId: null,
    };
  }

  if (
    isPlaybackStatusActive(state.comparison.status) &&
    state.comparison.frameIds.includes(frameId)
  ) {
    return {
      mode: "comparison",
      status: state.comparison.status,
      sessionId: state.comparison.sessionId,
      requestId: null,
    };
  }

  const individual = getIndividualFrameState(state, frameId);
  return {
    mode: "individual",
    status: individual.status,
    sessionId: null,
    requestId: individual.requestId,
  };
}

export function requestIndividualPlayback(state, frameId) {
  const current = getIndividualFrameState(state, frameId);
  const comparisonOwnsFrame =
    isPlaybackStatusActive(state.comparison.status) &&
    state.comparison.frameIds.includes(frameId);

  if (
    !Number.isInteger(frameId) ||
    state.all.status !== PLAYBACK_STATUS.IDLE ||
    comparisonOwnsFrame
  ) {
    return { state, accepted: false, requestId: null };
  }

  let nextState = state;
  if (
    state.comparison.status === PLAYBACK_STATUS.PAUSED &&
    state.comparison.frameIds.includes(frameId)
  ) {
    nextState = {
      ...nextState,
      comparison: {
        ...nextState.comparison,
        status: PLAYBACK_STATUS.IDLE,
        sessionId: nextState.comparison.sessionId + 1,
        frameIds: [],
        loadedFrameIds: [],
      },
    };
  }

  const requestId = current.requestId + 1;
  nextState = updateIndividualFrame(nextState, frameId, {
    status: PLAYBACK_STATUS.LOADING,
    requestId,
  });

  return { state: nextState, accepted: true, requestId };
}

export function commitIndividualPlayback(state, { frameId, requestId }) {
  const current = getIndividualFrameState(state, frameId);
  if (
    current.status !== PLAYBACK_STATUS.LOADING ||
    current.requestId !== requestId ||
    state.all.status !== PLAYBACK_STATUS.IDLE ||
    (isPlaybackStatusActive(state.comparison.status) &&
      state.comparison.frameIds.includes(frameId))
  ) {
    return state;
  }

  return updateIndividualFrame(state, frameId, {
    status: PLAYBACK_STATUS.PLAYING,
  });
}

export function pauseIndividualPlayback(state, frameId) {
  const current = getIndividualFrameState(state, frameId);
  return updateIndividualFrame(state, frameId, {
    status: PLAYBACK_STATUS.IDLE,
    requestId: current.requestId + 1,
  });
}

export function startComparisonPlayback(state, frameIds) {
  const normalizedFrameIds = normalizeFrameIds(frameIds);
  if (normalizedFrameIds.length < 2) {
    return { state, accepted: false, sessionId: null };
  }

  const sessionId = state.comparison.sessionId + 1;
  let nextState = stopIndividualFrames(state, normalizedFrameIds);
  nextState = {
    ...nextState,
    all: {
      ...nextState.all,
      status: PLAYBACK_STATUS.IDLE,
      sessionId: nextState.all.sessionId + 1,
      frameIds: [],
      loadedFrameIds: [],
    },
    comparison: {
      status: PLAYBACK_STATUS.LOADING,
      sessionId,
      frameIds: normalizedFrameIds,
      loadedFrameIds: [],
    },
  };

  return { state: nextState, accepted: true, sessionId };
}

export function markComparisonFrameLoaded(state, { frameId, sessionId }) {
  const comparison = state.comparison;
  if (
    comparison.status !== PLAYBACK_STATUS.LOADING ||
    comparison.sessionId !== sessionId ||
    !comparison.frameIds.includes(frameId) ||
    comparison.loadedFrameIds.includes(frameId)
  ) {
    return state;
  }

  const loadedFrameIds = [...comparison.loadedFrameIds, frameId];
  return {
    ...state,
    comparison: {
      ...comparison,
      status:
        loadedFrameIds.length === comparison.frameIds.length
          ? PLAYBACK_STATUS.PLAYING
          : PLAYBACK_STATUS.LOADING,
      loadedFrameIds,
    },
  };
}

export function pauseComparisonPlayback(state) {
  if (!isPlaybackStatusActive(state.comparison.status)) {
    return state;
  }

  const nextState = stopIndividualFrames(state, state.comparison.frameIds);
  return {
    ...nextState,
    comparison: {
      ...state.comparison,
      status: PLAYBACK_STATUS.PAUSED,
      sessionId: state.comparison.sessionId + 1,
      loadedFrameIds: [],
    },
  };
}

export function stopComparisonPlayback(state) {
  const nextState = stopIndividualFrames(state, state.comparison.frameIds);
  return {
    ...nextState,
    comparison: {
      ...state.comparison,
      status: PLAYBACK_STATUS.IDLE,
      sessionId: state.comparison.sessionId + 1,
      frameIds: [],
      loadedFrameIds: [],
    },
  };
}

export function startAllPlayback(state, frameIds) {
  const normalizedFrameIds = normalizeFrameIds(frameIds);
  if (normalizedFrameIds.length === 0) {
    return { state, accepted: false, sessionId: null };
  }

  const sessionId = state.all.sessionId + 1;
  const allIndividualFrameIds = Object.keys(state.individualByFrameId).map(
    Number
  );
  let nextState = stopIndividualFrames(state, allIndividualFrameIds);
  nextState = {
    ...nextState,
    individualByFrameId: Object.fromEntries(
      Object.entries(nextState.individualByFrameId).map(([frameId, frame]) => [
        frameId,
        normalizedFrameIds.includes(Number(frameId))
          ? {
              ...frame,
              status: PLAYBACK_STATUS.IDLE,
              requestId: frame.requestId + 1,
            }
          : frame,
      ])
    ),
    comparison: {
      ...nextState.comparison,
      status: PLAYBACK_STATUS.IDLE,
      sessionId: nextState.comparison.sessionId + 1,
      frameIds: [],
      loadedFrameIds: [],
    },
    all: {
      status: PLAYBACK_STATUS.LOADING,
      sessionId,
      frameIds: normalizedFrameIds,
      loadedFrameIds: [],
    },
  };

  return { state: nextState, accepted: true, sessionId };
}

export function markAllFrameLoaded(state, { frameId, sessionId }) {
  const all = state.all;
  if (
    all.status !== PLAYBACK_STATUS.LOADING ||
    all.sessionId !== sessionId ||
    !all.frameIds.includes(frameId) ||
    all.loadedFrameIds.includes(frameId)
  ) {
    return state;
  }

  const loadedFrameIds = [...all.loadedFrameIds, frameId];
  return {
    ...state,
    all: {
      ...all,
      status:
        loadedFrameIds.length === all.frameIds.length
          ? PLAYBACK_STATUS.PLAYING
          : PLAYBACK_STATUS.LOADING,
      loadedFrameIds,
    },
  };
}

export function pauseAllPlayback(state) {
  // "all" is a separate owner from comparison. Callers that own a comparison
  // must use pauseComparisonPlayback so independent modes cannot pause each
  // other as a side effect.
  const allIndividualFrameIds = Object.keys(state.individualByFrameId).map(
    Number
  );
  const nextState = stopIndividualFrames(state, allIndividualFrameIds);
  return {
    ...nextState,
    all: {
      ...state.all,
      status: PLAYBACK_STATUS.IDLE,
      sessionId: state.all.sessionId + 1,
      frameIds: [],
      loadedFrameIds: [],
    },
  };
}
