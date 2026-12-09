const QUERY_STALE_TIME = 5 * 60 * 1000;
const QUERY_GC_TIME = 30 * 60 * 1000;

export class ForecastDataError extends Error {
  constructor(message, { code = "request", status = null } = {}) {
    super(message);
    this.name = "ForecastDataError";
    this.code = code;
    this.status = status;
  }
}

function normalizeUrl(url) {
  return typeof url === "string" && url.trim() ? url : null;
}

function isAbortError(error) {
  return error?.name === "AbortError";
}

function getHttpError(url, response) {
  return new ForecastDataError(
    `Falha ao carregar dados de previsão: HTTP ${response.status} (${url})`,
    {
      code: response.status === 404 ? "unavailable" : "request",
      status: response.status,
    }
  );
}

function toUnavailableError(message, error) {
  if (error instanceof ForecastDataError) {
    return error;
  }

  return new ForecastDataError(message, {
    code: "unavailable",
  });
}

export async function fetchForecastDates(
  url,
  { signal, fetchImpl = fetch } = {}
) {
  const normalizedUrl = normalizeUrl(url);
  if (!normalizedUrl) {
    throw new ForecastDataError("URL de datas indisponível", {
      code: "unavailable",
    });
  }

  try {
    const response = await fetchImpl(normalizedUrl, { signal });
    if (!response.ok) {
      throw getHttpError(normalizedUrl, response);
    }

    const payload = await response.json();
    if (!Array.isArray(payload?.datesRun)) {
      throw new ForecastDataError("Payload de datas inválido", {
        code: "unavailable",
      });
    }

    return payload.datesRun;
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }

    if (error instanceof ForecastDataError) {
      throw error;
    }

    throw toUnavailableError("Não foi possível carregar as datas", error);
  }
}

async function fetchChartData(url, { signal, fetchImpl }) {
  const response = await fetchImpl(url, { signal });
  if (!response.ok) {
    throw getHttpError(url, response);
  }

  const payload = await response.json();
  if (!Array.isArray(payload?.datasets) || !payload.datasets[0]) {
    throw new ForecastDataError(
      "Os dados do meteograma não estão disponíveis para esta seleção",
      { code: "unavailable" }
    );
  }

  return payload.datasets[0];
}

async function fetchCsvData(url, { signal, fetchImpl }) {
  const response = await fetchImpl(url, { signal });
  if (!response.ok) {
    throw getHttpError(url, response);
  }

  const text = await response.text();
  if (!text.trim()) {
    throw new ForecastDataError(
      "Os dados do meteograma não estão disponíveis para esta seleção",
      { code: "unavailable" }
    );
  }

  return text;
}

export async function fetchMeteogramData(
  urlCharts,
  urlCsv,
  { signal, fetchImpl = fetch } = {}
) {
  const normalizedUrlCharts = normalizeUrl(urlCharts);
  const normalizedUrlCsv = normalizeUrl(urlCsv);

  try {
    const results = await Promise.allSettled([
      normalizedUrlCharts
        ? fetchChartData(normalizedUrlCharts, { signal, fetchImpl })
        : null,
      normalizedUrlCsv
        ? fetchCsvData(normalizedUrlCsv, { signal, fetchImpl })
        : null,
    ]);

    const failedResult = results.find((result) => result.status === "rejected");
    if (failedResult) {
      throw failedResult.reason;
    }

    return {
      dataCharts: results[0].value,
      dataCsv: results[1].value,
    };
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }

    throw toUnavailableError(
      "Os dados do meteograma não estão disponíveis para esta seleção",
      error
    );
  }
}

function retryQuery(failureCount, error) {
  return error?.code !== "unavailable" && failureCount < 2;
}

const queryOptions = {
  staleTime: QUERY_STALE_TIME,
  gcTime: QUERY_GC_TIME,
  retry: retryQuery,
  refetchOnWindowFocus: false,
};

export function createForecastDatesQuery(model, { fetchImpl } = {}) {
  const modelValue = model?.value ?? null;
  const url = normalizeUrl(model?.urlDates);

  return {
    ...queryOptions,
    queryKey: ["forecast-dates", modelValue, url],
    enabled: Boolean(url),
    queryFn: ({ signal }) =>
      fetchForecastDates(url, { signal, fetchImpl }),
  };
}

export function createMeteogramQuery(urlCharts, urlCsv, { fetchImpl } = {}) {
  const normalizedUrlCharts = normalizeUrl(urlCharts);
  const normalizedUrlCsv = normalizeUrl(urlCsv);

  return {
    ...queryOptions,
    queryKey: ["meteogram", normalizedUrlCharts, normalizedUrlCsv],
    enabled: Boolean(normalizedUrlCharts || normalizedUrlCsv),
    queryFn: ({ signal }) =>
      fetchMeteogramData(normalizedUrlCharts, normalizedUrlCsv, {
        signal,
        fetchImpl,
      }),
  };
}

export function getForecastDatesViewState({
  data,
  isPending = false,
  isError = false,
}) {
  const dates = Array.isArray(data) ? data : [];

  if (isPending) {
    return { dates, datesStatus: "loading" };
  }

  if (isError) {
    return { dates, datesStatus: "error" };
  }

  return {
    dates,
    datesStatus: dates.length > 0 ? "ready" : "empty",
  };
}

export function getMeteogramViewState({
  data,
  isPending = false,
  error = null,
  date,
}) {
  if (isPending) {
    return { status: "loading" };
  }

  if (error) {
    return {
      status: "error",
      message:
        error.code === "unavailable"
          ? "Os dados do meteograma não estão disponíveis ou não puderam ser acessados para esta cidade e data."
          : `Não foi possível obter os dados do meteograma para o dia ${date.day}/${date.month}/${date.year}.`,
    };
  }

  return {
    status: "ready",
    dataCharts: data?.dataCharts ?? null,
    dataCsv: data?.dataCsv ?? null,
  };
}

