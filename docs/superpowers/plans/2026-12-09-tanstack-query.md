# TanStack Query Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrar o carregamento de datas e meteogramas para TanStack Query, mantendo o estado de seleção atual durante as trocas e acelerando retornos por cache, sem regressões no carregamento visual ou na animação.

**Architecture:** Um `QueryClient` único será fornecido na raiz do React. As funções de consulta ficarão em `src/lib/forecastQueries.js`, com chaves estáveis, fetchers canceláveis e classificação de erros. `Frame` e `Charts` consumirão essas opções via `useQuery`; `ConfigContext` continuará sendo a fonte de verdade das seleções, e `FrameImage`/`FrameTop` permanecerão inalterados durante a primeira migração.

**Tech Stack:** React 18, Vite, TanStack Query v5, Node test runner, ESLint.

**Spec:** `docs/superpowers/specs/2026-12-09-tanstack-query-design.md`

## Global Constraints

- Não alterar `vite.config.js`; ele já estava modificado antes deste trabalho.
- Não converter imagens PNG para Blob/Object URL.
- Não alterar o intervalo da animação, o `<img>`, os retries, o fallback ou o polling de imagens nesta fase.
- Consultas iguais devem compartilhar a mesma `queryKey` e não duplicar requisições concorrentes.
- Fetchers devem consumir o `AbortSignal` fornecido pela consulta.
- Não usar dados de um modelo anterior como `dates` do modelo novo durante uma troca.
- A alteração de `dates`/`forecastTime` continua ocorrendo somente após a resposta do novo modelo e pela validação já existente.

## Review Focus

- Dois quadros usando o mesmo modelo ao mesmo tempo devem compartilhar a requisição de datas.
- Trocar rapidamente de modelo não pode substituir ou limpar as seleções persistidas antes de as novas datas serem validadas.
- Modelos sem `urlDates`, ou meteogramas com apenas JSON ou apenas CSV, não podem gerar requisições inválidas.
- Abort de uma seleção desmontada/trocada não pode atualizar o estado de outra seleção.
- A política de retry do Query não pode ser aplicada às imagens e duplicar o mecanismo manual já existente.

---

### Task 1: Query client e fetchers testáveis

**Files:**
- Create: `src/lib/forecastQueries.js`
- Create: `src/lib/queryClient.js`
- Modify: `package.json`
- Modify: `package-lock.json`
- Test: `tests/forecastQueries.test.js`

**Interfaces:**
- Produces `createForecastDatesQuery(model)` returning TanStack Query options with key `['forecast-dates', model.value, model.urlDates]`.
- Produces `createMeteogramQuery(urlCharts, urlCsv)` returning options with key `['meteogram', normalizedUrlCharts, normalizedUrlCsv]`.
- Produces `fetchForecastDates(url, { signal, fetchImpl })` and `fetchMeteogramData(urlCharts, urlCsv, { signal, fetchImpl })` for isolated tests.
- Produces `ForecastDataError` with `code` (`unavailable` or `request`) and optional `status`.

- [ ] **Step 1: Add the dependency without changing application code**

Run: `npm install @tanstack/react-query`

Expected: `package.json` and `package-lock.json` contain `@tanstack/react-query`; no source component changes.

- [ ] **Step 2: Write the failing fetcher and deduplication tests**

Add tests that assert:

```js
test('fetchForecastDates returns datesRun from a successful response', async () => {
  const result = await fetchForecastDates('/dates.json', {
    fetchImpl: async () => response({ datesRun: ['2026-12-09 00z'] }),
  });
  assert.deepEqual(result, ['2026-12-09 00z']);
});

test('fetchMeteogramData fetches JSON and CSV in parallel', async () => {
  const result = await fetchMeteogramData('/chart.json', '/chart.csv', {
    fetchImpl: fakeFetch({
      '/chart.json': response({ datasets: [{ data: [] }] }),
      '/chart.csv': responseText('date,value\n2026-12-09,1'),
    }),
  });
  assert.deepEqual(result.dataCharts, { data: [] });
  assert.equal(result.dataCsv, 'date,value\n2026-12-09,1');
});

test('identical forecast queries share one in-flight request', async () => {
  const queryClient = new QueryClient();
  let calls = 0;
  const model = { value: 'BAM', urlDates: '/dates.json' };
  const query = createForecastDatesQuery(model, {
    fetchImpl: async () => {
      calls += 1;
      await delay(5);
      return response({ datesRun: ['2026-12-09 00z'] });
    },
  });
  await Promise.all([
    queryClient.fetchQuery(query),
    queryClient.fetchQuery(query),
  ]);
  assert.equal(calls, 1);
});
```

Also cover HTTP 404 as `unavailable`, malformed payloads, and `AbortError` propagation.

- [ ] **Step 3: Run the focused tests and verify the expected RED state**

Run: `node --test tests/forecastQueries.test.js`

Expected: FAIL because `src/lib/forecastQueries.js` does not exist yet.

- [ ] **Step 4: Implement the minimal query module**

Implement the fetchers with the injected `fetchImpl` defaulting to global `fetch`. Validate `response.ok`, `datesRun`, `datasets[0]`, non-empty CSV, and preserve abort errors. Run the JSON and CSV requests with `Promise.all`. Return Query options with explicit `staleTime`, `gcTime`, `retry`, and `refetchOnWindowFocus` values in `src/lib/queryClient.js`; image queries are not part of this module.

- [ ] **Step 5: Run focused tests and verify GREEN**

Run: `node --test tests/forecastQueries.test.js`

Expected: all tests pass with zero failures.

- [ ] **Step 6: Run the existing suite**

Run: `npm test`

Expected: existing tests and the new query tests pass.

- [ ] **Step 7: Commit the task**

```bash
git add package.json package-lock.json src/lib/forecastQueries.js src/lib/queryClient.js tests/forecastQueries.test.js
git commit -m "feat: add TanStack Query forecast fetchers"
```

### Task 2: Migrar datas dos modelos em `Frame`

**Files:**
- Modify: `src/App.jsx`
- Modify: `src/components/Frame.jsx`
- Modify: `tests/forecastQueries.test.js`

**Interfaces:**
- `App` provides the singleton `queryClient` through `QueryClientProvider`.
- `Frame` obtains `dates` from `useQuery(createForecastDatesQuery(model))` and maps query state to the existing `datesStatus` values: `loading`, `error`, `ready`, `empty`.

- [ ] **Step 1: Add a failing view-state test for model-specific date selection**

Add `getForecastDatesViewState({ data, isPending, isError })` to the planned query module contract. The test must assert that pending maps to `loading`, an error maps to `error`, a non-empty data array maps to `ready`, and an empty array maps to `empty`.

- [ ] **Step 2: Run the focused test and verify RED**

Run: `node --test tests/forecastQueries.test.js`

Expected: FAIL because the view-state adapter does not exist yet.

- [ ] **Step 3: Add `QueryClientProvider` in `App.jsx`**

Import `QueryClientProvider` and the singleton client from `src/lib/queryClient.js`; wrap the existing `ConfigProvider` tree without changing component order or toast/footer behavior.

- [ ] **Step 4: Implement the view-state adapter and replace `Frame`'s manual date effect**

Implement the adapter in `src/lib/forecastQueries.js`. Use `useQuery` with the forecast-date query options, derive `dates` from the successful query for the current model with `expandForecastInits`, and preserve the existing effect that normalizes `frame.init` and `forecastTime`. Do not use `keepPreviousData` across different model keys; keep the current frame selection untouched while the new query is pending. Remove only the manual `AbortController` fetch state.

- [ ] **Step 5: Run focused and full tests**

Run: `node --test tests/forecastQueries.test.js && npm test`

Expected: all tests pass with zero failures.

- [ ] **Step 6: Commit the task**

```bash
git add src/App.jsx src/components/Frame.jsx tests/forecastQueries.test.js
git commit -m "feat: cache forecast dates with TanStack Query"
```

### Task 3: Migrar JSON/CSV de meteogramas em `Charts`

**Files:**
- Modify: `src/components/Charts.jsx`
- Modify: `src/components/FrameCharts.jsx` only if URL normalization is required by the query key
- Modify: `tests/forecastQueries.test.js`

**Interfaces:**
- `Charts` consumes `useQuery(createMeteogramQuery(urlCharts, urlCsv))`.
- Query data has shape `{ dataCharts, dataCsv }`; `Charts` preserves the current loading text, unavailable-data message, request-error message, and chart rendering branches.

- [ ] **Step 1: Add failing tests for URL normalization and error classification**

Cover `null`/`false` optional URLs, JSON-only data, CSV-only data, HTTP 404 as `unavailable`, and another HTTP error as `request`.

- [ ] **Step 2: Run the focused test and verify RED**

Run: `node --test tests/forecastQueries.test.js`

Expected: FAIL for the new optional URL/error cases.

- [ ] **Step 3: Replace `Charts`' manual effects and local request state**

Use the shared query options. Treat `isPending` as the current loading screen, use `error.code` for the existing messages, and render `dataCharts`/`dataCsv` only for the active query result. Keep the current selection in `ConfigContext`; the cache is only a read optimization. Do not change `Chart` or its parsing behavior.

- [ ] **Step 4: Run focused and full tests**

Run: `node --test tests/forecastQueries.test.js && npm test`

Expected: all tests pass with zero failures.

- [ ] **Step 5: Commit the task**

```bash
git add src/components/Charts.jsx src/components/FrameCharts.jsx tests/forecastQueries.test.js
git commit -m "feat: cache meteogram data with TanStack Query"
```

### Task 4: Avaliar a animação sem alterar seu comportamento

**Files:**
- Read: `src/components/FrameTop.jsx`
- Read: `src/components/FrameImage.jsx`
- Create if needed: `docs/superpowers/evaluations/2026-12-09-animation-query-evaluation.md`

- [ ] **Step 1: Re-read the current animation preloader and query cache contract**

Verify whether a Query-backed `new Image()` promise could share in-flight loads without changing the current `Promise.all` failure semantics, manual image retries, cache-busting query parameters, or 500 ms animation cadence.

- [ ] **Step 2: Run the complete automated suite before the evaluation**

Run: `npm test`

Expected: all tests pass.

- [ ] **Step 3: Record the recommendation**

Document one of:

- adopt later with a separate TDD change and explicit image query tests; or
- keep the current native preloader because Query would only cache URL strings while browser/CDN already cache image bytes, or because it would add risk without measurable benefit.

Do not modify `FrameTop.jsx` or `FrameImage.jsx` in this task unless a new failing test proves a safe, necessary change and the change remains within the approved design.

### Task 5: Final verification

**Files:**
- Verify: all changed source and test files

- [ ] **Step 1: Run lint**

Run: `npm run lint`

Expected: exit code zero and no ESLint errors or warnings.

- [ ] **Step 2: Run production build**

Run: `npm run build`

Expected: Vite produces `dist` successfully with exit code zero.

- [ ] **Step 3: Run the complete test suite**

Run: `npm test`

Expected: all tests pass with zero failures.

- [ ] **Step 4: Inspect the final diff and status**

Run: `git diff --check` and `git status --short`

Expected: no whitespace errors; only intended files are changed in addition to the pre-existing `vite.config.js` modification.

