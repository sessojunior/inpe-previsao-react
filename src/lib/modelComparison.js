import {
  expandForecastInits,
  findProduct,
  getForecastPeriod,
} from "./frameSelection.js";
import { MAX_FRAME_COUNT } from "./frameLayout.js";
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

export { getForecastValidTime };

export function updateComparisonReferenceTime({
  comparison,
  frame,
  init,
  forecastTime,
}) {
  if (
    !comparison?.active ||
    !frame ||
    !Array.isArray(comparison.frameIds) ||
    comparison.frameIds.length < 2 ||
    !comparison.frameIds.includes(frame.id)
  ) {
    return comparison;
  }

  const anchorFrameId = comparison.anchorFrameId ?? comparison.frameIds[0];
  if (frame.id !== anchorFrameId) {
    return comparison;
  }

  const validTime = getForecastValidTime(
    init ?? frame.init,
    forecastTime
  );
  if (!validTime || validTime === comparison.validTime) {
    return comparison;
  }

  return {
    ...comparison,
    validTime,
  };
}

function getForecastSteps(model, product, init) {
  const { periodStart, periodEnd, periodHours } = getForecastPeriod(
    model,
    product,
    init
  );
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

  const steps = [];
  for (let value = start; value <= end; value += step) {
    steps.push(formatForecastTime(value));
  }

  return steps;
}

function hasCompatibleValidTime({
  anchorFrame,
  anchorModel,
  frame,
  frameModel,
}) {
  const anchorProduct = findProduct(anchorModel, anchorFrame?.product);
  const frameProduct = findProduct(frameModel, frame?.product);
  if (!anchorProduct || !frameProduct) {
    return false;
  }

  const anchorValidTimes = new Set(
    getForecastSteps(anchorModel, anchorProduct, anchorFrame?.init).map(
      (forecastTime) => getForecastValidTime(anchorFrame?.init, forecastTime)
    )
  );

  return getForecastSteps(frameModel, frameProduct, frame?.init).some(
    (forecastTime) =>
      anchorValidTimes.has(getForecastValidTime(frame?.init, forecastTime))
  );
}

export function getComparisonTargetFrameId(
  quantityFrames,
  maxFrames = MAX_FRAME_COUNT
) {
  const currentQuantity = Number(quantityFrames);
  if (!Number.isInteger(currentQuantity) || currentQuantity >= maxFrames) {
    return null;
  }

  return currentQuantity + 1;
}

export function findComparisonCandidate({
  anchorFrame,
  anchorModel,
  candidateModel,
  candidateDates,
}) {
  if (
    !anchorFrame ||
    !anchorModel ||
    !candidateModel ||
    anchorFrame.model !== anchorModel.value ||
    !anchorFrame.region ||
    !anchorFrame.init
  ) {
    return null;
  }

  const referenceProduct = findProduct(anchorModel, anchorFrame.product);
  const candidateProduct = findProduct(candidateModel, anchorFrame.product);
  if (
    !referenceProduct ||
    !candidateProduct ||
    !Array.isArray(candidateProduct.regions) ||
    !candidateProduct.regions.includes(anchorFrame.region)
  ) {
    return null;
  }

  const validTime = getForecastValidTime(
    anchorFrame.init,
    anchorFrame.forecastTime
  );
  if (!validTime) {
    return null;
  }

  const dates = expandForecastInits(candidateDates, candidateModel).sort((a, b) =>
    b.localeCompare(a)
  );
  const matches = [];

  for (const init of dates) {
    for (const forecastTime of getForecastSteps(
      candidateModel,
      candidateProduct,
      init
    )) {
      if (getForecastValidTime(init, forecastTime) === validTime) {
        matches.push({ init, forecastTime });
      }
    }
  }

  const comparableMatches =
    candidateModel.value === anchorModel.value
      ? matches.filter(
          (match) => match.init.localeCompare(anchorFrame.init) < 0
        )
      : matches;
  const match = comparableMatches[0];
  if (!match) {
    return null;
  }

  return {
    model: candidateModel,
    product: candidateProduct,
    validTime,
    frame: {
      model: candidateModel.value,
      group: candidateProduct.group,
      product: candidateProduct.value,
      region: anchorFrame.region,
      city: null,
      init: match.init,
      forecastTime: match.forecastTime,
      isPlaying: false,
    },
  };
}

export function isComparisonAligned({
  frames,
  quantityFrames,
  comparison,
  models,
}) {
  if (
    !comparison?.active ||
    !comparison.validTime ||
    !Array.isArray(comparison.frameIds) ||
    comparison.frameIds.length < 2
  ) {
    return false;
  }

  const frameIds = comparison.frameIds;
  if (frameIds.some((id) => id > quantityFrames)) {
    return false;
  }

  const comparisonFrames = frameIds.map((id) =>
    frames.find((frame) => frame.id === id)
  );
  if (comparisonFrames.some((frame) => !frame)) {
    return false;
  }

  const anchorFrameId = comparison.anchorFrameId ?? comparison.frameIds[0];
  const anchorFrame = comparisonFrames.find(
    (frame) => frame.id === anchorFrameId
  );
  if (!anchorFrame) {
    return false;
  }

  const anchorModel = models?.find(
    (model) => model.value === anchorFrame.model
  );
  const hasModelSchedules = Boolean(anchorModel && Array.isArray(models));

  return comparisonFrames.every((frame) => {
    if (
      frame.product !== comparison.product ||
      frame.region !== comparison.region ||
      (frame.city ?? null) !== (comparison.city ?? null)
    ) {
      return false;
    }

    if (frame.id === anchorFrameId) {
      return (
        getForecastValidTime(frame.init, frame.forecastTime) ===
        comparison.validTime
      );
    }

    const frameModel = models?.find((model) => model.value === frame.model);
    if (hasModelSchedules && frameModel) {
      return hasCompatibleValidTime({
        anchorFrame,
        anchorModel,
        frame,
        frameModel,
      });
    }

    return (
      getForecastValidTime(frame.init, frame.forecastTime) ===
      comparison.validTime
    );
  });
}

export function getComparisonFrameStatus({
  frame,
  anchorFrame,
  anchorModel,
  frameModel,
  comparison,
}) {
  if (!frame || !anchorFrame) {
    return { kind: "outside", reason: "missing" };
  }

  const anchorFrameId = comparison?.anchorFrameId ?? anchorFrame.id;
  if (frame.id === anchorFrameId) {
    return { kind: "reference" };
  }

  if (comparison?.active && comparison.frameIds?.includes(frame.id)) {
    return { kind: "compared" };
  }

  if (frame.product !== anchorFrame.product) {
    return { kind: "outside", reason: "product" };
  }

  if (
    frame.region !== anchorFrame.region ||
    (frame.city ?? null) !== (anchorFrame.city ?? null)
  ) {
    return { kind: "outside", reason: "region" };
  }

  const frameValidTime = getForecastValidTime(frame.init, frame.forecastTime);
  const anchorValidTime = getForecastValidTime(
    anchorFrame.init,
    anchorFrame.forecastTime
  );
  const hasModelSchedule = Boolean(anchorModel && frameModel);
  const hasCompatibleTime = hasModelSchedule
    ? hasCompatibleValidTime({
        anchorFrame,
        anchorModel,
        frame,
        frameModel,
      })
    : Boolean(
        frameValidTime &&
          anchorValidTime &&
          frameValidTime === anchorValidTime
      );
  if (!hasCompatibleTime) {
    return { kind: "outside", reason: "valid-time" };
  }

  return { kind: "compatible" };
}

export function addFrameToComparison({
  frames,
  quantityFrames,
  comparison,
  anchorFrame,
  anchorModel,
  frameModel,
  frameId,
}) {
  if (
    !Array.isArray(frames) ||
    !Number.isInteger(quantityFrames) ||
    !anchorFrame ||
    !Number.isInteger(anchorFrame.id) ||
    !Number.isInteger(frameId) ||
    frameId === anchorFrame.id
  ) {
    return null;
  }

  const frame = frames.find((item) => item.id === frameId);
  if (
    !frame ||
    frame.id > quantityFrames ||
    getComparisonFrameStatus({
      frame,
      anchorFrame,
      anchorModel,
      frameModel,
      comparison,
    }).kind !== "compatible"
  ) {
    return null;
  }

  const validTime = getForecastValidTime(
    anchorFrame.init,
    anchorFrame.forecastTime
  );
  if (!validTime) {
    return null;
  }

  const anchorFrameId = comparison?.anchorFrameId ?? anchorFrame.id;
  const frameIds = [
    ...(comparison?.frameIds ?? [anchorFrameId]),
    frameId,
  ].filter((id, index, values) => values.indexOf(id) === index);
  const addedFrameIds = [
    ...(comparison?.addedFrameIds ?? []),
    frameId,
  ].filter((id, index, values) => values.indexOf(id) === index);

  return {
    frames,
    quantityFrames,
    comparison: {
      active: true,
      validTime: comparison?.validTime ?? validTime,
      frameIds,
      addedFrameIds,
      anchorFrameId,
      baseQuantityFrames: comparison?.baseQuantityFrames ?? quantityFrames,
      product: anchorFrame.product,
      region: anchorFrame.region,
      city: anchorFrame.city ?? null,
    },
  };
}

export function setComparisonReference({ frames, comparison, frameId }) {
  if (
    !Array.isArray(frames) ||
    !comparison?.active ||
    !Array.isArray(comparison.frameIds) ||
    comparison.frameIds.length < 2 ||
    !Number.isInteger(frameId) ||
    !comparison.frameIds.includes(frameId)
  ) {
    return null;
  }

  const currentAnchorFrameId =
    comparison.anchorFrameId ?? comparison.frameIds[0];
  if (frameId === currentAnchorFrameId) {
    return { frames, comparison };
  }

  const nextAnchorFrame = frames.find((frame) => frame.id === frameId);
  if (!nextAnchorFrame) {
    return null;
  }

  const nextFrameIds = [
    frameId,
    ...comparison.frameIds.filter((id) => id !== frameId),
  ];
  const nextAddedFrameIds = (
    Array.isArray(comparison.addedFrameIds)
      ? comparison.addedFrameIds
      : nextFrameIds
  ).filter((id) => nextFrameIds.includes(id) && id !== frameId);

  return {
    frames,
    comparison: {
      ...comparison,
      anchorFrameId: frameId,
      frameIds: nextFrameIds,
      addedFrameIds: nextAddedFrameIds,
      validTime:
        getForecastValidTime(
          nextAnchorFrame.init,
          nextAnchorFrame.forecastTime
        ) ?? comparison.validTime,
      product: nextAnchorFrame.product ?? comparison.product,
      region: nextAnchorFrame.region ?? comparison.region,
      city: nextAnchorFrame.city ?? comparison.city,
    },
  };
}

export function addFrameToComparisonAsReference({
  frames,
  quantityFrames,
  comparison,
  anchorFrame,
  anchorModel,
  frameModel,
  frameId,
}) {
  const nextComparison = comparison?.active &&
    comparison.frameIds?.includes(frameId)
    ? { frames, quantityFrames, comparison }
    : addFrameToComparison({
        frames,
        quantityFrames,
        comparison,
        anchorFrame,
        anchorModel,
        frameModel,
        frameId,
      });

  if (!nextComparison) {
    return null;
  }

  const result = setComparisonReference({
    frames: nextComparison.frames,
    comparison: nextComparison.comparison,
    frameId,
  });

  if (!result) {
    return null;
  }

  return {
    frames: result.frames,
    quantityFrames: nextComparison.quantityFrames,
    comparison: result.comparison,
  };
}

export function removeFrameFromComparison({
  frames,
  quantityFrames,
  comparison,
  frameId,
}) {
  if (
    !Array.isArray(frames) ||
    !Number.isInteger(quantityFrames) ||
    !comparison?.active ||
    !Array.isArray(comparison.frameIds) ||
    comparison.frameIds.length < 2 ||
    !comparison.frameIds.includes(frameId)
  ) {
    return null;
  }

  const nextFrameIds = comparison.frameIds.filter((id) => id !== frameId);
  if (nextFrameIds.length < 2) {
    return {
      frames,
      quantityFrames,
      comparison: { active: false, validTime: null, frameIds: [] },
    };
  }

  const currentAnchorFrameId =
    comparison.anchorFrameId ?? comparison.frameIds[0];
  const nextAnchorFrameId =
    currentAnchorFrameId === frameId
      ? nextFrameIds[0]
      : currentAnchorFrameId;
  const nextAnchorFrame = frames.find(
    (item) => item.id === nextAnchorFrameId
  );
  const nextValidTime =
    getForecastValidTime(
      nextAnchorFrame?.init,
      nextAnchorFrame?.forecastTime
    ) ?? comparison.validTime;
  const nextAddedFrameIds = (
    Array.isArray(comparison.addedFrameIds)
      ? comparison.addedFrameIds
      : nextFrameIds
  ).filter(
    (id) => nextFrameIds.includes(id) && id !== nextAnchorFrameId
  );

  return {
    frames,
    quantityFrames,
    comparison: {
      ...comparison,
      validTime: nextValidTime,
      frameIds: nextFrameIds,
      addedFrameIds: nextAddedFrameIds,
      anchorFrameId: nextAnchorFrameId,
    },
  };
}

export function removeComparisonFrame({
  frames,
  quantityFrames,
  comparison,
  frameId,
}) {
  if (
    !comparison?.active ||
    !Array.isArray(comparison.frameIds) ||
    comparison.frameIds.length < 2
  ) {
    return null;
  }

  const anchorFrameId = comparison.anchorFrameId ?? comparison.frameIds[0];
  const candidateFrameIds = comparison.frameIds.filter(
    (id) => id !== anchorFrameId
  );
  if (!candidateFrameIds.includes(frameId)) {
    return null;
  }

  const addedFrameIds = Array.isArray(comparison.addedFrameIds)
    ? comparison.addedFrameIds.filter((id) => candidateFrameIds.includes(id))
    : candidateFrameIds;
  if (!addedFrameIds.includes(frameId)) {
    const nextFrameIds = [
      anchorFrameId,
      ...candidateFrameIds.filter((id) => id !== frameId),
    ];

    return {
      frames,
      quantityFrames,
      comparison:
        nextFrameIds.length > 1
          ? { ...comparison, frameIds: nextFrameIds, addedFrameIds }
          : { active: false, validTime: null, frameIds: [] },
    };
  }

  const remainingAddedIds = addedFrameIds.filter((id) => id !== frameId);
  const remainingFrames = remainingAddedIds.map((id) =>
    frames.find((frame) => frame.id === id)
  );
  if (remainingFrames.some((frame) => !frame)) {
    return null;
  }

  const baseQuantityFrames = Number.isInteger(comparison.baseQuantityFrames)
    ? comparison.baseQuantityFrames
    : quantityFrames - candidateFrameIds.length;
  const targetFrameIds = remainingFrames.map(
    (_, index) => baseQuantityFrames + index + 1
  );
  const remainingComparedIds = candidateFrameIds.filter(
    (id) => !addedFrameIds.includes(id)
  );
  const nextFrames = frames.map((frame) => {
    const targetIndex = targetFrameIds.indexOf(frame.id);
    if (targetIndex < 0) {
      return frame;
    }

    return {
      ...remainingFrames[targetIndex],
      id: frame.id,
    };
  });

  return {
    frames: nextFrames,
    quantityFrames: Math.max(
      baseQuantityFrames,
      ...remainingComparedIds,
      ...targetFrameIds
    ),
    comparison:
      remainingComparedIds.length + remainingFrames.length > 0
      ? {
          ...comparison,
          frameIds: [anchorFrameId, ...remainingComparedIds, ...targetFrameIds],
          addedFrameIds: targetFrameIds,
          anchorFrameId,
          baseQuantityFrames,
        }
      : {
          active: false,
          validTime: null,
          frameIds: [],
        },
  };
}

function shiftFrameIdAfterRemoval(frameId, removedFrameId) {
  return frameId > removedFrameId ? frameId - 1 : frameId;
}

export function removeVisibleFrame({
  frames,
  quantityFrames,
  comparison,
  frameId,
}) {
  if (
    !Array.isArray(frames) ||
    !Number.isInteger(quantityFrames) ||
    quantityFrames <= 1 ||
    !Number.isInteger(frameId) ||
    frameId < 1 ||
    frameId > quantityFrames
  ) {
    return null;
  }

  const removedFrameIndex = frames.findIndex((frame) => frame.id === frameId);
  if (removedFrameIndex < 0) {
    return null;
  }

  const removedFrame = frames[removedFrameIndex];
  const remainingFrames = frames.filter((frame) => frame.id !== frameId);
  const nextFrames = [
    ...remainingFrames.map((frame, index) => ({ ...frame, id: index + 1 })),
    { ...removedFrame, id: remainingFrames.length + 1 },
  ];
  const nextQuantityFrames = quantityFrames - 1;

  if (!comparison?.active) {
    return {
      frames: nextFrames,
      quantityFrames: nextQuantityFrames,
      comparison: { active: false, validTime: null, frameIds: [] },
    };
  }

  const nextComparisonFrameIds = (comparison.frameIds ?? [])
    .filter((id) => id !== frameId)
    .map((id) => shiftFrameIdAfterRemoval(id, frameId));
  const nextAddedFrameIds = (comparison.addedFrameIds ?? [])
    .filter((id) => id !== frameId)
    .map((id) => shiftFrameIdAfterRemoval(id, frameId));

  if (nextComparisonFrameIds.length < 2) {
    return {
      frames: nextFrames,
      quantityFrames: nextQuantityFrames,
      comparison: { active: false, validTime: null, frameIds: [] },
    };
  }

  const removedFrameWasAnchor =
    (comparison.anchorFrameId ?? comparison.frameIds?.[0]) === frameId;
  const nextAnchorFrameId = removedFrameWasAnchor
    ? nextComparisonFrameIds[0]
    : shiftFrameIdAfterRemoval(
        comparison.anchorFrameId ?? comparison.frameIds[0],
        frameId
      );
  const nextAnchorFrame = nextFrames.find(
    (frame) => frame.id === nextAnchorFrameId
  );
  const nextBaseQuantityFrames = Number.isInteger(comparison.baseQuantityFrames)
    ? Math.max(
        1,
        comparison.baseQuantityFrames - (frameId <= comparison.baseQuantityFrames ? 1 : 0)
      )
    : Math.max(1, nextQuantityFrames - nextAddedFrameIds.length);
  const finalAddedFrameIds = nextAddedFrameIds.filter(
    (id) => id !== nextAnchorFrameId
  );

  return {
    frames: nextFrames,
    quantityFrames: nextQuantityFrames,
    comparison: {
      ...comparison,
      active: true,
      validTime:
        getForecastValidTime(
          nextAnchorFrame?.init,
          nextAnchorFrame?.forecastTime
        ) ?? comparison.validTime,
      frameIds: nextComparisonFrameIds,
      addedFrameIds: finalAddedFrameIds,
      anchorFrameId: nextAnchorFrameId,
      baseQuantityFrames: nextBaseQuantityFrames,
      product: nextAnchorFrame?.product ?? comparison.product,
      region: nextAnchorFrame?.region ?? comparison.region,
      city: nextAnchorFrame?.city ?? comparison.city,
    },
  };
}
