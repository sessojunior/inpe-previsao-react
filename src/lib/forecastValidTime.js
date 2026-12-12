import { isValidForecastInit } from "./formatDate.js";

export function getForecastValidTime(init, forecastTime) {
  if (!isValidForecastInit(init)) {
    return null;
  }

  if (forecastTime === null || forecastTime === undefined || forecastTime === "") {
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
