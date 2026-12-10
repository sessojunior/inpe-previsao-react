import { getForecastValidTime } from "./forecastValidTime.js";

function formatForecastTime(value) {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) {
    return null;
  }

  if (numericValue === 0) {
    return "000";
  }

  const sign = numericValue < 0 ? "-" : "";
  return `${sign}${String(Math.abs(numericValue)).padStart(3, "0")}`;
}

function getFrameForecastHours(frame, model) {
  const product = model?.options?.products?.find(
    (item) => item.value === frame?.product
  );
  const turn = typeof frame?.init === "string" ? frame.init.slice(11, 13) : null;
  const turnPeriod = turn ? model?.periodsByTurn?.[turn] : null;
  const { periodStart, periodEnd, periodHours } = {
    periodStart:
      product?.periodStart ?? turnPeriod?.periodStart ?? model?.periodStart,
    periodEnd:
      turnPeriod?.periodEnd ?? product?.periodEnd ?? model?.periodEnd,
    periodHours:
      product?.periodHours ?? turnPeriod?.periodHours ?? model?.periodHours,
  };
  const start = Number(periodStart);
  const end = Number(periodEnd);
  const step = Number(periodHours);

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    !Number.isFinite(step) ||
    step <= 0 ||
    end < start
  ) {
    return [];
  }

  return Array.from(
    { length: Math.floor((end - start) / step) + 1 },
    (_, index) => formatForecastTime(start + index * step)
  );
}

export function isComparisonFrameSelected(frameId, comparison) {
  return Boolean(
    comparison?.active &&
      Array.isArray(comparison.frameIds) &&
      comparison.frameIds.includes(frameId)
  );
}

export function getComparisonFrameIds({
  frames = [],
  quantityFrames,
  comparison,
}) {
  if (!comparison?.active || !Array.isArray(comparison.frameIds)) {
    return [];
  }

  const visibleFrameIds = new Set(
    frames
      .filter((frame) => frame.id <= quantityFrames)
      .map((frame) => frame.id)
  );

  return comparison.frameIds.filter(
    (frameId, index, frameIds) =>
      Number.isInteger(frameId) &&
      visibleFrameIds.has(frameId) &&
      frameIds.indexOf(frameId) === index
  );
}

export function canStartComparisonPlayback({
  frames = [],
  quantityFrames,
  comparison,
  models = [],
}) {
  const frameIds = getComparisonFrameIds({
    frames,
    quantityFrames,
    comparison,
  });

  if (frameIds.length < 2) {
    return false;
  }

  const frameById = new Map(frames.map((frame) => [frame.id, frame]));

  if (Array.isArray(models) && models.length > 0) {
    const modelByValue = new Map(models.map((model) => [model.value, model]));
    const referenceFrame = frameById.get(comparison.anchorFrameId ?? frameIds[0]);
    const referenceValidTime = getForecastValidTime(
      referenceFrame?.init,
      referenceFrame?.forecastTime
    );

    if (!referenceValidTime) {
      return false;
    }

    return frameIds.every((frameId) => {
      const frame = frameById.get(frameId);
      const model = modelByValue.get(frame?.model);
      return Boolean(
        frame &&
          model &&
          getComparisonFrameForecastTime({
            frame,
            model,
            validTime: referenceValidTime,
          })
      );
    });
  }

  return frameIds.every((frameId) => {
    const frame = frameById.get(frameId);
    return Boolean(
      frame?.init &&
        frame.forecastTime !== null &&
        frame.forecastTime !== undefined
    );
  });
}

export function areComparisonFramesReady({
  frames = [],
  quantityFrames,
  comparison,
  loadedFrameIds = [],
  models = [],
}) {
  if (
    !canStartComparisonPlayback({
      frames,
      quantityFrames,
      comparison,
      models,
    })
  ) {
    return false;
  }

  const frameIds = getComparisonFrameIds({
    frames,
    quantityFrames,
    comparison,
  });
  const loadedIds = new Set(loadedFrameIds);
  return frameIds.every((frameId) => loadedIds.has(frameId));
}

export function isComparisonPlaybackActive({
  config,
  frames,
  quantityFrames,
  comparison,
  models = [],
}) {
  if (!config?.isComparisonPlaying) {
    return false;
  }

  const frameIds = getComparisonFrameIds({
    frames,
    quantityFrames,
    comparison,
  });
  if (
    !areComparisonFramesReady({
      frames,
      quantityFrames,
      comparison,
      loadedFrameIds: config.comparisonFramesWithImagesLoaded,
      models,
    })
  ) {
    return false;
  }

  const frameById = new Map(frames.map((frame) => [frame.id, frame]));
  return frameIds.every((frameId) => frameById.get(frameId)?.isPlaying);
}

export function getComparisonPlaybackButtonMode(config) {
  return config?.isComparisonPlaying ? "pause" : "play";
}

export function getComparisonSyncUpdate({ config, enabled }) {
  return {
    ...config,
    comparisonSyncWithReference: Boolean(enabled),
    isComparisonPlaying: false,
    comparisonFramesWithImagesLoaded: [],
    comparisonPlaybackSession: Boolean(config?.comparison?.active),
  };
}

export function shouldShowComparisonPlaybackButton({
  hasComparison = false,
  canPlay = false,
  isPlaying = false,
}) {
  return hasComparison || canPlay || isPlaying;
}

export function shouldKeepComparisonState({
  isAligned = false,
  config,
}) {
  return Boolean(
    isAligned ||
      config?.isComparisonPlaying ||
      config?.comparisonPlaybackSession
  );
}

export function shouldRunComparisonAnimation({
  isComparisonPlaying = false,
  isComparisonFrame = false,
  allFramesLoaded = false,
}) {
  return Boolean(
    isComparisonPlaying && isComparisonFrame && allFramesLoaded
  );
}

export function shouldStartComparisonAnimation({
  isComparisonPlaying = false,
  isComparisonFrame = false,
  allFramesLoaded = false,
  isReference = false,
  syncWithReference = true,
  alreadyStarted = false,
}) {
  return Boolean(
    shouldRunComparisonAnimation({
      isComparisonPlaying,
      isComparisonFrame,
      allFramesLoaded,
    }) &&
      !alreadyStarted &&
      (!syncWithReference || isReference)
  );
}

export function getAnimationFrameState({
  animationMode = null,
  isAllPlaying = false,
  isComparisonPlaying = false,
  isPlaying = false,
  forecastTime,
  frameForecastTime,
  frameIsPlaying = false,
}) {
  const animationActive = Boolean(
    animationMode || isAllPlaying || isComparisonPlaying
  );
  const nextIsPlaying = animationActive ? Boolean(isPlaying) : false;

  return {
    shouldSync:
      forecastTime !== frameForecastTime ||
      nextIsPlaying !== Boolean(frameIsPlaying),
    isPlaying: nextIsPlaying,
  };
}

export function shouldStopComparisonAnimation({
  isComparisonPlaying = false,
  isComparisonFrame = false,
  animationMode = null,
}) {
  if (animationMode && animationMode !== "comparison") {
    return false;
  }

  return !isComparisonPlaying || !isComparisonFrame;
}

export function isAnimationSessionCurrent({ sessionId, currentSessionId }) {
  return sessionId === currentSessionId;
}

export function getComparisonFrameForecastTime({ frame, model, validTime }) {
  if (!frame?.init || !model || !validTime) {
    return null;
  }

  return (
    getFrameForecastHours(frame, model).find(
      (forecastTime) => getForecastValidTime(frame.init, forecastTime) === validTime
    ) ?? null
  );
}

export function getNextComparisonForecastTime({
  frames = [],
  models = [],
  quantityFrames,
  comparison,
  currentForecastTime,
}) {
  const frameIds = getComparisonFrameIds({
    frames,
    quantityFrames,
    comparison,
  });
  if (frameIds.length < 2) {
    return currentForecastTime ?? null;
  }

  const frameById = new Map(frames.map((frame) => [frame.id, frame]));
  const modelByValue = new Map(models.map((model) => [model.value, model]));
  const referenceFrameId = comparison.anchorFrameId ?? frameIds[0];
  const referenceFrame = frameById.get(referenceFrameId);
  const referenceModel = modelByValue.get(referenceFrame?.model);
  const referenceHours = getFrameForecastHours(referenceFrame, referenceModel);

  if (referenceHours.length === 0) {
    return currentForecastTime ?? null;
  }

  const currentIndex = referenceHours.indexOf(currentForecastTime);
  const startIndex = currentIndex < 0 ? -1 : currentIndex;

  for (let offset = 1; offset <= referenceHours.length; offset += 1) {
    const candidateForecastTime =
      referenceHours[(startIndex + offset) % referenceHours.length];
    const validTime = getForecastValidTime(
      referenceFrame?.init,
      candidateForecastTime
    );

    if (
      validTime &&
      frameIds.every((frameId) =>
        getComparisonFrameForecastTime({
          frame: frameById.get(frameId),
          model: modelByValue.get(frameById.get(frameId)?.model),
          validTime,
        })
      )
    ) {
      return candidateForecastTime;
    }
  }

  return currentForecastTime ?? null;
}
