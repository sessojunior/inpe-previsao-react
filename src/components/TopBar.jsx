import { useContext, useEffect, useMemo, useRef } from "react";
import { useQueries } from "@tanstack/react-query";
import { BsArrowsFullscreen } from "react-icons/bs";
import { TbArrowsDiff } from "react-icons/tb";
import {
  FaPause,
  FaPlay,
  FaPlus,
  FaCheck,
  FaTrashAlt,
} from "react-icons/fa";
import { toast } from "react-toastify";

import { ConfigContext } from "../contexts/config-context";
import { createForecastDatesQuery } from "../lib/forecastQueries";
import {
  addFrameToComparison,
  addFrameToComparisonAsReference,
  findComparisonCandidate,
  getComparisonTargetFrameId,
  getComparisonFrameStatus,
  getForecastValidTime,
  removeFrameFromComparison,
  setComparisonReference,
} from "../lib/modelComparison";
import { findProduct } from "../lib/frameSelection";
import {
  COMPARISON_PANEL_ID,
  togglePanel,
} from "../lib/panelState";
import { MAX_FRAME_COUNT } from "../lib/frameLayout";
import FrameLayoutIcon from "./FrameLayoutIcon";
import ComparisonPlayIcon from "./ComparisonPlayIcon";
import { useDismissOnOutside } from "../hooks/useDismissOnOutside";
import {
  canStartComparisonPlayback,
  synchronizeComparisonFrames,
  shouldShowComparisonPlaybackButton,
} from "../lib/comparisonPlayback";
import {
  isPlaybackStatusActive,
} from "../lib/playbackController";

function formatValidTime(validTime) {
  if (!validTime) {
    return "Horário indisponível";
  }

  const formatted = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  }).format(new Date(validTime));

  return `${formatted.replace(",", "")} UTC`;
}

function formatRun(init) {
  if (!init) {
    return "rodada indisponível";
  }

  return `${init.slice(8, 10)}/${init.slice(5, 7)} ${init.slice(11, 13)}Z`;
}

function getFrameStatusLabel(status) {
  if (status.kind === "reference") {
    return "Referência";
  }

  if (status.kind === "compared") {
    return "Na comparação";
  }

  if (status.kind === "compatible") {
    return "Compatível, não incluído";
  }

  const reasonLabels = {
    product: "produto diferente",
    region: "região diferente",
    "valid-time": "horário válido diferente",
    missing: "dados insuficientes",
  };
  return `Fora da comparação · ${reasonLabels[status.reason] ?? "não compatível"}`;
}

function getFrameStatusClass(status) {
  if (status.kind === "reference" || status.kind === "compared") {
    return "text-blue-700";
  }

  if (status.kind === "compatible") {
    return "text-green-700";
  }

  return "text-gray-500";
}

export default function TopBar() {
  const {
    config,
    playbackState,
    frames,
    models,
    startAllPlayback,
    pauseAllPlayback,
    startComparisonPlayback,
    pauseComparisonPlayback,
    stopComparisonPlayback,
    updateLocalConfig,
    updateLocalFrames,
    openPanel,
    setOpenPanel,
  } = useContext(ConfigContext);
  const comparisonOpen = openPanel === COMPARISON_PANEL_ID;
  const comparisonMenuRef = useRef(null);
  useDismissOnOutside(comparisonMenuRef, comparisonOpen, setOpenPanel);

  const classButton =
    "size-9 md:size-[38px] inline-flex justify-center items-center gap-2 rounded-full font-medium text-gray-700 hover:bg-blue-200 text-xs md:text-sm";
  const classButtonActive =
    "size-9 md:size-[38px] inline-flex justify-center items-center gap-2 rounded-full font-medium bg-blue-600 text-gray-50 hover:bg-blue-500 text-xs md:text-sm";
  const classIcon = "size-5 shrink-0";
  const classActionButton =
    "inline-flex size-8 shrink-0 items-center justify-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500";
  const classActionButtonActive =
    "inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-transparent text-blue-700 transition-colors cursor-default focus:outline-none focus:ring-2 focus:ring-blue-500";
  const visibleFrames = frames.slice(0, config.quantityFrames);
  const storedComparison = config.comparison?.active
    ? config.comparison
    : null;
  const comparisonStateAvailable = Boolean(
    storedComparison?.active &&
      Array.isArray(storedComparison.frameIds) &&
      storedComparison.frameIds.length >= 2 &&
      storedComparison.frameIds.every((frameId) =>
        visibleFrames.some((frame) => frame.id === frameId)
      )
  );
  const storedAnchorFrameId =
    storedComparison?.anchorFrameId ?? storedComparison?.frameIds?.[0];
  const referenceFrame =
    frames.find(
      (frame) =>
        frame.id === (comparisonStateAvailable ? storedAnchorFrameId : 1)
    ) ?? visibleFrames[0];
  const anchorModel = models.find(
    (model) => model.value === referenceFrame?.model
  );
  const anchorProduct = findProduct(anchorModel, referenceFrame?.product);
  const anchorValidTime = getForecastValidTime(
    referenceFrame?.init,
    referenceFrame?.forecastTime
  );
  const canCompare = Boolean(
    referenceFrame?.region &&
      referenceFrame?.init &&
      referenceFrame?.forecastTime !== null &&
      anchorModel?.urlImage &&
      anchorProduct
  );
  const targetFrameId = getComparisonTargetFrameId(
    config.quantityFrames,
    MAX_FRAME_COUNT
  );

  const comparisonQueries = useMemo(
    () =>
      models.map((model) => {
        const query = createForecastDatesQuery(model);
        return {
          ...query,
          enabled: comparisonOpen && canCompare && query.enabled,
        };
      }),
    [canCompare, comparisonOpen, models]
  );
  const dateQueries = useQueries({ queries: comparisonQueries });

  const candidates = useMemo(() => {
    if (!canCompare) {
      return [];
    }

    return models
      .map((candidateModel, index) =>
        findComparisonCandidate({
          anchorFrame: referenceFrame,
          anchorModel,
          candidateModel,
          candidateDates: dateQueries[index]?.data ?? [],
        })
      )
      .filter(Boolean);
  }, [anchorModel, canCompare, dateQueries, models, referenceFrame]);

  const datesLoading =
    comparisonOpen && canCompare && dateQueries.some((query) => query.isPending);
  const datesError =
    comparisonOpen && canCompare && dateQueries.some((query) => query.isError);
  const comparisonConfig = storedComparison;
  const comparison = comparisonStateAvailable ? comparisonConfig : null;
  const comparisonSyncWithReference =
    config.comparisonSyncWithReference !== false;
  const canPlayComparison = canStartComparisonPlayback({
    frames,
    quantityFrames: config.quantityFrames,
    comparison,
    models,
    syncWithReference: comparisonSyncWithReference,
  });
  const isComparisonPlaying = isPlaybackStatusActive(
    playbackState.comparison.status
  );
  const hasActiveComparison = Boolean(storedComparison?.active && storedComparison.frameIds?.length >= 2);
  const showComparisonPlaybackButton = shouldShowComparisonPlaybackButton({
    hasComparison: hasActiveComparison,
    canPlay: canPlayComparison,
    isPlaying: isComparisonPlaying,
  });
  const comparisonPlaybackDisabled =
    hasActiveComparison && !canPlayComparison && !isComparisonPlaying;

  const visibleFrameEntries = useMemo(
    () =>
      visibleFrames.map((frame) => {
        const model = models.find((item) => item.value === frame.model);
        const product = findProduct(model, frame.product);
        const status = getComparisonFrameStatus({
          frame,
          anchorFrame: referenceFrame,
          anchorModel,
          frameModel: model,
          comparison,
        });

        return { frame, model, product, status };
      }),
    [anchorModel, comparison, models, referenceFrame, visibleFrames]
  );

  const comparisonItems = useMemo(() => {
    return visibleFrameEntries.filter(
      ({ frame, status }) =>
        status.kind === "compared" && frame.id !== referenceFrame.id
    );
  }, [referenceFrame.id, visibleFrameEntries]);
  const hasAddedComparisonFrames = comparisonItems.some(({ frame }) =>
    comparison?.addedFrameIds?.includes(frame.id)
  );

  const availableCandidates = useMemo(
    () =>
      candidates.filter(
        (candidate) =>
          !comparisonItems.some(
            ({ frame }) =>
              frame.model === candidate.frame.model &&
              frame.init === candidate.frame.init &&
              frame.forecastTime === candidate.frame.forecastTime
          )
      ),
    [candidates, comparisonItems]
  );

  useEffect(() => {
    if (
      !isComparisonPlaying ||
      !comparisonSyncWithReference ||
      !comparisonStateAvailable ||
      !comparison
    ) {
      return;
    }

    const synchronizedFrames = synchronizeComparisonFrames({
      frames,
      models,
      quantityFrames: config.quantityFrames,
      comparison,
      syncWithReference: comparisonSyncWithReference,
    });

    if (synchronizedFrames !== frames) {
      updateLocalFrames(synchronizedFrames, { persist: true, syncUrl: false });
    }
  }, [
    comparison,
    comparisonStateAvailable,
    comparisonSyncWithReference,
    config.quantityFrames,
    frames,
    isComparisonPlaying,
    models,
    updateLocalFrames,
  ]);

  useEffect(() => {
    if (!comparisonConfig || comparisonStateAvailable) {
      return;
    }

    updateLocalConfig({
      ...config,
      comparison: {
        active: false,
        validTime: null,
        frameIds: [],
      },
    });
  }, [comparisonConfig, comparisonStateAvailable, config, updateLocalConfig]);

  const handleFullScreen = () => {
    updateLocalConfig({
      ...config,
      showHeaderFooter: !config.showHeaderFooter,
    });
  };

  const handleComparisonSyncChange = () => {
    pauseComparisonPlayback();
    updateLocalConfig({
      ...config,
      comparisonSyncWithReference: !comparisonSyncWithReference,
    });
  };

  const handleQuantityFrames = ({ quantity }) => {
    setOpenPanel(null);
    pauseAllPlayback();
    stopComparisonPlayback();
    updateLocalConfig({
      ...config,
      quantityFrames: quantity,
      comparison: {
        active: false,
        validTime: null,
        frameIds: [],
      },
    });
  };

  const handleAddComparison = (candidate) => {
    if (!targetFrameId) {
      toast.warn("Todos os quadros já estão visíveis. Nenhum quadro foi alterado.");
      return;
    }

    const nextFrames = frames.map((frame) =>
      frame.id === targetFrameId
        ? { ...frame, ...candidate.frame }
        : frame
    );
    const anchorFrameId = comparison?.anchorFrameId ?? referenceFrame?.id;
    const baseQuantityFrames =
      comparison?.baseQuantityFrames ?? config.quantityFrames;
    const frameIds = [
      ...(comparison?.frameIds ?? [anchorFrameId]),
      targetFrameId,
    ].filter((id, index, values) => id && values.indexOf(id) === index);

    pauseAllPlayback();
    stopComparisonPlayback();
    updateLocalFrames(nextFrames, { persist: true, syncUrl: false });
    updateLocalConfig({
      ...config,
      quantityFrames: targetFrameId,
      comparison: {
        active: true,
        validTime: candidate.validTime,
        frameIds,
        addedFrameIds: [
          ...(comparison?.addedFrameIds ?? []),
          targetFrameId,
        ].filter((id, index, values) => values.indexOf(id) === index),
        anchorFrameId,
        baseQuantityFrames,
        product: referenceFrame.product,
        region: referenceFrame.region,
        city: referenceFrame.city ?? null,
      },
    });
    setOpenPanel(null);
    toast.success(
      `${candidate.model.label} adicionado para ${formatValidTime(
        candidate.validTime
      )}.`
    );
  };

  const handleIncludeVisibleFrame = (entry) => {
    const result = addFrameToComparison({
      frames,
      quantityFrames: config.quantityFrames,
      comparison,
      anchorFrame: referenceFrame,
      anchorModel,
      frameModel: entry.model,
      frameId: entry.frame.id,
    });

    if (!result) {
      toast.warn("Não foi possível adicionar este quadro à comparação.");
      return;
    }

    pauseAllPlayback();
    stopComparisonPlayback();
    updateLocalConfig({
      ...config,
      comparison: result.comparison,
    });
    toast.success(`${entry.model.label} incluído na comparação.`);
  };

  const handleRemoveComparison = (entry) => {
    const result = removeFrameFromComparison({
      frames,
      quantityFrames: config.quantityFrames,
      comparison,
      frameId: entry.frame.id,
    });

    if (!result) {
      toast.warn("Não foi possível remover este quadro da comparação.");
      return;
    }

    pauseAllPlayback();
    stopComparisonPlayback();
    updateLocalConfig({
      ...config,
      comparison: result.comparison,
    });
    toast.success(`${entry.model.label} removido da comparação.`);
  };

  const handleSetComparisonReference = (entry) => {
    const result =
      entry.status.kind === "compatible"
        ? addFrameToComparisonAsReference({
            frames,
            quantityFrames: config.quantityFrames,
            comparison,
            anchorFrame: referenceFrame,
            anchorModel,
            frameModel: entry.model,
            frameId: entry.frame.id,
          })
        : setComparisonReference({
            frames,
            comparison,
            frameId: entry.frame.id,
          });

    if (!result) {
      toast.warn("Não foi possível definir este quadro como referência.");
      return;
    }

    pauseAllPlayback();
    stopComparisonPlayback();
    updateLocalConfig({
      ...config,
      comparison: result.comparison,
    });
    toast.success(`${entry.model.label} agora é o quadro de referência.`);
  };

  const handleExitComparison = () => {
    pauseAllPlayback();
    stopComparisonPlayback();
    updateLocalConfig({
      ...config,
      comparison: {
        active: false,
        validTime: null,
        frameIds: [],
      },
    });
    setOpenPanel(null);
  };

  const canPlayAll =
    visibleFrames.length > 0 &&
    visibleFrames.every(
      (frame) => frame.forecastTime !== null && frame.init !== null
    );
  const isAllPlaying =
    canPlayAll && isPlaybackStatusActive(playbackState.all.status);

  const handleComparisonPlayback = () => {
    if (isComparisonPlaying) {
      pauseComparisonPlayback();
      return;
    }

    const frameIds = (comparison?.frameIds ?? []).filter((frameId) =>
      visibleFrames.some((frame) => frame.id === frameId)
    );
    if (frameIds.length < 2) {
      return;
    }

    if (comparisonSyncWithReference) {
      const synchronizedFrames = synchronizeComparisonFrames({
        frames,
        models,
        quantityFrames: config.quantityFrames,
        comparison,
        syncWithReference: true,
      });
      if (synchronizedFrames !== frames) {
        updateLocalFrames(synchronizedFrames, { persist: true, syncUrl: false });
      }
    }

    startComparisonPlayback(frameIds);
  };

  return (
    <header className="flex justify-start md:justify-between items-center px-4 w-full h-16 bg-gray-100 border border-y-gray-300">
      <div className="relative flex items-center gap-1 lg:min-w-40">
        <button
          className={!config.showHeaderFooter ? classButtonActive : classButton}
          onClick={handleFullScreen}
          title="Exibir ou ocultar o cabeçalho e rodapé da página"
        >
          <BsArrowsFullscreen className={classIcon} />
        </button>
        <div
          ref={comparisonMenuRef}
          className="relative flex items-center gap-1"
        >
        <button
          className={comparisonOpen || comparison ? classButtonActive : classButton}
          onClick={() =>
            setOpenPanel((currentPanel) =>
              togglePanel(currentPanel, COMPARISON_PANEL_ID)
            )
          }
          title="Comparar modelos pela previsão sincronizada"
          aria-label="Comparar modelos"
          aria-haspopup="dialog"
          aria-expanded={comparisonOpen}
          aria-controls="model-comparison-menu"
        >
          <TbArrowsDiff className={classIcon} />
        </button>

        {showComparisonPlaybackButton && (
          <button
            type="button"
            className={`${isComparisonPlaying ? classButtonActive : classButton} disabled:cursor-not-allowed disabled:opacity-50`}
            disabled={comparisonPlaybackDisabled}
            aria-disabled={comparisonPlaybackDisabled}
            onClick={
              handleComparisonPlayback
            }
            title={
              isComparisonPlaying
                ? "Pausar a animação dos quadros comparados"
                : "Iniciar animação somente dos quadros comparados"
            }
            aria-label={
              isComparisonPlaying
                ? "Pausar animação da comparação"
                : "Iniciar animação da comparação"
            }
          >
            <ComparisonPlayIcon isPlaying={isComparisonPlaying} />
          </button>
        )}

        {comparisonOpen && (
          <div
            id="model-comparison-menu"
            role="dialog"
            aria-labelledby="model-comparison-title"
            className="absolute left-0 top-12 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-md border border-gray-200 bg-white text-left shadow-lg"
          >
            <div className="border-b border-gray-200 p-4">
              <p id="model-comparison-title" className="text-sm font-bold">
                Modelos para comparar
              </p>
              <p className="mt-1 text-xs text-gray-600">
                Escolha um modelo para adicionar outro quadro à comparação.
              </p>
              {canCompare ? (
                <>
                  <p className="mt-3 text-[11px] font-bold uppercase tracking-wide text-gray-500">
                    Quadro de referência
                  </p>
                  <p className="mt-1 text-xs text-gray-700">
                    {anchorModel.label} · {anchorProduct.label || anchorProduct.value}
                  </p>
                  <p className="text-xs text-gray-600">
                    Região: {referenceFrame.region}
                  </p>
                  <p className="text-xs font-medium text-blue-700">
                    Válido em: {formatValidTime(anchorValidTime)}
                  </p>
                </>
              ) : (
                <p className="mt-2 text-xs text-gray-600">
                  Selecione uma inicialização, horário e região em um quadro de
                  mapa para encontrar comparações.
                </p>
              )}
            </div>

            {comparison && (
              <div className="border-b border-gray-200 bg-blue-50 p-4 text-xs">
                <p className="font-bold text-blue-900">Comparação ativa</p>
                <p className="text-blue-800">
                  {comparisonSyncWithReference
                    ? `Avanço da referência: +${Number(referenceFrame.forecastTime)}h`
                    : "Horários independentes"}
                </p>
                <div className="mt-3 flex items-center justify-between gap-3 rounded-md border border-blue-100 bg-white p-3">
                  <div className="min-w-0 pr-2">
                    <p
                      id="comparison-sync-label"
                      className="text-xs font-bold text-blue-900"
                    >
                      Sincronizar pelo quadro de referência
                    </p>
                    <p
                      id="comparison-sync-description"
                      className="mt-1 text-[11px] leading-4 text-blue-800"
                    >
                      {comparisonSyncWithReference
                        ? "Durante a animação, usa o horário e o intervalo da referência para avançar todos os quadros. Cada modelo mantém sua própria rodada."
                        : "Cada quadro usa seu próprio horário e intervalo, sem exigir o mesmo horário válido."}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={comparisonSyncWithReference}
                    aria-labelledby="comparison-sync-label"
                    aria-describedby="comparison-sync-description"
                    onClick={handleComparisonSyncChange}
                    title={
                      comparisonSyncWithReference
                        ? "Desativar sincronização pelo quadro de referência"
                        : "Ativar sincronização pelo quadro de referência"
                    }
                    className="relative flex size-10 shrink-0 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                  >
                    <span
                      aria-hidden="true"
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-200 ${
                        comparisonSyncWithReference
                          ? "bg-blue-600"
                          : "bg-gray-300"
                      }`}
                    >
                      <span
                        className={`block size-4 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                          comparisonSyncWithReference
                            ? "translate-x-[18px]"
                            : "translate-x-[2px]"
                        }`}
                      />
                    </span>
                  </button>
                </div>
                <button
                  className="mt-2 text-xs font-bold text-blue-700 underline"
                  onClick={handleExitComparison}
                >
                  Sair da comparação
                </button>
              </div>
            )}

            {visibleFrameEntries.length > 0 && (
              <div className="border-b border-gray-200 p-3">
                <p className="px-1 text-[11px] font-bold uppercase tracking-wide text-gray-500">
                  Quadros exibidos
                </p>
                <div className="mt-1 space-y-1">
                  {visibleFrameEntries.map((entry) => (
                    <div
                      key={entry.frame.id}
                      className="group flex items-center justify-between rounded-md bg-gray-50 px-2 py-2"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-bold">
                          {entry.model?.label ?? "Modelo indisponível"}
                        </span>
                        <span className="block text-[11px] text-gray-600">
                          Rodada {formatRun(entry.frame.init)} · previsão +
                          {Number(entry.frame.forecastTime)}h
                        </span>
                        <span
                          className={`block text-[11px] font-medium ${getFrameStatusClass(
                            entry.status
                          )}`}
                        >
                          {getFrameStatusLabel(entry.status)}
                        </span>
                      </span>
                      <div
                        className={`ml-2 flex shrink-0 items-center gap-1 ${
                          entry.status.kind === "reference"
                            ? ""
                            : "transition-opacity md:opacity-0 md:pointer-events-none md:group-hover:opacity-100 md:group-hover:pointer-events-auto md:group-focus-within:opacity-100 md:group-focus-within:pointer-events-auto"
                        }`}
                      >
                        {entry.status.kind === "reference" && (
                          <button
                            type="button"
                            disabled
                            aria-pressed="true"
                            aria-label="Quadro de referência atual"
                            title="Quadro de referência atual"
                            className={classActionButtonActive}
                          >
                            <FaCheck className="size-4" aria-hidden="true" />
                          </button>
                        )}
                        {(entry.status.kind === "compared" ||
                          entry.status.kind === "compatible") && (
                          <button
                            type="button"
                            className={`${classActionButton} text-blue-700 hover:bg-blue-100`}
                            onClick={() => handleSetComparisonReference(entry)}
                            aria-label={`Tornar ${entry.model.label} o quadro de referência`}
                            title={`Tornar ${entry.model.label} o quadro de referência`}
                          >
                            <FaCheck className="size-4" aria-hidden="true" />
                          </button>
                        )}
                        {entry.status.kind === "compatible" && (
                          <button
                            type="button"
                            className={`${classActionButton} text-green-700 hover:bg-green-100`}
                            onClick={() => handleIncludeVisibleFrame(entry)}
                            aria-label={`Incluir ${entry.model.label} na comparação`}
                            title={`Adicionar ${entry.model.label} à comparação`}
                          >
                            <FaPlus className="size-4" aria-hidden="true" />
                          </button>
                        )}
                        {comparison && entry.status.kind === "compared" && (
                          <button
                            type="button"
                            className={`${classActionButton} text-red-700 hover:bg-red-100`}
                            onClick={() => handleRemoveComparison(entry)}
                            aria-label={`Remover ${entry.model.label} da comparação`}
                            title={`Remover ${entry.model.label} da comparação`}
                          >
                            <FaTrashAlt className="size-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="max-h-72 overflow-y-auto p-2">
              {datesLoading && (
                <p className="p-3 text-xs text-gray-600" role="status">
                  Procurando modelos com o mesmo horário válido...
                </p>
              )}
              {!datesLoading && !canCompare && (
                <p className="p-3 text-xs text-gray-600" role="status">
                  Para comparar, selecione no quadro um modelo, região,
                  inicialização e horário de previsão.
                </p>
              )}
              {!datesLoading && datesError && (
                <p className="p-3 text-xs text-gray-600" role="alert">
                  Não foi possível consultar todas as datas agora. Tente abrir
                  a lista novamente em alguns instantes.
                </p>
              )}
              {!datesLoading && canCompare && !datesError && !targetFrameId && (
                <p className="p-3 text-xs text-gray-600" role="status">
                  {hasAddedComparisonFrames
                    ? `Os ${MAX_FRAME_COUNT} quadros já estão visíveis. Remova um quadro acima ou reduza a quantidade de quadros para adicionar outro.`
                    : `Os ${MAX_FRAME_COUNT} quadros já estão visíveis. Reduza a quantidade de quadros para adicionar outro.`}
                </p>
              )}
              {!datesLoading &&
                canCompare &&
                !datesError &&
                targetFrameId &&
                availableCandidates.length === 0 && (
                <p className="p-3 text-xs text-gray-600">
                  Nenhuma outra opção com este mesmo horário válido foi encontrada.
                </p>
              )}
              {targetFrameId && availableCandidates.length > 0 && (
                <p className="px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wide text-gray-500">
                  Opções disponíveis
                </p>
              )}
              {targetFrameId &&
                availableCandidates.map((candidate) => (
                <button
                  key={candidate.model.value}
                  type="button"
                  className="group flex w-full items-center justify-between rounded-md p-3 text-left hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
                  onClick={() => handleAddComparison(candidate)}
                  aria-label={`Adicionar ${candidate.model.label} à comparação`}
                >
                  <span>
                    <span className="block text-sm font-bold">
                      {candidate.model.label}
                    </span>
                    <span className="block text-xs text-gray-600">
                      Rodada {formatRun(candidate.frame.init)} · previsão +
                      {Number(candidate.frame.forecastTime)}h
                    </span>
                  </span>
                  <span
                    className="ml-3 inline-flex size-8 shrink-0 items-center justify-center rounded-full text-blue-700 transition-opacity hover:bg-blue-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
                    title={`Adicionar ${candidate.model.label} à comparação`}
                    aria-hidden="true"
                  >
                    <FaPlus className="size-4" />
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
        </div>
      </div>
      <div className="w-full flex lg:flex-grow text-center justify-center">
        <h2 className="text-md md:text-xl font-medium">Previsão Numérica</h2>
      </div>
      <div className="flex gap-1">
        {canPlayAll && (
          <>
            {isAllPlaying ? (
              <button
                className={classButtonActive}
                onClick={pauseAllPlayback}
                title="Pausar a animação de todos os quadros"
              >
                <FaPause className={classIcon} />
              </button>
            ) : (
              <button
                className={classButton}
                onClick={() =>
                  startAllPlayback(visibleFrames.map((frame) => frame.id))
                }
                title="Iniciar animação de todos os quadros, desde o início, de forma sincronizada"
              >
                <FaPlay className={classIcon} />
              </button>
            )}
          </>
        )}
        <button
          className={
            config.quantityFrames === 1 ? classButtonActive : classButton
          }
          onClick={() => handleQuantityFrames({ quantity: 1 })}
          title="Exibir 1 quadro na página"
        >
          <FrameLayoutIcon quantity={1} className={classIcon} />
        </button>
        <button
          className={
            config.quantityFrames === 2 ? classButtonActive : classButton
          }
          onClick={() => handleQuantityFrames({ quantity: 2 })}
          title="Exibir 2 quadros na página"
        >
          <FrameLayoutIcon quantity={2} className={classIcon} />
        </button>
        <button
          className={`${
            config.quantityFrames === 3 ? classButtonActive : classButton
          } hidden 2xl:inline-flex`}
          onClick={() => handleQuantityFrames({ quantity: 3 })}
          title="Exibir 3 quadros na página"
        >
          <FrameLayoutIcon quantity={3} className={classIcon} />
        </button>
        <button
          className={`${
            config.quantityFrames === 4 ? classButtonActive : classButton
          } hidden lg:inline-flex`}
          onClick={() => handleQuantityFrames({ quantity: 4 })}
          title="Exibir 4 quadros na página"
        >
          <FrameLayoutIcon quantity={4} className={classIcon} />
        </button>
        <button
          className={`${
            config.quantityFrames === 5 ? classButtonActive : classButton
          } hidden 2xl:inline-flex`}
          onClick={() => handleQuantityFrames({ quantity: 5 })}
          title="Exibir 5 quadros em três acima e dois abaixo"
          aria-label="Exibir 5 quadros em três acima e dois abaixo"
        >
          <FrameLayoutIcon quantity={5} className={classIcon} />
        </button>
        <button
          className={`${
            config.quantityFrames === 6 ? classButtonActive : classButton
          } hidden 2xl:inline-flex`}
          onClick={() => handleQuantityFrames({ quantity: 6 })}
          title="Exibir 6 quadros em duas linhas de três"
          aria-label="Exibir 6 quadros em duas linhas de três"
        >
          <FrameLayoutIcon quantity={6} className={classIcon} />
        </button>
      </div>
    </header>
  );
}
