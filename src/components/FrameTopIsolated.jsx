import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ConfigContext } from "../contexts/config-context";
import {
  FaChevronLeft,
  FaChevronRight,
  FaClock,
  FaCog,
  FaPause,
  FaPlay,
} from "react-icons/fa";
import { IoClose } from "react-icons/io5";
import DropDownConfig from "./DropDownConfig";
import DropDownTime from "./DropDownTime";
import { formatDate } from "../lib/formatDate";
import { getForecastPeriod } from "../lib/frameSelection";
import {
  getFrameConfigPanelId,
  getFrameTimePanelId,
  togglePanel,
} from "../lib/panelState";
import { toast } from "react-toastify";
import { useDismissOnOutside } from "../hooks/useDismissOnOutside";
import {
  getComparisonFrameForecastTimeByReference,
  getNextComparisonForecastTime,
  isComparisonFrameSelected,
  synchronizeComparisonFrames,
} from "../lib/comparisonPlayback";
import {
  getFramePlayback,
  isPlaybackTokenCurrent,
  PLAYBACK_STATUS,
} from "../lib/playbackController";
import { updateComparisonReferenceTime } from "../lib/modelComparison";

function getNextFrameTime(hours, currentTime) {
  const currentIndex = hours.indexOf(currentTime);
  const nextIndex =
    currentIndex < 0 || currentIndex === hours.length - 1
      ? 0
      : currentIndex + 1;
  return hours[nextIndex];
}

export default function FrameTop({
  frame,
  model,
  dates,
  datesStatus = dates.length > 0 ? "ready" : "loading",
  loadingImages,
  setLoadingImages,
}) {
  const {
    config,
    setConfig,
    playbackState,
    frames,
    models,
    activeFrameId,
    requestIndividualPlayback,
    commitIndividualPlayback,
    pauseIndividualPlayback,
    startAllPlayback,
    pauseAllPlayback,
    markAllFrameLoaded,
    pauseComparisonPlayback,
    stopComparisonPlayback,
    markComparisonFrameLoaded,
    updateFrame,
    updateLocalFrames,
    openPanel,
    setOpenPanel,
  } = useContext(ConfigContext);

  const product =
    model.options.products.find((item) => item.value === frame.product) ||
    model.options.products[0];
  const init = frame.init ?? dates[0];
  const { periodHours, periodStart, periodEnd } = getForecastPeriod(
    model,
    product,
    init
  );
  const hours = useMemo(() => {
    const length =
      Math.floor((Number(periodEnd) - Number(periodStart)) / periodHours) + 1;

    return Array.from({ length }, (_, index) => {
      const value = Number(periodStart) + index * periodHours;
      return value === 0
        ? "000"
        : (value > 0 ? "" : "-") + String(Math.abs(value)).padStart(3, "0");
    });
  }, [periodEnd, periodHours, periodStart]);

  const classButton =
    "size-9 md:size-[38px] inline-flex justify-center items-center gap-2 rounded-full font-medium text-gray-700 hover:bg-blue-100 text-xs md:text-sm";
  const classButtonActive =
    "size-9 md:size-[38px] inline-flex justify-center items-center gap-2 rounded-full font-medium bg-blue-600 text-gray-50 hover:bg-blue-500 text-xs md:text-sm";

  const configPanelId = getFrameConfigPanelId(frame.id);
  const timePanelId = getFrameTimePanelId(frame.id);
  const openDropdownConfig = openPanel === configPanelId;
  const openDropdownTime = openPanel === timePanelId;
  const configDropdownRef = useRef(null);
  const timeDropdownRef = useRef(null);
  useDismissOnOutside(configDropdownRef, openDropdownConfig, setOpenPanel);
  useDismissOnOutside(timeDropdownRef, openDropdownTime, setOpenPanel);

  const [forecastTime, setForecastTime] = useState(
    frame.forecastTime ?? product.forecastTime ?? model.forecastTime ?? periodStart
  );
  const forecastTimeSourceRef = useRef({ type: "external" });
  const [isInputFocused, setIsInputFocused] = useState(false);
  const framePlayback = getFramePlayback(playbackState, frame.id);
  const framePlaybackToken = useMemo(
    () => ({
      mode: framePlayback.mode,
      status: framePlayback.status,
      sessionId: framePlayback.sessionId,
      requestId: framePlayback.requestId,
    }),
    [
      framePlayback.mode,
      framePlayback.requestId,
      framePlayback.sessionId,
      framePlayback.status,
    ]
  );
  const isPlaying = framePlayback.status === PLAYBACK_STATUS.PLAYING;
  const isPlaybackLoading = framePlayback.status === PLAYBACK_STATUS.LOADING;
  const isPlaybackActive = isPlaying || isPlaybackLoading;
  const comparisonSyncWithReference =
    config.comparisonSyncWithReference !== false;
  const comparisonFrameIds = config.comparison?.frameIds ?? [];
  const isComparisonPlaybackFrame =
    isComparisonFrameSelected(frame.id, config.comparison);
  const comparisonReferenceFrameId =
    config.comparison?.anchorFrameId ?? comparisonFrameIds[0] ?? null;
  const isComparisonReferenceFrame = frame.id === comparisonReferenceFrameId;
  const comparisonReferenceFrame = frames.find(
    (item) => item.id === comparisonReferenceFrameId
  );
  const comparisonReferenceForecastTime =
    comparisonReferenceFrame?.forecastTime;
  const ownsComparisonPlayback =
    framePlayback.mode === "comparison" && isPlaybackActive;
  const ownsAllPlayback = framePlayback.mode === "all" && isPlaybackActive;

  const playbackStateRef = useRef(playbackState);
  useEffect(() => {
    playbackStateRef.current = playbackState;
  }, [
    playbackState,
  ]);

  const updateFrameState = useCallback(
    (updates, options = {}) => {
      updateFrame(frame.id, updates, options);

      if (
        !updates ||
        typeof updates !== "object" ||
        !Object.prototype.hasOwnProperty.call(updates, "forecastTime")
      ) {
        return;
      }

      setConfig((currentConfig) => {
        const nextComparison = updateComparisonReferenceTime({
          comparison: currentConfig.comparison,
          frame,
          init,
          forecastTime: updates.forecastTime,
        });

        return nextComparison === currentConfig.comparison
          ? currentConfig
          : { ...currentConfig, comparison: nextComparison };
      });
    },
    [frame, init, setConfig, updateFrame]
  );

  useEffect(() => {
    forecastTimeSourceRef.current = { type: "external" };
    setForecastTime(
      frame.forecastTime ?? product.forecastTime ?? model.forecastTime ?? periodStart
    );
  }, [frame.forecastTime, model.forecastTime, periodStart, product.forecastTime]);

  useEffect(() => {
    if (forecastTime === frame.forecastTime) {
      return;
    }

    const source = forecastTimeSourceRef.current;
    if (source.type === "external") {
      forecastTimeSourceRef.current = { type: "none" };
      return;
    }

    if (source.type === "playback") {
      const currentPlayback = getFramePlayback(
        playbackStateRef.current,
        frame.id
      );
      const isPlaybackActive =
        currentPlayback.status === PLAYBACK_STATUS.LOADING ||
        currentPlayback.status === PLAYBACK_STATUS.PLAYING;
      if (
        !isPlaybackActive ||
        !isPlaybackTokenCurrent(source.playback, currentPlayback)
      ) {
        forecastTimeSourceRef.current = { type: "none" };
        return;
      }
    }

    updateFrameState(
      { forecastTime },
      { persist: false, syncUrl: false }
    );
    forecastTimeSourceRef.current = { type: "none" };
  }, [frame.id, forecastTime, frame.forecastTime, updateFrameState]);

  const animationIntervalRef = useRef(null);
  const animationSessionRef = useRef(0);
  const preloadRequestRef = useRef(0);
  const componentMountedRef = useRef(true);
  const previousContentKeyRef = useRef(null);

  const clearAnimationInterval = useCallback(() => {
    if (animationIntervalRef.current !== null) {
      clearInterval(animationIntervalRef.current);
      animationIntervalRef.current = null;
    }
  }, []);

  const invalidateLocalAnimation = useCallback(() => {
    animationSessionRef.current += 1;
    preloadRequestRef.current += 1;
    clearAnimationInterval();
  }, [clearAnimationInterval]);

  useEffect(() => {
    componentMountedRef.current = true;
    return () => {
      componentMountedRef.current = false;
      invalidateLocalAnimation();
      pauseIndividualPlayback(frame.id);
    };
  }, [frame.id, invalidateLocalAnimation, pauseIndividualPlayback]);

  const contentKey = [
    frame.model,
    frame.product,
    frame.group,
    frame.region,
    frame.city,
    frame.init,
  ].join("|");

  useEffect(() => {
    const previousContentKey = previousContentKeyRef.current;
    previousContentKeyRef.current = contentKey;
    if (previousContentKey === null || previousContentKey === contentKey) {
      return;
    }

    invalidateLocalAnimation();
    if (framePlayback.mode === "comparison" && isPlaybackActive) {
      stopComparisonPlayback();
      return;
    }

    if (framePlayback.mode === "all" && isPlaybackActive) {
      pauseAllPlayback();
      return;
    }

    pauseIndividualPlayback(frame.id);
  }, [
    contentKey,
    frame.id,
    framePlayback.mode,
    invalidateLocalAnimation,
    isPlaybackActive,
    pauseAllPlayback,
    pauseIndividualPlayback,
    stopComparisonPlayback,
  ]);

  useEffect(() => {
    return () => {
      invalidateLocalAnimation();
    };
  }, [framePlayback.mode, framePlayback.sessionId, invalidateLocalAnimation]);

  const urlImage = useCallback(
    (nextForecastTime) => {
      if (!init) {
        return null;
      }

      const year = init.slice(0, 4);
      const month = init.slice(5, 7);
      const day = init.slice(8, 10);
      const turn = init.slice(11, 13);
      return model.urlImage
        .replaceAll("{{model}}", model.value)
        .replaceAll("{{region}}", frame.region ?? frame.city)
        .replaceAll("{{product}}", frame.product)
        .replaceAll("{{forecastTime}}", nextForecastTime)
        .replaceAll("{{timeRun}}", model.timeRun)
        .replaceAll("{{turn}}", turn)
        .replaceAll("{{year}}", year)
        .replaceAll("{{month}}", month)
        .replaceAll("{{day}}", day);
    },
    [
      frame.city,
      frame.product,
      frame.region,
      init,
      model.timeRun,
      model.urlImage,
      model.value,
    ]
  );

  const saveImagesInCache = useCallback(
    (imageUrls) =>
      Promise.all(
        imageUrls.map(
          (imageUrl) =>
            new Promise((resolve, reject) => {
              const image = new Image();
              image.src = imageUrl;
              image.onload = () => resolve(imageUrl);
              image.onerror = () => reject(new Error(imageUrl));
            })
        )
      ),
    []
  );

  const preloadImages = useCallback(async () => {
    if (!componentMountedRef.current) {
      return false;
    }

    const requestId = preloadRequestRef.current + 1;
    preloadRequestRef.current = requestId;
    const isCurrentRequest = () =>
      componentMountedRef.current && preloadRequestRef.current === requestId;

    setLoadingImages(true);
    if (!frame.init && dates.length === 0) {
      setLoadingImages(false);
      return false;
    }

    try {
      await saveImagesInCache(hours.map((hour) => urlImage(hour)));
      return isCurrentRequest() ? true : null;
    } catch (error) {
      console.error(`Erro ao pré-carregar as imagens do quadro ${frame.id}:`, error);
      return isCurrentRequest() ? false : null;
    } finally {
      if (
        componentMountedRef.current &&
        preloadRequestRef.current === requestId
      ) {
        setLoadingImages(false);
      }
    }
  }, [
    dates.length,
    frame.id,
    frame.init,
    hours,
    saveImagesInCache,
    setLoadingImages,
    urlImage,
  ]);

  const pauseOwnedPlayback = useCallback(() => {
    invalidateLocalAnimation();

    if (ownsAllPlayback) {
      pauseAllPlayback();
      return;
    }

    if (ownsComparisonPlayback) {
      pauseComparisonPlayback();
      return;
    }

    pauseIndividualPlayback(frame.id);
  }, [
    frame.id,
    invalidateLocalAnimation,
    ownsAllPlayback,
    ownsComparisonPlayback,
    pauseAllPlayback,
    pauseComparisonPlayback,
    pauseIndividualPlayback,
  ]);

  const setManualForecastTime = useCallback((nextForecastTime) => {
    forecastTimeSourceRef.current = { type: "manual" };
    setForecastTime(nextForecastTime);
  }, []);

  const handleDecreaseTime = useCallback(() => {
    pauseOwnedPlayback();
    const currentIndex = hours.indexOf(forecastTime);
    if (currentIndex > 0) {
      setManualForecastTime(hours[currentIndex - 1]);
    }
  }, [forecastTime, hours, pauseOwnedPlayback, setManualForecastTime]);

  const handleIncreaseTime = useCallback(() => {
    pauseOwnedPlayback();
    const currentIndex = hours.indexOf(forecastTime);
    if (currentIndex >= 0 && currentIndex < hours.length - 1) {
      setManualForecastTime(hours[currentIndex + 1]);
    }
  }, [forecastTime, hours, pauseOwnedPlayback, setManualForecastTime]);

  const startTimer = useCallback(async () => {
    if (!componentMountedRef.current || hours.length === 0) {
      return;
    }

    invalidateLocalAnimation();
    const request = requestIndividualPlayback(frame.id);
    if (!request.accepted) {
      return;
    }

    toast.warn(
      `Aguarde o carregamento das imagens do quadro ${frame.id} para iniciar a animação!`
    );
    const imagesLoaded = await preloadImages();
    if (imagesLoaded === null) {
      return;
    }

    if (!imagesLoaded) {
      pauseIndividualPlayback(frame.id);
      toast.error(
        `Não foi possível carregar as imagens do quadro ${frame.id}. A animação não foi iniciada.`
      );
      return;
    }

    const currentPlayback = getFramePlayback(
      playbackStateRef.current,
      frame.id
    );
    if (
      currentPlayback.mode !== "individual" ||
      currentPlayback.status !== PLAYBACK_STATUS.LOADING
    ) {
      return;
    }

    commitIndividualPlayback({
      frameId: frame.id,
      requestId: request.requestId,
    });
    toast.success(
      `As imagens de animação do quadro ${frame.id} foram carregadas com sucesso!`
    );
  }, [
    commitIndividualPlayback,
    frame.id,
    hours.length,
    invalidateLocalAnimation,
    pauseIndividualPlayback,
    preloadImages,
    requestIndividualPlayback,
  ]);

  const resetTimer = useCallback(
    (time = null) => {
      pauseOwnedPlayback();
      if (time !== null && time !== undefined) {
        setManualForecastTime(time);
      }
    },
    [pauseOwnedPlayback, setManualForecastTime]
  );

  useEffect(() => {
    if (
      !isComparisonPlaybackFrame ||
      !isPlaybackActive ||
      framePlaybackToken.mode !== "comparison" ||
      !comparisonSyncWithReference ||
      isComparisonReferenceFrame ||
      comparisonReferenceForecastTime === null ||
      comparisonReferenceForecastTime === undefined
    ) {
      return;
    }

    const nextForecastTime = getComparisonFrameForecastTimeByReference({
      frame,
      model,
      referenceForecastTime: comparisonReferenceForecastTime,
    });

    if (nextForecastTime && nextForecastTime !== forecastTime) {
      forecastTimeSourceRef.current = {
        type: "playback",
        playback: framePlaybackToken,
      };
      setForecastTime(nextForecastTime);
    }
  }, [
    comparisonReferenceForecastTime,
    comparisonSyncWithReference,
    frame,
    framePlaybackToken,
    forecastTime,
    isComparisonPlaybackFrame,
    isComparisonReferenceFrame,
    isPlaybackActive,
    model,
  ]);

  useEffect(() => {
    if (
      framePlayback.mode !== "comparison" ||
      framePlayback.status !== PLAYBACK_STATUS.LOADING ||
      !comparisonSyncWithReference ||
      !config.comparison?.active ||
      !isComparisonReferenceFrame
    ) {
      return;
    }

    const synchronizedFrames = synchronizeComparisonFrames({
      frames,
      models,
      quantityFrames: config.quantityFrames,
      comparison: config.comparison,
      syncWithReference: true,
    });

    if (synchronizedFrames !== frames) {
      updateLocalFrames(synchronizedFrames, {
        persist: true,
        syncUrl: false,
      });
    }
  }, [
    comparisonSyncWithReference,
    config.comparison,
    config.quantityFrames,
    framePlayback.mode,
    framePlayback.status,
    frames,
    isComparisonReferenceFrame,
    models,
    updateLocalFrames,
  ]);

  const handleSharedPreloadFailure = useCallback(
    (scope, sessionId) => {
      const current = getFramePlayback(playbackStateRef.current, frame.id);
      if (
        current.status !== PLAYBACK_STATUS.LOADING ||
        current.sessionId !== sessionId ||
        current.mode !== scope
      ) {
        return;
      }

      if (scope === "comparison") {
        pauseComparisonPlayback();
        toast.error(
          `Não foi possível carregar as imagens do quadro ${frame.id}. A animação da comparação foi pausada.`,
          { toastId: "comparison-preload-error" }
        );
      } else {
        pauseAllPlayback();
        toast.error(
          `Não foi possível carregar as imagens do quadro ${frame.id}. A animação geral foi pausada.`,
          { toastId: "all-preload-error" }
        );
      }
    }, [frame.id, pauseAllPlayback, pauseComparisonPlayback]
  );

  useEffect(() => {
    const sharedMode =
      framePlayback.mode === "comparison" || framePlayback.mode === "all"
        ? framePlayback.mode
        : null;
    if (
      !sharedMode ||
      framePlayback.status !== PLAYBACK_STATUS.LOADING ||
      !framePlayback.sessionId
    ) {
      return undefined;
    }

    const sessionId = framePlayback.sessionId;
    let current = true;
    preloadImages().then((imagesLoaded) => {
      if (!current || imagesLoaded === null) {
        return;
      }

      const currentPlayback = getFramePlayback(
        playbackStateRef.current,
        frame.id
      );
      if (
        currentPlayback.mode !== sharedMode ||
        currentPlayback.sessionId !== sessionId ||
        currentPlayback.status !== PLAYBACK_STATUS.LOADING
      ) {
        return;
      }

      if (!imagesLoaded) {
        handleSharedPreloadFailure(sharedMode, sessionId);
        return;
      }

      if (sharedMode === "comparison") {
        markComparisonFrameLoaded({ frameId: frame.id, sessionId });
      } else {
        markAllFrameLoaded({ frameId: frame.id, sessionId });
      }
    });

    return () => {
      current = false;
    };
  }, [
    frame.id,
    framePlayback.mode,
    framePlayback.sessionId,
    framePlayback.status,
    handleSharedPreloadFailure,
    markAllFrameLoaded,
    markComparisonFrameLoaded,
    preloadImages,
  ]);

  const animationContextRef = useRef(null);
  animationContextRef.current = {
    comparison: config.comparison,
    comparisonSyncWithReference,
    frames,
    models,
    quantityFrames: config.quantityFrames,
  };

  useEffect(() => {
    clearAnimationInterval();
    animationSessionRef.current += 1;

    if (
      framePlaybackToken.status !== PLAYBACK_STATUS.PLAYING ||
      hours.length === 0 ||
      (framePlaybackToken.mode === "comparison" &&
        comparisonSyncWithReference &&
        !isComparisonReferenceFrame)
    ) {
      return undefined;
    }

    const sessionId = animationSessionRef.current;
    const playbackToken = framePlaybackToken;
    animationIntervalRef.current = setInterval(() => {
      if (
        !componentMountedRef.current ||
        sessionId !== animationSessionRef.current
      ) {
        return;
      }

      setForecastTime((currentTime) => {
        const playback = getFramePlayback(
          playbackStateRef.current,
          frame.id
        );
        if (
          playback.status !== PLAYBACK_STATUS.PLAYING ||
          !isPlaybackTokenCurrent(playbackToken, playback)
        ) {
          return currentTime;
        }

        const context = animationContextRef.current;
        if (
          playback.mode === "comparison" &&
          context.comparisonSyncWithReference
        ) {
          const nextForecastTime =
            getNextComparisonForecastTime({
              frames: context.frames,
              models: context.models,
              quantityFrames: context.quantityFrames,
              comparison: context.comparison,
              currentForecastTime: currentTime,
            }) ?? currentTime;
          if (nextForecastTime !== currentTime) {
            forecastTimeSourceRef.current = {
              type: "playback",
              playback: playbackToken,
            };
          }
          return nextForecastTime;
        }

        const nextForecastTime = getNextFrameTime(hours, currentTime);
        if (nextForecastTime !== currentTime) {
          forecastTimeSourceRef.current = {
            type: "playback",
            playback: playbackToken,
          };
        }
        return nextForecastTime;
      });
    }, 500);

    return () => {
      animationSessionRef.current += 1;
      clearAnimationInterval();
    };
  }, [
    clearAnimationInterval,
    comparisonSyncWithReference,
    frame.id,
    framePlaybackToken,
    hours,
    isComparisonReferenceFrame,
  ]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      const activeElement = document.activeElement;
      const isFormControlFocused =
        activeElement &&
        (activeElement.tagName === "INPUT" ||
          activeElement.tagName === "TEXTAREA" ||
          activeElement.tagName === "SELECT" ||
          activeElement.tagName === "BUTTON" ||
          activeElement.isContentEditable);

      if (activeFrameId !== frame.id || isFormControlFocused) {
        return;
      }

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        handleDecreaseTime();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        handleIncreaseTime();
      } else if (
        event.key === " " ||
        event.key === "Spacebar" ||
        event.key === "p" ||
        event.key === "P"
      ) {
        event.preventDefault();
        if (isPlaybackActive) {
          pauseOwnedPlayback();
        } else {
          startAllPlayback(
            frames.slice(0, config.quantityFrames).map((item) => item.id)
          );
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    activeFrameId,
    config.quantityFrames,
    frame.id,
    frames,
    handleDecreaseTime,
    handleIncreaseTime,
    isPlaybackActive,
    pauseOwnedPlayback,
    startAllPlayback,
  ]);

  const handleDropdownConfig = useCallback(() => {
    setOpenPanel((currentPanel) => togglePanel(currentPanel, configPanelId));
  }, [configPanelId, setOpenPanel]);

  const handleDropdownTime = useCallback(() => {
    setOpenPanel((currentPanel) => togglePanel(currentPanel, timePanelId));
  }, [setOpenPanel, timePanelId]);

  return (
    <div className="flex justify-between">
      <div className="flex">
        <div ref={configDropdownRef} className="relative flex">
          <button
            className={openDropdownConfig ? classButtonActive : classButton}
            title={
              openDropdownConfig
                ? "Clique aqui para fechar"
                : "Clique aqui para alterar as configurações"
            }
            onClick={handleDropdownConfig}
          >
            {openDropdownConfig ? <IoClose size={24} /> : <FaCog size={20} />}
          </button>
          {openDropdownConfig && (
            <DropDownConfig
              frame={frame}
              model={model}
              dates={dates}
              datesStatus={datesStatus}
              resetTimer={resetTimer}
              isInputFocused={isInputFocused}
              setIsInputFocused={setIsInputFocused}
            />
          )}
        </div>
        <div className="mx-2 hidden sm:block">
          <div className="font-bold text-sm">{model.label}</div>
          <div className="text-xs">
            {frame.init
              ? formatDate(frame.init)
              : datesStatus === "loading"
              ? "Carregando..."
              : datesStatus === "error"
              ? "Datas indisponíveis"
              : datesStatus === "empty"
              ? "Data não disponível"
              : dates.length > 0
              ? formatDate(dates[0])
              : "Data não definida"}
          </div>
        </div>
      </div>
      <div className="flex">
        <div className="flex gap-1">
          {frame.forecastTime !== null && (
            <>
              <button
                className={classButton}
                onClick={handleDecreaseTime}
                title="Voltar o tempo de previsão atual (Tecla de seta esquerda)"
              >
                <FaChevronLeft />
              </button>
              {isPlaying ? (
                <button
                  className={classButtonActive}
                  onClick={pauseOwnedPlayback}
                  title="Pausar"
                >
                  <FaPause />
                </button>
              ) : isPlaybackLoading || loadingImages ? (
                <button className={classButton} title="Carregando imagens..." disabled>
                  <svg
                    className="animate-spin h-5 w-5 text-red-600"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    />
                  </svg>
                </button>
              ) : (
                <button
                  className={classButton}
                  onClick={startTimer}
                  title="Iniciar animação do tempo de previsão"
                >
                  <FaPlay />
                </button>
              )}
              <button
                className={classButton}
                onClick={handleIncreaseTime}
                title="Avançar o tempo de previsão atual (Tecla de seta direita)"
              >
                <FaChevronRight />
              </button>
            </>
          )}
        </div>
        {frame.forecastTime !== null && (
          <div ref={timeDropdownRef} className="relative flex items-center">
            <div
              key={forecastTime}
              className="font-bold text-sm text-ellipsis overflow-hidden min-w-16 text-center animate-bounce-in"
              title="Tempo de previsão atual"
            >
              <span>
                {Number(forecastTime)}
                <small>h</small>
              </span>
            </div>
            <button
              className={openDropdownTime ? classButtonActive : classButton}
              title={
                openDropdownTime
                  ? "Clique aqui para fechar"
                  : "Clique aqui para selecionar o tempo (forecast) de previsão"
              }
              onClick={handleDropdownTime}
            >
              {openDropdownTime ? <IoClose size={24} /> : <FaClock size={20} />}
            </button>
            {openDropdownTime && (
              <DropDownTime
                forecastTime={forecastTime}
                hours={hours}
                onChangeTime={(time) => {
                  pauseOwnedPlayback();
                  setManualForecastTime(time);
                }}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
