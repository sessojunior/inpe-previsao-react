import { useContext, useEffect, useMemo } from "react";
import { useQueries } from "@tanstack/react-query";
import { BsArrowsFullscreen, BsBorderAll } from "react-icons/bs";
import {
  TbArrowsDiff,
  TbColumns1,
  TbColumns2,
  TbColumns3,
} from "react-icons/tb";
import { FaChevronRight, FaPause, FaPlay } from "react-icons/fa";
import { toast } from "react-toastify";

import { ConfigContext } from "../contexts/config-context";
import { createForecastDatesQuery } from "../lib/forecastQueries";
import {
  findComparisonCandidate,
  getComparisonTargetFrameId,
  getComparisonFrameStatus,
  getForecastValidTime,
  isComparisonAligned,
  removeComparisonFrame,
} from "../lib/modelComparison";
import { findProduct } from "../lib/frameSelection";
import {
  COMPARISON_PANEL_ID,
  togglePanel,
} from "../lib/panelState";

const MAX_FRAMES = 4;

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
    frames,
    models,
    activeFrameId,
    startAllTimer,
    pauseAllTimer,
    updateLocalConfig,
    updateLocalFrames,
    openPanel,
    setOpenPanel,
  } = useContext(ConfigContext);
  const comparisonOpen = openPanel === COMPARISON_PANEL_ID;

  const classButton =
    "size-9 md:size-[38px] inline-flex justify-center items-center gap-2 rounded-full font-medium text-gray-700 hover:bg-blue-200 text-xs md:text-sm";
  const classButtonActive =
    "size-9 md:size-[38px] inline-flex justify-center items-center gap-2 rounded-full font-medium bg-blue-600 text-gray-50 hover:bg-blue-500 text-xs md:text-sm";
  const visibleFrames = frames.slice(0, config.quantityFrames);
  const activeFrame =
    visibleFrames.find((frame) => frame.id === activeFrameId) ?? visibleFrames[0];
  const storedComparison = config.comparison?.active
    ? config.comparison
    : null;
  const storedAnchorFrameId =
    storedComparison?.anchorFrameId ?? storedComparison?.frameIds?.[0];
  const referenceFrame =
    frames.find((frame) => frame.id === storedAnchorFrameId) ?? activeFrame;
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
    MAX_FRAMES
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
  const comparisonAligned = isComparisonAligned({
    frames,
    quantityFrames: config.quantityFrames,
    comparison: comparisonConfig,
  });
  const comparison = comparisonAligned ? comparisonConfig : null;

  const visibleFrameEntries = useMemo(
    () =>
      visibleFrames.map((frame) => {
        const model = models.find((item) => item.value === frame.model);
        const product = findProduct(model, frame.product);
        const status = getComparisonFrameStatus({
          frame,
          anchorFrame: referenceFrame,
          comparison,
        });

        return { frame, model, product, status };
      }),
    [comparison, models, referenceFrame, visibleFrames]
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
    if (!comparisonConfig || comparisonAligned) {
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
  }, [comparisonAligned, comparisonConfig, config, updateLocalConfig]);

  const handleFullScreen = () => {
    updateLocalConfig({
      ...config,
      showHeaderFooter: !config.showHeaderFooter,
    });
  };

  const handleQuantityFrames = ({ quantity }) => {
    setOpenPanel(null);
    updateLocalConfig({
      ...config,
      quantityFrames: quantity,
      isAllPlaying: false,
      framesWithImagesLoaded: [],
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

    updateLocalFrames(nextFrames, { persist: true, syncUrl: false });
    updateLocalConfig({
      ...config,
      quantityFrames: targetFrameId,
      isAllPlaying: false,
      framesWithImagesLoaded: [],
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
    const anchorFrameId = comparison?.anchorFrameId ?? referenceFrame.id;
    const frameIds = [
      ...(comparison?.frameIds ?? [anchorFrameId]),
      entry.frame.id,
    ].filter((id, index, values) => values.indexOf(id) === index);

    updateLocalConfig({
      ...config,
      comparison: {
        active: true,
        validTime: comparison?.validTime ?? anchorValidTime,
        frameIds,
        addedFrameIds: comparison?.addedFrameIds ?? [],
        anchorFrameId,
        baseQuantityFrames:
          comparison?.baseQuantityFrames ?? config.quantityFrames,
        product: referenceFrame.product,
        region: referenceFrame.region,
        city: referenceFrame.city ?? null,
      },
    });
    toast.success(`${entry.model.label} incluído na comparação.`);
  };

  const handleRemoveComparison = (item) => {
    const result = removeComparisonFrame({
      frames,
      quantityFrames: config.quantityFrames,
      comparison,
      frameId: item.frame.id,
    });

    if (!result) {
      toast.warn("Não foi possível remover este item da comparação.");
      return;
    }

    updateLocalFrames(result.frames, { persist: true, syncUrl: false });
    updateLocalConfig({
      ...config,
      quantityFrames: result.quantityFrames,
      isAllPlaying: false,
      framesWithImagesLoaded: [],
      comparison: result.comparison,
    });
    toast.success(`${item.model.label} removido da comparação.`);
  };

  const handleExitComparison = () => {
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
    config.isAllPlaying &&
    config.framesWithImagesLoaded.length === config.quantityFrames &&
    canPlayAll &&
    visibleFrames.every((frame) => frame.isPlaying);

  return (
    <header className="flex justify-start md:justify-between items-center px-4 w-full h-16 bg-gray-100 border border-y-gray-300">
      <div className="relative flex items-center gap-1 lg:min-w-40">
        <button
          className={!config.showHeaderFooter ? classButtonActive : classButton}
          onClick={handleFullScreen}
          title="Exibir ou ocultar o cabeçalho e rodapé da página"
        >
          <BsArrowsFullscreen />
        </button>
        <button
          className={comparisonOpen || comparison ? classButtonActive : classButton}
          onClick={() =>
            setOpenPanel((currentPanel) =>
              togglePanel(currentPanel, COMPARISON_PANEL_ID)
            )
          }
          title="Comparar modelos pelo mesmo horário válido"
          aria-label="Comparar modelos"
          aria-haspopup="dialog"
          aria-expanded={comparisonOpen}
          aria-controls="model-comparison-menu"
        >
          <TbArrowsDiff />
        </button>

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
                Escolha um modelo para adicionar outro quadro com o mesmo horário válido.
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
                  Horário comum: {formatValidTime(comparison.validTime)}
                </p>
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
                      className="flex items-center justify-between rounded-md bg-gray-50 px-2 py-2"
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
                      {entry.status.kind === "compatible" && (
                        <button
                          type="button"
                          className="ml-2 shrink-0 rounded px-2 py-1 text-xs font-medium text-green-700 hover:bg-green-100"
                          onClick={() => handleIncludeVisibleFrame(entry)}
                          aria-label={`Incluir ${entry.model.label} na comparação`}
                        >
                          Incluir
                        </button>
                      )}
                      {entry.status.kind === "compared" &&
                        entry.frame.id !== referenceFrame.id && (
                          <button
                            type="button"
                            className="ml-2 shrink-0 rounded px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
                            onClick={() => handleRemoveComparison(entry)}
                            aria-label={`Remover ${entry.model.label} da comparação`}
                          >
                            Remover
                          </button>
                        )}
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
                    ? "Os quatro quadros já estão visíveis. Remova um item acima ou reduza a quantidade de quadros para adicionar outro."
                    : "Os quatro quadros já estão visíveis. Reduza a quantidade de quadros para adicionar outro."}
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
                  className="flex w-full items-center justify-between rounded-md p-3 text-left hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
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
                  <span className="ml-3 flex items-center gap-1 text-xs font-medium text-blue-700">
                    Adicionar
                    <FaChevronRight aria-hidden="true" />
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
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
                onClick={pauseAllTimer}
                title="Pausar a animação de todos os quadros"
              >
                <FaPause />
              </button>
            ) : (
              <button
                className={classButton}
                onClick={startAllTimer}
                title="Iniciar animação de todos os quadros, desde o início, de forma sincronizada"
              >
                <FaPlay />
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
          <TbColumns1 />
        </button>
        <button
          className={
            config.quantityFrames === 2 ? classButtonActive : classButton
          }
          onClick={() => handleQuantityFrames({ quantity: 2 })}
          title="Exibir 2 quadros na página"
        >
          <TbColumns2 />
        </button>
        <button
          className={`${
            config.quantityFrames === 3 ? classButtonActive : classButton
          } hidden 2xl:inline-flex`}
          onClick={() => handleQuantityFrames({ quantity: 3 })}
          title="Exibir 3 quadros na página"
        >
          <TbColumns3 />
        </button>
        <button
          className={`${
            config.quantityFrames === 4 ? classButtonActive : classButton
          } hidden lg:inline-flex`}
          onClick={() => handleQuantityFrames({ quantity: 4 })}
          title="Exibir 4 quadros na página"
        >
          <BsBorderAll />
        </button>
      </div>
    </header>
  );
}
