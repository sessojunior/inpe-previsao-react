import { useCallback, useEffect, useRef, useState } from "react";

import { ConfigContext } from "./config-context";

import jsonModels from "../data/models.json";
import jsonRegions from "../data/regions.json";
import jsonCities from "../data/cities.json";
import jsonAppConfig from "../data/config.json";
import { isValidForecastInit } from "../lib/formatDate";
import {
  buildFramePathname,
  getInitialModel,
  inspectFramePathname,
} from "../lib/frameUrlState";
import {
  findProductForSelection,
  hasRegions,
  resolveForecastTime,
  resolveCity,
  resolveRegion,
} from "../lib/frameSelection";
import { FRAME_LAYOUTS, MAX_FRAME_COUNT } from "../lib/frameLayout";
import { synchronizeComparisonFrames } from "../lib/comparisonPlayback";
import {
  commitIndividualPlayback as commitIndividualPlaybackState,
  createPlaybackState,
  markAllFrameLoaded as markAllFrameLoadedState,
  markComparisonFrameLoaded as markComparisonFrameLoadedState,
  pauseAllPlayback as pauseAllPlaybackState,
  pauseComparisonPlayback as pauseComparisonPlaybackState,
  pauseIndividualPlayback as pauseIndividualPlaybackState,
  requestIndividualPlayback as requestIndividualPlaybackState,
  startAllPlayback as startAllPlaybackState,
  startComparisonPlayback as startComparisonPlaybackState,
  stopComparisonPlayback as stopComparisonPlaybackState,
} from "../lib/playbackController";

function buildDefaultFrame(model, id) {
  const product = findProductForSelection(model, {
    productValue: model.default?.product?.value,
    groupValue: model.default?.product?.group,
  });
  const productHasRegions = hasRegions(product);

  return {
    id,
    model: model.value,
    product: product?.value ?? null,
    group: product?.group ?? null,
    region: productHasRegions
      ? resolveRegion(model, product, model.default?.product?.region, null)
      : null,
    city: productHasRegions
      ? null
      : resolveCity(model, product, model.default?.product?.city, null),
    forecastTime: resolveForecastTime(model, product, null),
    init: null,
  };
}

function buildDefaultFrames(models) {
  const initialModel = getInitialModel(models);

  return Array.from({ length: MAX_FRAME_COUNT }, (_, index) =>
    buildDefaultFrame(initialModel, index + 1)
  );
}

function readJsonStorage(key) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

function normalizeFrame(frame, models, fallbackFrame) {
  const baseFrame =
    fallbackFrame ?? buildDefaultFrame(getInitialModel(models), frame?.id ?? 1);
  const model =
    models.find((item) => item.value === frame?.model) ??
    models.find((item) => item.value === baseFrame.model) ??
    getInitialModel(models);

  const product = findProductForSelection(model, {
    productValue: frame?.product,
    groupValue: frame?.group,
  });

  const productHasRegions = hasRegions(product);
  const region = productHasRegions
    ? resolveRegion(model, product, frame?.region, baseFrame.region)
    : null;

  const city = productHasRegions
    ? null
    : resolveCity(model, product, frame?.city, baseFrame.city);

  return {
    id: Number.isInteger(frame?.id) ? frame.id : baseFrame.id,
    model: model.value,
    product: product.value,
    group: product.group,
    region,
    city,
    forecastTime: resolveForecastTime(
      model,
      product,
      frame?.forecastTime,
      baseFrame.forecastTime,
      frame?.init
    ),
    init: isValidForecastInit(frame?.init) ? frame.init : null,
  };
}

function getPersistedFrame(frame) {
  return {
    id: frame.id,
    model: frame.model,
    product: frame.product,
    group: frame.group,
    region: frame.region,
    city: frame.city ?? null,
    forecastTime: frame.forecastTime,
    init: frame.init ?? null,
  };
}

function sanitizeConfig(config, fallback) {
  const quantityFrames = FRAME_LAYOUTS.includes(config?.quantityFrames)
    ? config.quantityFrames
    : fallback.quantityFrames;
  const comparison = config?.comparison;
  const comparisonFrameIds = comparison?.frameIds?.filter((id) =>
    Number.isInteger(id)
  );
  const comparisonAddedFrameIds = comparison?.addedFrameIds?.filter((id) =>
    Number.isInteger(id)
  );

  return {
    showHeaderFooter:
      typeof config?.showHeaderFooter === "boolean"
        ? config.showHeaderFooter
        : fallback.showHeaderFooter,
    quantityFrames,
    comparisonSyncWithReference:
      typeof config?.comparisonSyncWithReference === "boolean"
        ? config.comparisonSyncWithReference
        : fallback.comparisonSyncWithReference,
    comparison:
      comparison?.active &&
      typeof comparison.validTime === "string" &&
      Array.isArray(comparison.frameIds)
        ? {
            active: true,
            validTime: comparison.validTime,
            frameIds: comparisonFrameIds,
            addedFrameIds: Array.isArray(comparison.addedFrameIds)
              ? comparisonAddedFrameIds.filter((id) =>
                  comparisonFrameIds.includes(id)
                )
              : comparisonFrameIds,
            anchorFrameId: Number.isInteger(comparison.anchorFrameId)
              ? comparison.anchorFrameId
              : comparisonFrameIds[0] ?? null,
            baseQuantityFrames: FRAME_LAYOUTS.includes(comparison.baseQuantityFrames)
              ? comparison.baseQuantityFrames
              : Math.max(1, quantityFrames - comparisonFrameIds.length + 1),
            product: comparison.product ?? null,
            region: comparison.region ?? null,
            city: comparison.city ?? null,
          }
        : fallback.comparison,
  };
}

export default function ConfigProvider({ children }) {
  const models = jsonModels;
  const regions = jsonRegions;
  const cities = jsonCities;

  const initialConfig = {
    showHeaderFooter: jsonAppConfig.defaults?.showHeaderFooter ?? true,
    quantityFrames: jsonAppConfig.defaults?.quantityFrames ?? 1,
    comparisonSyncWithReference: true,
    comparison: {
      active: false,
      validTime: null,
      frameIds: [],
      addedFrameIds: [],
      anchorFrameId: null,
      baseQuantityFrames: null,
    },
  };

  const homeFrame = buildDefaultFrames(models)[0];
  const initialRouteState = inspectFramePathname(models, window.location.pathname);
  const shouldCanonicalizeRouteRef = useRef(
    initialRouteState.status !== "invalid"
  );

  const [config, setConfig] = useState(() => {
    const storedConfig = readJsonStorage("config") ?? {};

    return sanitizeConfig(
      { ...storedConfig, comparison: initialConfig.comparison },
      initialConfig
    );
  });
  const configRef = useRef(config);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  const getCurrentConfig = useCallback(() => configRef.current, []);
  const [playbackState, setPlaybackState] = useState(() =>
    createPlaybackState(
      Array.from({ length: MAX_FRAME_COUNT }, (_, index) => index + 1)
    )
  );
  const playbackStateRef = useRef(playbackState);

  useEffect(() => {
    playbackStateRef.current = playbackState;
  }, [playbackState]);

  const applyPlaybackTransition = useCallback((transition) => {
    const result = transition(playbackStateRef.current);
    if (result.state !== playbackStateRef.current) {
      playbackStateRef.current = result.state;
      setPlaybackState(result.state);
    }
    return result;
  }, []);

  const requestIndividualPlayback = useCallback(
    (frameId) =>
      applyPlaybackTransition((state) =>
        requestIndividualPlaybackState(state, frameId)
      ),
    [applyPlaybackTransition]
  );

  const commitIndividualPlayback = useCallback(
    (payload) =>
      applyPlaybackTransition((state) => ({
        state: commitIndividualPlaybackState(state, payload),
      })),
    [applyPlaybackTransition]
  );

  const pauseIndividualPlayback = useCallback(
    (frameId) =>
      applyPlaybackTransition((state) => ({
        state: pauseIndividualPlaybackState(state, frameId),
      })),
    [applyPlaybackTransition]
  );

  const startComparisonPlayback = useCallback(
    (frameIds) =>
      applyPlaybackTransition((state) =>
        startComparisonPlaybackState(state, frameIds)
      ),
    [applyPlaybackTransition]
  );

  const markComparisonFrameLoaded = useCallback(
    (payload) =>
      applyPlaybackTransition((state) => ({
        state: markComparisonFrameLoadedState(state, payload),
      })),
    [applyPlaybackTransition]
  );

  const pauseComparisonPlayback = useCallback(
    () =>
      applyPlaybackTransition((state) => ({
        state: pauseComparisonPlaybackState(state),
      })),
    [applyPlaybackTransition]
  );

  const stopComparisonPlayback = useCallback(
    () =>
      applyPlaybackTransition((state) => ({
        state: stopComparisonPlaybackState(state),
      })),
    [applyPlaybackTransition]
  );

  const startAllPlayback = useCallback(
    (frameIds) =>
      applyPlaybackTransition((state) =>
        startAllPlaybackState(state, frameIds)
      ),
    [applyPlaybackTransition]
  );

  const markAllFrameLoaded = useCallback(
    (payload) =>
      applyPlaybackTransition((state) => ({
        state: markAllFrameLoadedState(state, payload),
      })),
    [applyPlaybackTransition]
  );

  const pauseAllPlayback = useCallback(
    () =>
      applyPlaybackTransition((state) => ({
        state: pauseAllPlaybackState(state),
      })),
    [applyPlaybackTransition]
  );
  const [openPanel, setOpenPanel] = useState(null);
  const [activeFrameId, setActiveFrameId] = useState(1);
  const [routeState, setRouteState] = useState(initialRouteState);

  useEffect(() => {
    if (activeFrameId > config.quantityFrames) {
      setActiveFrameId(1);
    }
  }, [activeFrameId, config.quantityFrames]);

  const [frames, setFrames] = useState(() => {
    const defaultFrames = buildDefaultFrames(models);
    const storedFrames = readJsonStorage("framesPrevisao");
    const hydratedFrames = defaultFrames.map((defaultFrame, index) =>
      normalizeFrame(storedFrames?.[index], models, defaultFrame)
    );

    if (initialRouteState.status === "valid") {
      hydratedFrames[0] = normalizeFrame(
        initialRouteState.frame,
        models,
        hydratedFrames[0]
      );
    } else if (initialRouteState.status === "base") {
      hydratedFrames[0] = defaultFrames[0];
    }

    return hydratedFrames;
  });

  const framesRef = useRef(frames);

  useEffect(() => {
    framesRef.current = frames;
  }, [frames]);

  const syncFramePath = useCallback(
    (frame) => {
      const nextPathname = buildFramePathname(models, frame);
      const nextRouteState = inspectFramePathname(models, nextPathname);

      if (window.location.pathname !== nextPathname) {
        window.history.replaceState(null, "", nextPathname);
      }

      setRouteState(nextRouteState);
    },
    [models]
  );

  const persistFrames = useCallback((nextFrames) => {
    localStorage.setItem(
      "framesPrevisao",
      JSON.stringify(nextFrames.map((frame) => getPersistedFrame(frame)))
    );
  }, []);

  const replaceFrames = useCallback(
    (nextFrames, options = {}) => {
      const { persist = true, syncUrl = false } = options;

      framesRef.current = nextFrames;
      setFrames(nextFrames);

      if (persist) {
        persistFrames(nextFrames);
      }

      if (syncUrl && nextFrames[0]) {
        syncFramePath(nextFrames[0]);
      }
    },
    [persistFrames, syncFramePath]
  );

  const updateFrame = useCallback(
    (frameId, updates, options = {}) => {
      const { persist = true, syncUrl = frameId === 1 } = options;
      const nextFrames = framesRef.current.map((frame) => {
        if (frame.id !== frameId) {
          return frame;
        }

        const partialUpdates =
          typeof updates === "function" ? updates(frame) : updates;

        return normalizeFrame({ ...frame, ...partialUpdates }, models, frame);
      });

      replaceFrames(nextFrames, { persist, syncUrl });
    },
    [models, replaceFrames]
  );

  const resetFrames = useCallback(() => {
    replaceFrames(buildDefaultFrames(models), { persist: true, syncUrl: false });
  }, [models, replaceFrames]);

  const goToFrameRoute = useCallback(
    (frame) => {
      updateFrame(1, frame, { persist: true, syncUrl: true });
    },
    [updateFrame]
  );

  const goToHomeRoute = useCallback(() => {
    goToFrameRoute(homeFrame);
  }, [goToFrameRoute, homeFrame]);

  useEffect(() => {
    if (!shouldCanonicalizeRouteRef.current) {
      return;
    }

    shouldCanonicalizeRouteRef.current = false;
    if (framesRef.current[0]) {
      syncFramePath(framesRef.current[0]);
    }
  }, [syncFramePath]);

  useEffect(() => {
    const handlePopState = () => {
      const nextRouteState = inspectFramePathname(models, window.location.pathname);
      setRouteState(nextRouteState);

      if (nextRouteState.status === "invalid") {
        return;
      }

      if (nextRouteState.status === "base") {
        goToFrameRoute(homeFrame);
        return;
      }

      updateFrame(1, nextRouteState.frame, { persist: true, syncUrl: false });
    };

    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, [goToFrameRoute, homeFrame, models, updateFrame]);

  const updateLocalConfig = (config) => {
    const localConfig = sanitizeConfig(config, initialConfig);
    const persistedConfig = {
      ...localConfig,
      comparison: initialConfig.comparison,
    };
    localStorage.setItem("config", JSON.stringify(persistedConfig));
    setConfig(localConfig);
  };

  const updateLocalFrames = (nextFrames, options = {}) => {
    const normalizedFrames = nextFrames.map((frame, index) =>
      normalizeFrame(
        frame,
        models,
        framesRef.current[index] ?? buildDefaultFrame(getInitialModel(models), index + 1)
      )
    );

    replaceFrames(normalizedFrames, options);
  };

  // Compatibilidade para chamadas antigas: os componentes novos usam as
  // transições nomeadas abaixo, mas estes aliases mantêm o teclado e integrações
  // externas sem reintroduzir estado de animação dentro de `config`.
  const startAllTimer = () => {
    const currentConfig = configRef.current;
    const frameIds = framesRef.current
      .slice(0, currentConfig.quantityFrames)
      .map((frame) => frame.id);
    return startAllPlayback(frameIds);
  };

  const pauseAllTimer = () => pauseAllPlayback();

  const startComparisonTimer = () => {
    const currentConfig = configRef.current;
    const frameIds = (currentConfig.comparison?.frameIds ?? []).filter(
      (frameId) => frameId <= currentConfig.quantityFrames
    );
    if (frameIds.length < 2) {
      return { accepted: false, state: playbackStateRef.current };
    }

    const synchronizedFrames = synchronizeComparisonFrames({
      frames: framesRef.current,
      models,
      quantityFrames: currentConfig.quantityFrames,
      comparison: currentConfig.comparison,
      syncWithReference: currentConfig.comparisonSyncWithReference !== false,
    });
    if (synchronizedFrames !== framesRef.current) {
      replaceFrames(synchronizedFrames, { persist: true, syncUrl: false });
    }

    return startComparisonPlayback(frameIds);
  };

  const pauseComparisonTimer = () => pauseComparisonPlayback();

  return (
    <ConfigContext.Provider
      value={{
        config,
        playbackState,
        setConfig,
        openPanel,
        setOpenPanel,
        activeFrameId,
        setActiveFrameId,
        models,
        regions,
        cities,
        frames,
        routeState,
        homeFrame,
        startAllTimer,
        pauseAllTimer,
        startComparisonTimer,
        pauseComparisonTimer,
        goToFrameRoute,
        goToHomeRoute,
        updateFrame,
        updateLocalFrames,
        updateLocalConfig,
        getCurrentConfig,
        requestIndividualPlayback,
        commitIndividualPlayback,
        pauseIndividualPlayback,
        startComparisonPlayback,
        markComparisonFrameLoaded,
        pauseComparisonPlayback,
        stopComparisonPlayback,
        startAllPlayback,
        markAllFrameLoaded,
        pauseAllPlayback,
        resetFrames,
      }}
    >
      {children}
    </ConfigContext.Provider>
  );
}
