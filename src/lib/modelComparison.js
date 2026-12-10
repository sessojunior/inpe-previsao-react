import {
  expandForecastInits,
  findProduct,
  getForecastPeriod,
} from "./frameSelection.js";
import { isValidForecastInit } from "./formatDate.js";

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

export function getForecastValidTime(init, forecastTime) {
  if (!isValidForecastInit(init)) {
    return null;
  }

  const forecastHours = Number(forecastTime);
  if (!Number.isFinite(forecastHours)) {
    return null;
  }

  const validTime = new Date(
    `${init.slice(0, 10)}T${init.slice(11, 13)}:00:00.000Z`
  );
  if (Number.isNaN(validTime.getTime())) {
    return null;
  }

  validTime.setUTCHours(validTime.getUTCHours() + forecastHours);
  return validTime.toISOString();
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

export function getComparisonTargetFrameId(quantityFrames, maxFrames = 4) {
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
      ? matches.filter((match) => match.init !== anchorFrame.init)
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

export function isComparisonAligned({ frames, quantityFrames, comparison }) {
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

  return comparisonFrames.every(
    (frame) =>
      frame.product === comparison.product &&
      frame.region === comparison.region &&
      (frame.city ?? null) === (comparison.city ?? null) &&
      getForecastValidTime(frame.init, frame.forecastTime) ===
        comparison.validTime
  );
}
