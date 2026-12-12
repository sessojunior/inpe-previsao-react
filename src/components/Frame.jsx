import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ConfigContext } from "../contexts/config-context";

import FrameTop from "./FrameTop";
import FrameImage from "./FrameImage";
import {
  expandForecastInits,
  resolveForecastTime,
} from "../lib/frameSelection";
import {
  createForecastDatesQuery,
  getForecastDatesViewState,
} from "../lib/forecastQueries";
import {
  COMPARED_FRAME_CLASS,
  getComparisonToggleFrameIds,
  isFrameInComparison,
} from "../lib/frameVisualState";
import {
  addFrameToComparison,
  getComparisonFrameStatus,
  removeFrameFromComparison,
  removeVisibleFrame,
} from "../lib/modelComparison";
import { getFramePlayback } from "../lib/playbackController";

export default function Frame({ id }) {
  const {
    config,
    playbackState,
    models,
    frames,
    resetFrames,
    updateFrame,
    updateLocalFrames,
    updateLocalConfig,
    pauseAllPlayback,
    stopComparisonPlayback,
    activeFrameId,
    setActiveFrameId,
  } =
    useContext(ConfigContext);

  const frame = frames.find((item) => item.id === id);
  const model = models.find((item) => item.value === frame?.model);
  const [loadingImages, setLoadingImages] = useState(false);
  const [downloadImageUrl, setDownloadImageUrl] = useState("");

  const datesQuery = useQuery(createForecastDatesQuery(model));
  const expandedDates = useMemo(
    () =>
      model && datesQuery.data
        ? expandForecastInits(datesQuery.data, model)
        : [],
    [datesQuery.data, model]
  );
  const { dates, datesStatus } = model?.urlDates
    ? getForecastDatesViewState({
        data: expandedDates,
        isPending: datesQuery.isPending,
        isError: datesQuery.isError,
      })
    : { dates: [], datesStatus: "empty" };

  useEffect(() => {
    if (
      dates.length === 0 ||
      (frame?.init && dates.includes(frame.init))
    ) {
      return;
    }

    const product = model.options.products.find(
      (item) => item.value === frame?.product
    );
    updateFrame(id, {
      init: dates[0],
      forecastTime: resolveForecastTime(
        model,
        product,
        frame?.forecastTime,
        undefined,
        dates[0]
      ),
    });
  }, [
    dates,
    frame?.forecastTime,
    frame?.init,
    frame?.product,
    id,
    model,
    updateFrame,
  ]);

  useEffect(() => {
    if (frame && model) {
      return undefined;
    }

    const recoveryTimer = setTimeout(() => {
      resetFrames();
      window.location.reload();
    }, 5000);

    return () => clearTimeout(recoveryTimer);
  }, [frame, model, resetFrames]);

  const storedComparison = config.comparison?.active
    ? config.comparison
    : null;
  const comparisonStateAvailable = Boolean(
    storedComparison?.active &&
      Array.isArray(storedComparison.frameIds) &&
      storedComparison.frameIds.length >= 2 &&
      storedComparison.frameIds.every((frameId) =>
        frames.some(
          (visibleFrame) =>
            visibleFrame.id === frameId && frameId <= config.quantityFrames
        )
      )
  );
  const comparison = comparisonStateAvailable ? storedComparison : null;
  const referenceFrame =
    frames.find((item) => item.id === (comparison?.anchorFrameId ?? 1)) ??
    frames[0];
  const referenceModel = models.find(
    (item) => item.value === referenceFrame?.model
  );
  const comparisonStatus = getComparisonFrameStatus({
    frame,
    anchorFrame: referenceFrame,
    anchorModel: referenceModel,
    frameModel: model,
    comparison,
  });
  const comparisonToggleFrameIds = getComparisonToggleFrameIds({
    frames,
    quantityFrames: config.quantityFrames,
  });
  const showComparisonToggle = Boolean(
    frame && comparisonToggleFrameIds.includes(frame.id)
  );
  const isComparisonReference = Boolean(
    frame && referenceFrame && frame.id === referenceFrame.id
  );
  const isComparisonToggleActive = isComparisonReference
    ? Boolean(comparison?.active && comparison.frameIds?.length > 1)
    : comparisonStatus.kind === "compared";
  const isComparisonToggleDisabled =
    isComparisonReference || comparisonStatus.kind === "outside";

  const handleToggleComparison = useCallback(() => {
    if (!showComparisonToggle || isComparisonToggleDisabled) {
      return;
    }

    const result = isComparisonToggleActive
      ? removeFrameFromComparison({
          frames,
          quantityFrames: config.quantityFrames,
          comparison,
          frameId: id,
        })
      : addFrameToComparison({
          frames,
          quantityFrames: config.quantityFrames,
          comparison,
          anchorFrame: referenceFrame,
          anchorModel: referenceModel,
          frameModel: model,
          frameId: id,
        });

    if (!result) {
      return;
    }

    pauseAllPlayback();
    stopComparisonPlayback();
    updateLocalConfig({
      ...config,
      comparison: result.comparison,
    });
  }, [
    comparison,
    config,
    frames,
    id,
    isComparisonToggleActive,
    isComparisonToggleDisabled,
    model,
    referenceFrame,
    referenceModel,
    showComparisonToggle,
    pauseAllPlayback,
    stopComparisonPlayback,
    updateLocalConfig,
  ]);

  const handleCloseFrame = useCallback(() => {
    const result = removeVisibleFrame({
      frames,
      quantityFrames: config.quantityFrames,
      comparison,
      frameId: id,
    });

    if (!result) {
      return;
    }

    pauseAllPlayback();
    stopComparisonPlayback();
    setActiveFrameId(Math.min(activeFrameId, result.quantityFrames));
    updateLocalFrames(result.frames, { persist: true, syncUrl: false });
    updateLocalConfig({
      ...config,
      quantityFrames: result.quantityFrames,
      comparison: result.comparison,
    });
  }, [
    activeFrameId,
    comparison,
    config,
    frames,
    id,
    pauseAllPlayback,
    setActiveFrameId,
    stopComparisonPlayback,
    updateLocalConfig,
    updateLocalFrames,
  ]);

  // Corrigindo bug de values errados no model ou frame
  // Se não foi possível carregar o arquivo JSON de Config.jsx
  if (!frame || !model) {
    console.error(
      "É provável que não tenha sido possível carregar o arquivo models.json ou regions.json em Config.jsx."
    );

    return (
      <div className="p-8 text-red-500">
        Foi feita uma atualização no aplicativo. Aguarde um momento que a página será recarregada novamente.
      </div>
    );
  }

  let classFrame = "";
  if (config.quantityFrames !== 1) {
    classFrame = "border-r border-b border-gray-r-300";
  }
  const isCompared = isFrameInComparison(id, comparison);
  const isFramePlaying = getFramePlayback(playbackState, id).status === "playing";
  const frameSurfaceClass = isCompared
    ? COMPARED_FRAME_CLASS
    : "hover:bg-gray-50";

  return (
    <div
      className={`frame-card group flex flex-col p-4 w-full ${frameSurfaceClass} ${classFrame}`}
      data-frame-id={id}
      onMouseEnter={() => setActiveFrameId(id)}
      onFocusCapture={() => setActiveFrameId(id)}
    >
      <FrameTop
        frame={frame}
        model={model}
        dates={dates}
        datesStatus={datesStatus}
        loadingImages={loadingImages}
        setLoadingImages={setLoadingImages}
      />
      <FrameImage
        frame={frame}
        model={model}
        dates={dates}
        loadingImages={loadingImages}
        isFramePlaying={isFramePlaying}
        downloadImageUrl={downloadImageUrl}
        setDownloadImageUrl={setDownloadImageUrl}
        showComparisonToggle={showComparisonToggle}
        isComparisonActive={isComparisonToggleActive}
        isComparisonToggleDisabled={isComparisonToggleDisabled}
        isComparisonReference={isComparisonReference}
        onToggleComparison={handleToggleComparison}
        canCloseFrame={config.quantityFrames > 1}
        onCloseFrame={handleCloseFrame}
      />
    </div>
  );
}
