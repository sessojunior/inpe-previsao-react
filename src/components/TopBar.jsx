import { useContext, useEffect, useMemo, useState } from "react";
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
  getForecastValidTime,
  isComparisonAligned,
} from "../lib/modelComparison";
import { findProduct } from "../lib/frameSelection";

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
  } = useContext(ConfigContext);
  const [comparisonOpen, setComparisonOpen] = useState(false);

  const classButton =
    "size-9 md:size-[38px] inline-flex justify-center items-center gap-2 rounded-full font-medium text-gray-700 hover:bg-blue-200 text-xs md:text-sm";
  const classButtonActive =
    "size-9 md:size-[38px] inline-flex justify-center items-center gap-2 rounded-full font-medium bg-blue-600 text-gray-50 hover:bg-blue-500 text-xs md:text-sm";
  const visibleFrames = frames.slice(0, config.quantityFrames);
  const activeFrame =
    visibleFrames.find((frame) => frame.id === activeFrameId) ?? visibleFrames[0];
  const anchorModel = models.find(
    (model) => model.value === activeFrame?.model
  );
  const anchorProduct = findProduct(anchorModel, activeFrame?.product);
  const anchorValidTime = getForecastValidTime(
    activeFrame?.init,
    activeFrame?.forecastTime
  );
  const canCompare = Boolean(
    activeFrame?.region &&
      activeFrame?.init &&
      activeFrame?.forecastTime !== null &&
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
          enabled: comparisonOpen && query.enabled,
        };
      }),
    [comparisonOpen, models]
  );
  const dateQueries = useQueries({ queries: comparisonQueries });

  const candidates = useMemo(() => {
    if (!canCompare) {
      return [];
    }

    return models
      .map((candidateModel, index) =>
        findComparisonCandidate({
          anchorFrame: activeFrame,
          anchorModel,
          candidateModel,
          candidateDates: dateQueries[index]?.data ?? [],
        })
      )
      .filter(Boolean);
  }, [activeFrame, anchorModel, canCompare, dateQueries, models]);

  const datesLoading =
    comparisonOpen && dateQueries.some((query) => query.isPending);
  const comparisonConfig = config.comparison?.active
    ? config.comparison
    : null;
  const comparisonAligned = isComparisonAligned({
    frames,
    quantityFrames: config.quantityFrames,
    comparison: comparisonConfig,
  });
  const comparison = comparisonAligned ? comparisonConfig : null;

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
    setComparisonOpen(false);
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
    const frameIds = [
      ...(comparison?.frameIds ?? []),
      activeFrame?.id,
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
        product: activeFrame.product,
        region: activeFrame.region,
        city: activeFrame.city ?? null,
      },
    });
    setComparisonOpen(false);
    toast.success(
      `${candidate.model.label} adicionado para ${formatValidTime(
        candidate.validTime
      )}.`
    );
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
    setComparisonOpen(false);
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
          onClick={() => setComparisonOpen((open) => !open)}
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
                    Região: {activeFrame.region}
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

            <div className="max-h-72 overflow-y-auto p-2">
              {datesLoading && (
                <p className="p-3 text-xs text-gray-600" role="status">
                  Procurando modelos com o mesmo horário válido...
                </p>
              )}
              {!datesLoading && canCompare && candidates.length === 0 && (
                <p className="p-3 text-xs text-gray-600">
                  Nenhum modelo compatível foi encontrado para este horário.
                </p>
              )}
              {!targetFrameId && candidates.length > 0 && (
                <p className="p-3 text-xs text-gray-600">
                  Todos os quatro quadros já estão visíveis.
                </p>
              )}
              {candidates.map((candidate) => (
                <button
                  key={candidate.model.value}
                  type="button"
                  className="flex w-full items-center justify-between rounded-md p-3 text-left hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
                  onClick={() => handleAddComparison(candidate)}
                  disabled={!targetFrameId}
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
