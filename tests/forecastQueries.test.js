import assert from "node:assert/strict";
import test from "node:test";

import { QueryClient } from "@tanstack/react-query";
import {
  ForecastDataError,
  createForecastDatesQuery,
  createMeteogramQuery,
  fetchForecastDates,
  fetchMeteogramData,
  getForecastDatesViewState,
  getMeteogramViewState,
} from "../src/lib/forecastQueries.js";

function response(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return body;
    },
    async text() {
      return body;
    },
  };
}

function responseText(body, status = 200) {
  return response(body, status);
}

function fakeFetch(responses) {
  return async (url) => {
    const result = responses[url];
    if (!result) {
      throw new Error(`Unexpected URL: ${url}`);
    }
    return result;
  };
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

test("fetchForecastDates returns datesRun from a successful response", async () => {
  const result = await fetchForecastDates("/dates.json", {
    fetchImpl: async () =>
      response({ datesRun: ["2026-12-09 00z"] }),
  });

  assert.deepEqual(result, ["2026-12-09 00z"]);
});

test("fetchForecastDates classifies HTTP 404 as unavailable", async () => {
  await assert.rejects(
    fetchForecastDates("/dates.json", {
      fetchImpl: async () => response({}, 404),
    }),
    (error) => {
      assert(error instanceof ForecastDataError);
      assert.equal(error.code, "unavailable");
      assert.equal(error.status, 404);
      return true;
    }
  );
});

test("fetchForecastDates rejects a malformed payload", async () => {
  await assert.rejects(
    fetchForecastDates("/dates.json", {
      fetchImpl: async () => response({ datesRun: "not-an-array" }),
    }),
    (error) => {
      assert(error instanceof ForecastDataError);
      assert.equal(error.code, "unavailable");
      return true;
    }
  );
});

test("fetchMeteogramData fetches JSON and CSV in parallel", async () => {
  const result = await fetchMeteogramData("/chart.json", "/chart.csv", {
    fetchImpl: fakeFetch({
      "/chart.json": response({ datasets: [{ data: [] }] }),
      "/chart.csv": responseText("date,value\n2026-12-09,1"),
    }),
  });

  assert.deepEqual(result.dataCharts, { data: [] });
  assert.equal(result.dataCsv, "date,value\n2026-12-09,1");
});

test("fetchMeteogramData supports JSON-only selections", async () => {
  const result = await fetchMeteogramData("/chart.json", null, {
    fetchImpl: fakeFetch({
      "/chart.json": response({ datasets: [{ data: [{ temp: 1 }] }] }),
    }),
  });

  assert.deepEqual(result.dataCharts, { data: [{ temp: 1 }] });
  assert.equal(result.dataCsv, null);
});

test("fetchMeteogramData supports CSV-only selections", async () => {
  const result = await fetchMeteogramData(null, "/chart.csv", {
    fetchImpl: fakeFetch({
      "/chart.csv": responseText("date,value\n2026-12-09,1"),
    }),
  });

  assert.equal(result.dataCharts, null);
  assert.equal(result.dataCsv, "date,value\n2026-12-09,1");
});

test("fetchMeteogramData propagates an aborted request", async () => {
  const abortError = new DOMException("The operation was aborted", "AbortError");

  await assert.rejects(
    fetchMeteogramData("/chart.json", null, {
      fetchImpl: async () => {
        throw abortError;
      },
    }),
    (error) => error === abortError
  );
});

test("identical forecast queries share one in-flight request", async () => {
  const queryClient = new QueryClient();
  let calls = 0;
  const model = { value: "BAM", urlDates: "/dates.json" };
  const query = createForecastDatesQuery(model, {
    fetchImpl: async () => {
      calls += 1;
      await delay(5);
      return response({ datesRun: ["2026-12-09 00z"] });
    },
  });

  await Promise.all([
    queryClient.fetchQuery(query),
    queryClient.fetchQuery(query),
  ]);

  assert.equal(calls, 1);
  queryClient.clear();
});

test("does not overlap a slow meteogram endpoint after its sibling fails", async () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retryDelay: 1 } },
  });
  let csvCalls = 0;
  let activeCsvCalls = 0;
  let maxActiveCsvCalls = 0;

  const fetchImpl = async (url) => {
    if (url === "/chart.json") {
      return response({}, 500);
    }

    csvCalls += 1;
    activeCsvCalls += 1;
    maxActiveCsvCalls = Math.max(maxActiveCsvCalls, activeCsvCalls);
    try {
      await delay(20);
      return responseText("date,value\n2026-12-09,1");
    } finally {
      activeCsvCalls -= 1;
    }
  };

  try {
    await assert.rejects(
      queryClient.fetchQuery(
        createMeteogramQuery("/chart.json", "/chart.csv", { fetchImpl })
      )
    );

    assert.equal(csvCalls, 3);
    assert.equal(maxActiveCsvCalls, 1);
  } finally {
    queryClient.clear();
  }
});

test("maps forecast date query states to the existing frame states", () => {
  assert.deepEqual(
    getForecastDatesViewState({ data: undefined, isPending: true, isError: false }),
    { dates: [], datesStatus: "loading" }
  );
  assert.deepEqual(
    getForecastDatesViewState({ data: undefined, isPending: false, isError: true }),
    { dates: [], datesStatus: "error" }
  );
  assert.deepEqual(
    getForecastDatesViewState({
      data: ["2026-12-09 00z"],
      isPending: false,
      isError: false,
    }),
    { dates: ["2026-12-09 00z"], datesStatus: "ready" }
  );
  assert.deepEqual(
    getForecastDatesViewState({ data: [], isPending: false, isError: false }),
    { dates: [], datesStatus: "empty" }
  );
});

test("maps meteogram query errors to the existing messages", () => {
  const date = { year: "2026", month: "12", day: "09" };

  assert.deepEqual(
    getMeteogramViewState({
      data: undefined,
      isPending: false,
      error: new ForecastDataError("missing", { code: "unavailable" }),
      date,
    }),
    {
      status: "error",
      message:
        "Os dados do meteograma não estão disponíveis ou não puderam ser acessados para esta cidade e data.",
    }
  );

  assert.deepEqual(
    getMeteogramViewState({
      data: undefined,
      isPending: false,
      error: new ForecastDataError("request", { code: "request" }),
      date,
    }),
    {
      status: "error",
      message:
        "Não foi possível obter os dados do meteograma para o dia 09/12/2026.",
    }
  );
});
