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
  syncWithReference = true,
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
  const referenceFrameId =
    comparison.anchorFrameId ?? frameIds[0] ?? null;
  const referenceFrame = frameById.get(referenceFrameId);
  if (!referenceFrame) {
    return false;
  }

  const hasCommonSelection = frameIds.every((frameId) => {
    const frame = frameById.get(frameId);
    return Boolean(
      frame &&
        frame.product === referenceFrame.product &&
        frame.region === referenceFrame.region &&
        (frame.city ?? null) === (referenceFrame.city ?? null)
    );
  });
  if (!hasCommonSelection) {
    return false;
  }

  if (Array.isArray(models) && models.length > 0) {
    const modelByValue = new Map(models.map((model) => [model.value, model]));
    const referenceForecastTime = referenceFrame?.forecastTime;
    return frameIds.every((frameId) => {
      const frame = frameById.get(frameId);
      const model = modelByValue.get(frame?.model);
      if (!frame || !model) {
        return false;
      }

      if (syncWithReference) {
        return Boolean(
          getComparisonFrameForecastTimeByReference({
            frame,
            model,
            referenceForecastTime,
          })
        );
      }

      const validTime = getForecastValidTime(
        frame?.init,
        frame?.forecastTime
      );
      return Boolean(
        getComparisonFrameForecastTime({ frame, model, validTime })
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
  syncWithReference = true,
}) {
  if (
    !canStartComparisonPlayback({
      frames,
      quantityFrames,
      comparison,
      models,
      syncWithReference,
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
  syncWithReference = config?.comparisonSyncWithReference !== false,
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
      syncWithReference,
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
    isAllPlaying ||
      isComparisonPlaying ||
      (animationMode === "individual" && isPlaying)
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

export function shouldStopIndividualAnimationForComparison({
  isComparisonFrame = false,
  comparisonPlaybackSession = false,
  isComparisonPlaying = false,
  animationMode = null,
}) {
  return Boolean(
    isComparisonFrame &&
      (comparisonPlaybackSession || isComparisonPlaying) &&
      animationMode === "individual"
  );
}

export function canCommitIndividualAnimationStart({
  isRequestCurrent = false,
  isMounted = false,
  isAllPlaying = false,
  isComparisonFrame = false,
  isComparisonPlaying = false,
  comparisonPlaybackSession = false,
}) {
  return Boolean(
    isRequestCurrent &&
      isMounted &&
      !isAllPlaying &&
      !(
        isComparisonFrame &&
        (isComparisonPlaying || comparisonPlaybackSession)
      )
  );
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

export function getComparisonFrameForecastTimeByReference({
  frame,
  model,
  referenceForecastTime,
}) {
  if (!frame?.init || !model) {
    return null;
  }

  const referenceHours = Number(referenceForecastTime);
  if (!Number.isFinite(referenceHours)) {
    return null;
  }

  const forecastHours = getFrameForecastHours(frame, model);
  if (forecastHours.length === 0) {
    return null;
  }

  const exactForecastTime = forecastHours.find(
    (forecastTime) => Number(forecastTime) === referenceHours
  );
  if (exactForecastTime) {
    return exactForecastTime;
  }

  return (
    forecastHours.find(
      (forecastTime) => Number(forecastTime) > referenceHours
    ) ?? forecastHours[forecastHours.length - 1]
  );
}

export function synchronizeComparisonFrames({
  frames = [],
  models = [],
  quantityFrames = frames.length,
  comparison,
  syncWithReference = true,
}) {
  if (
    !syncWithReference ||
    !comparison?.active ||
    !Array.isArray(comparison.frameIds) ||
    comparison.frameIds.length < 2
  ) {
    return frames;
  }

  const frameIds = getComparisonFrameIds({
    frames,
    quantityFrames,
    comparison,
  });
  if (frameIds.length < 2) {
    return frames;
  }
  const referenceFrameId = comparison.anchorFrameId ?? frameIds[0];
  const referenceFrame = frames.find((frame) => frame.id === referenceFrameId);
  const modelByValue = new Map(models.map((model) => [model.value, model]));

  if (!referenceFrame || modelByValue.size === 0) {
    return frames;
  }

  let changed = false;
  const nextFrames = frames.map((frame) => {
    if (!frameIds.includes(frame.id) || frame.id === referenceFrameId) {
      return frame;
    }

    const nextForecastTime = getComparisonFrameForecastTimeByReference({
      frame,
      model: modelByValue.get(frame.model),
      referenceForecastTime: referenceFrame.forecastTime,
    });

    if (!nextForecastTime || nextForecastTime === frame.forecastTime) {
      return frame;
    }

    changed = true;
    return {
      ...frame,
      forecastTime: nextForecastTime,
    };
  });

  return changed ? nextFrames : frames;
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
  return (
    referenceHours[(startIndex + 1) % referenceHours.length] ??
    currentForecastTime ??
    null
  );
}
