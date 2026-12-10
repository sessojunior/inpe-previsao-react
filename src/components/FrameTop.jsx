import {
  useState,
  useEffect,
  useContext,
  useCallback,
  useMemo,
  useRef,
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
  isAnimationSessionCurrent,
  getComparisonFrameForecastTime,
  getNextComparisonForecastTime,
  getAnimationFrameState,
  isComparisonFrameSelected,
  shouldStartComparisonAnimation,
  shouldStopComparisonAnimation,
} from "../lib/comparisonPlayback";
import { getForecastValidTime } from "../lib/forecastValidTime";
import { updateComparisonReferenceTime } from "../lib/modelComparison";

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
    frames,
    models,
    activeFrameId,
    startAllTimer,
    pauseAllTimer,
    updateFrame,
    updateLocalConfig,
    openPanel,
    setOpenPanel,
  } = useContext(ConfigContext);

  const product =
    model.options.products.find((product) => product.value === frame.product) ||
    model.options.products[0];

  const init = frame.init ?? dates[0];
  const { periodHours, periodStart, periodEnd } = getForecastPeriod(
    model,
    product,
    init
  );

  // O período considera as configurações específicas do produto e, quando
  // configurado, o limite correspondente ao turno da inicialização.
  // Cria um array com os tempos disponíveis para a rodada selecionada.
  // Precisa ter 3 caracteres, e ficaria assim: ["000", "003", "006", ..., "240"]
  // O intervalo de horas é baseado em periodHours (geralmente 3 ou 6 quando baseado em model ou 24 quando baseado em product)

  // Cálculo da quantidade de intervalos
  const hours = useMemo(() => {
    const length =
      Math.floor((Number(periodEnd) - Number(periodStart)) / periodHours) + 1;

    return Array.from({ length }, (_, i) => {
      const value = Number(periodStart) + i * periodHours;

      return value === 0
        ? "000"
        : (value > 0 ? "" : "-") + String(Math.abs(value)).padStart(3, "0");
    });
  }, [periodEnd, periodHours, periodStart]);

  //console.log(hours);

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
  const comparisonSyncWithReference =
    config.comparisonSyncWithReference !== false;
  const comparisonReferenceFrameId =
    config.comparison?.anchorFrameId ?? config.comparison?.frameIds?.[0] ?? null;
  const isComparisonReferenceFrame =
    frame.id === comparisonReferenceFrameId;
  const comparisonReferenceFrame = frames.find(
    (item) => item.id === comparisonReferenceFrameId
  );
  const comparisonReferenceValidTime = getForecastValidTime(
    comparisonReferenceFrame?.init,
    comparisonReferenceFrame?.forecastTime
  );
  const isComparisonPlaybackFrame = isComparisonFrameSelected(
    frame.id,
    config.comparison
  );
  const animationModeRef = useRef(null);
  const comparisonPlaybackPaused =
    isComparisonPlaybackFrame &&
    config.comparisonPlaybackSession &&
    !config.isComparisonPlaying &&
    animationModeRef.current === "comparison";
  const [isPlaying, setIsPlaying] = useState(
    Boolean(frame.isPlaying) && !comparisonPlaybackPaused
  );

  const [isInputFocused, setIsInputFocused] = useState(false);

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

        if (nextComparison === currentConfig.comparison) {
          return currentConfig;
        }

        return {
          ...currentConfig,
          comparison: nextComparison,
        };
      });
    },
    [frame, init, setConfig, updateFrame]
  );

  const endComparisonPlaybackSession = useCallback(() => {
    if (!config.comparisonPlaybackSession && !config.isComparisonPlaying) {
      return;
    }

    updateLocalConfig({
      ...config,
      isComparisonPlaying: false,
      comparisonFramesWithImagesLoaded: [],
      comparisonPlaybackSession: false,
    });
  }, [config, updateLocalConfig]);

  useEffect(() => {
    setForecastTime(
      frame.forecastTime ?? product.forecastTime ?? model.forecastTime ?? periodStart
    );
  }, [frame.forecastTime, model.forecastTime, periodStart, product.forecastTime]);

  useEffect(() => {
    setIsPlaying(
      Boolean(frame.isPlaying) && !comparisonPlaybackPaused
    );
  }, [comparisonPlaybackPaused, frame.isPlaying]);

  const handleDropdownConfig = useCallback(() => {
    setOpenPanel((currentPanel) => togglePanel(currentPanel, configPanelId));
  }, [configPanelId, setOpenPanel]);

  const handleDropdownTime = useCallback(() => {
    setOpenPanel((currentPanel) => togglePanel(currentPanel, timePanelId));
  }, [setOpenPanel, timePanelId]);

  const handleDecreaseTime = useCallback(() => {
    if (hours.indexOf(forecastTime) > 0) {
      const previousTime = hours[hours.indexOf(forecastTime) - 1];
      endComparisonPlaybackSession();
      setForecastTime(previousTime);
      updateFrameState({ forecastTime: previousTime });
    }
  }, [endComparisonPlaybackSession, forecastTime, hours, updateFrameState]);

  const handleIncreaseTime = useCallback(() => {
    if (hours.indexOf(forecastTime) < hours.length - 1) {
      const nextTime = hours[hours.indexOf(forecastTime) + 1];
      endComparisonPlaybackSession();
      setForecastTime(nextTime);
      updateFrameState({ forecastTime: nextTime });
    }
  }, [endComparisonPlaybackSession, forecastTime, hours, updateFrameState]);

  const urlImage = useCallback(
    (forecastTime) => {
      if (!init) return null;
      const year = init?.slice(0, 4);
      const month = init?.slice(5, 7);
      const day = init?.slice(8, 10);
      const turn = init?.slice(11, 13);
      const url = model.urlImage
        .replaceAll("{{model}}", model.value)
        .replaceAll("{{region}}", frame.region ?? frame.city)
        .replaceAll("{{product}}", frame.product)
        .replaceAll("{{forecastTime}}", forecastTime)
        .replaceAll("{{timeRun}}", model.timeRun)
        .replaceAll("{{turn}}", turn)
        .replaceAll("{{year}}", year)
        .replaceAll("{{month}}", month)
        .replaceAll("{{day}}", day);
      return url;
    },
    [
      frame.city,
      frame.product,
      frame.region,
      model.timeRun,
      model.urlImage,
      model.value,
      init,
    ]
  );

  const animationIntervalRef = useRef(null);
  const animationSessionRef = useRef(0);
  const preloadRequestRef = useRef(0);
  const componentMountedRef = useRef(true);
  const allAnimationStartedRef = useRef(false);
  const comparisonAnimationStartedRef = useRef(false);

  const clearAnimationInterval = useCallback(() => {
    if (animationIntervalRef.current !== null) {
      clearInterval(animationIntervalRef.current);
      animationIntervalRef.current = null;
    }
  }, []);

  const getNextAnimationSession = useCallback(() => {
    animationSessionRef.current += 1;
    return animationSessionRef.current;
  }, []);

  useEffect(() => {
    componentMountedRef.current = true;

    return () => {
      componentMountedRef.current = false;
      preloadRequestRef.current += 1;
      clearAnimationInterval();
    };
  }, [clearAnimationInterval]);

  useEffect(() => {
    return () => {
      preloadRequestRef.current += 1;
    };
  }, [hours, urlImage]);

  useEffect(() => {
    const nextFrameState = getAnimationFrameState({
      animationMode: animationModeRef.current,
      isAllPlaying: config.isAllPlaying,
      isComparisonPlaying: config.isComparisonPlaying,
      isPlaying,
      forecastTime,
      frameForecastTime: frame.forecastTime,
      frameIsPlaying: frame.isPlaying,
    });

    if (!nextFrameState.shouldSync) {
      return;
    }

    updateFrameState(
      { forecastTime, isPlaying: nextFrameState.isPlaying },
      { persist: false, syncUrl: false }
    );
  }, [
    config.isAllPlaying,
    config.isComparisonPlaying,
    forecastTime,
    frame.forecastTime,
    frame.isPlaying,
    isPlaying,
    updateFrameState,
  ]);

  const saveImagesInCache = useCallback(
    (imageUrls) =>
      Promise.all(
        imageUrls.map(
          (url) =>
            new Promise((resolve, reject) => {
              const img = new Image();
              img.src = url;
              img.onload = () => resolve(url);
              img.onerror = () =>
                reject(
                  new Error(
                    `Erro ao carregar a imagem do frame ${frame.id}: ${url}`
                  )
                );
            })
        )
      ),
    [frame.id]
  );

  const preloadImages = useCallback(async (playbackScope = null) => {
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
      await saveImagesInCache(hours.map((time) => urlImage(time)));
      if (!isCurrentRequest()) {
        return null;
      }

      setConfig((prev) => {
        if (playbackScope === "all") {
          if (
            !prev.isAllPlaying ||
            prev.framesWithImagesLoaded.includes(frame.id)
          ) {
            return prev;
          }

          return {
            ...prev,
            framesWithImagesLoaded: [...prev.framesWithImagesLoaded, frame.id],
          };
        }

        if (playbackScope === "comparison") {
          if (
            !prev.isComparisonPlaying ||
            !prev.comparison?.frameIds?.includes(frame.id) ||
            prev.comparisonFramesWithImagesLoaded.includes(frame.id)
          ) {
            return prev;
          }

          return {
            ...prev,
            comparisonFramesWithImagesLoaded: [
              ...prev.comparisonFramesWithImagesLoaded,
              frame.id,
            ],
          };
        }

        return prev;
      });
      return true;
    } catch (error) {
      console.error(`Erro ao pré-carregar as imagens do frame ${frame.id}:`, error);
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
    setConfig,
    setLoadingImages,
    urlImage,
  ]);

  const startAnimation = useCallback(
    (animationMode = "individual", resetToStart = false) => {
      if (!componentMountedRef.current || hours.length === 0) {
        return;
      }

      clearAnimationInterval();
      const sessionId = getNextAnimationSession();
      animationModeRef.current = animationMode;
      if (resetToStart) {
        setForecastTime(periodStart);
      }
      setIsPlaying(true);
      animationIntervalRef.current = setInterval(() => {
        if (
          !componentMountedRef.current ||
          !isAnimationSessionCurrent({
            sessionId,
            currentSessionId: animationSessionRef.current,
          })
        ) {
          return;
        }

        setForecastTime((prev) => {
          if (
            animationMode === "comparison" &&
            comparisonSyncWithReference &&
            isComparisonPlaybackFrame &&
            isComparisonReferenceFrame
          ) {
            return (
              getNextComparisonForecastTime({
                frames,
                models,
                quantityFrames: config.quantityFrames,
                comparison: config.comparison,
                currentForecastTime: prev,
              }) ?? prev
            );
          }

          const currentIndex = hours.indexOf(prev);
          const nextIndex =
            currentIndex < 0 || currentIndex === hours.length - 1
              ? 0
              : currentIndex + 1;
          return hours[nextIndex];
        });
        setIsPlaying(true);
      }, 500);
    }, [
      clearAnimationInterval,
      comparisonSyncWithReference,
      config.comparison,
      config.quantityFrames,
      frames,
      getNextAnimationSession,
      hours,
      isComparisonPlaybackFrame,
      isComparisonReferenceFrame,
      models,
      periodStart,
    ]
  );

  const stopAnimation = useCallback(() => {
    getNextAnimationSession();
    clearAnimationInterval();
    animationModeRef.current = null;
    setIsPlaying(false);
  }, [clearAnimationInterval, getNextAnimationSession]);

  const pauseTimer = useCallback(() => {
    stopAnimation();
    updateFrameState({ isPlaying: false }, { persist: false, syncUrl: false });
    updateLocalConfig({
      ...config,
      isAllPlaying: false,
      framesWithImagesLoaded: [],
      isComparisonPlaying: false,
      comparisonFramesWithImagesLoaded: [],
      comparisonPlaybackSession: false,
    });
  }, [config, stopAnimation, updateFrameState, updateLocalConfig]);

  const resetTimer = useCallback(
    (time = null) => {
      pauseTimer();
      setForecastTime(time ?? forecastTime);
      setIsPlaying(false);
    },
    [forecastTime, pauseTimer]
  );

  const leaveComparisonPlayback = useCallback(() => {
    if (!config.isComparisonPlaying && !config.comparisonPlaybackSession) {
      return;
    }

    updateLocalConfig({
      ...config,
      isComparisonPlaying: false,
      comparisonFramesWithImagesLoaded: [],
      comparisonPlaybackSession: false,
    });
  }, [config, updateLocalConfig]);

  const startTimer = useCallback(async () => {
    stopAnimation();
    leaveComparisonPlayback();
    toast.warn(
      `Aguarde o carregamento das imagens do quadro ${frame.id} para iniciar a animação!`
    );
    const imagesLoaded = await preloadImages();
    if (imagesLoaded === null) {
      return;
    }

    if (!imagesLoaded) {
      toast.error(
        `Não foi possível carregar as imagens do quadro ${frame.id}. A animação não foi iniciada.`
      );
      return;
    }

    toast.success(
      `As imagens de animação do quadro ${frame.id} foram carregadas com sucesso!`
    );
    startAnimation("individual");
  }, [
    frame.id,
    leaveComparisonPlayback,
    preloadImages,
    startAnimation,
    stopAnimation,
  ]);

  useEffect(() => {
    if (!config.isAllPlaying) {
      if (animationModeRef.current === "all") {
        stopAnimation();
      }
      return undefined;
    }

    let isCurrent = true;
    preloadImages("all").then((imagesLoaded) => {
      if (!isCurrent || imagesLoaded === null || imagesLoaded) {
        return;
      }

      setConfig((prev) =>
        prev.isAllPlaying
          ? { ...prev, isAllPlaying: false, framesWithImagesLoaded: [] }
          : prev
      );
      toast.error(
        `Não foi possível carregar as imagens do quadro ${frame.id}. A animação geral foi pausada.`
      );
    });

    return () => {
      isCurrent = false;
    };
  }, [config.isAllPlaying, frame.id, preloadImages, setConfig, stopAnimation]);

  useEffect(() => {
    const isComparisonFrame = isComparisonFrameSelected(
      frame.id,
      config.comparison
    );

    if (
      shouldStopComparisonAnimation({
        isComparisonPlaying: config.isComparisonPlaying,
        isComparisonFrame,
        animationMode: animationModeRef.current,
      })
    ) {
      if (animationModeRef.current === "comparison") {
        stopAnimation();
      }
      return undefined;
    }

    if (
      !config.isComparisonPlaying &&
      animationModeRef.current !== "comparison"
    ) {
      return undefined;
    }

    let isCurrent = true;
    preloadImages("comparison").then((imagesLoaded) => {
      if (!isCurrent || imagesLoaded === null || imagesLoaded) {
        return;
      }

      setConfig((prev) =>
        prev.isComparisonPlaying
          ? {
              ...prev,
              isComparisonPlaying: false,
              comparisonFramesWithImagesLoaded: [],
            }
          : prev
      );
      toast.error(
        `Não foi possível carregar as imagens do quadro ${frame.id}. A animação da comparação foi pausada.`
      );
    });

    return () => {
      isCurrent = false;
    };
  }, [
    config.comparison,
    config.isComparisonPlaying,
    frame.id,
    preloadImages,
    setConfig,
    stopAnimation,
  ]);

  useEffect(() => {
    const allFramesLoaded =
      config.framesWithImagesLoaded.length === config.quantityFrames &&
      config.framesWithImagesLoaded.includes(frame.id);

    if (!config.isAllPlaying || !allFramesLoaded) {
      allAnimationStartedRef.current = false;
      return;
    }

    if (allAnimationStartedRef.current) {
      return;
    }

    allAnimationStartedRef.current = true;

    startAnimation("all", true);
    toast.success(
      "Todas as imagens de animação dos quadros foram carregadas com sucesso!",
      { toastId: "allFramesLoaded" }
    );
  }, [
    config.framesWithImagesLoaded,
    config.isAllPlaying,
    config.quantityFrames,
    frame.id,
    startAnimation,
  ]);

  useEffect(() => {
    const comparisonFrameIds = config.comparison?.frameIds ?? [];
    const isComparisonFrame = isComparisonFrameSelected(
      frame.id,
      config.comparison
    );
    const allComparisonFramesLoaded =
      comparisonFrameIds.length >= 2 &&
      config.comparisonFramesWithImagesLoaded.length ===
        comparisonFrameIds.length &&
      comparisonFrameIds.every((frameId) =>
        config.comparisonFramesWithImagesLoaded.includes(frameId)
      );

    const shouldStart = shouldStartComparisonAnimation({
      isComparisonPlaying: config.isComparisonPlaying,
      isComparisonFrame,
      allFramesLoaded: allComparisonFramesLoaded,
      isReference: isComparisonReferenceFrame,
      syncWithReference: config.comparisonSyncWithReference !== false,
      alreadyStarted: comparisonAnimationStartedRef.current,
    });

    if (!shouldStart) {
      if (
        config.isComparisonPlaying &&
        isComparisonFrame &&
        allComparisonFramesLoaded &&
        config.comparisonSyncWithReference !== false &&
        !isComparisonReferenceFrame
      ) {
        setIsPlaying(true);
        return;
      }

      if (
        !config.isComparisonPlaying ||
        !isComparisonFrame ||
        !allComparisonFramesLoaded
      ) {
        comparisonAnimationStartedRef.current = false;
      }
      return;
    }

    comparisonAnimationStartedRef.current = true;

    startAnimation("comparison");
    toast.success(
      "Todas as imagens da comparação foram carregadas com sucesso!",
      { toastId: "comparisonFramesLoaded" }
    );
  }, [
    config.comparison,
    config.comparisonFramesWithImagesLoaded,
    config.isComparisonPlaying,
    config.comparisonSyncWithReference,
    frame.id,
    isComparisonReferenceFrame,
    startAnimation,
  ]);

  useEffect(() => {
    if (
      !config.isComparisonPlaying ||
      config.comparisonSyncWithReference === false ||
      !isComparisonPlaybackFrame ||
      isComparisonReferenceFrame ||
      !comparisonReferenceValidTime
    ) {
      return;
    }

    const nextForecastTime = getComparisonFrameForecastTime({
      frame,
      model,
      validTime: comparisonReferenceValidTime,
    });

    if (nextForecastTime && nextForecastTime !== forecastTime) {
      setForecastTime(nextForecastTime);
      updateFrameState(
        { forecastTime: nextForecastTime },
        { persist: false, syncUrl: false }
      );
    }
  }, [
    comparisonReferenceValidTime,
    config.comparisonSyncWithReference,
    config.isComparisonPlaying,
    forecastTime,
    frame,
    isComparisonPlaybackFrame,
    isComparisonReferenceFrame,
    model,
    updateFrameState,
  ]);

  // Capturar eventos de teclado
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
        return; // Não processa as teclas se um input estiver focado
      }

      switch (event.key) {
        case "ArrowLeft":
          event.preventDefault();
          handleDecreaseTime();
          break;
        case "ArrowRight":
          event.preventDefault();
          handleIncreaseTime();
          break;
        case " ":
        case "Spacebar": // Para compatibilidade com navegadores antigos
          event.preventDefault();
          if (isPlaying) {
            pauseAllTimer();
          } else {
            startAllTimer();
          }
          break;
        case "p":
        case "P":
          event.preventDefault();
          if (isPlaying) {
            pauseAllTimer();
          } else {
            startAllTimer();
          }
          break;
        default:
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    // Cleanup: remove o event listener ao desmontar o componente
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [
    handleDecreaseTime,
    handleIncreaseTime,
    activeFrameId,
    frame.id,
    isPlaying,
    pauseAllTimer,
    startAllTimer,
  ]);

  return (
    <div className="flex justify-between">
      <div className="flex">
        <div ref={configDropdownRef} className="relative flex">
        {openDropdownConfig ? (
          <button
            className={classButtonActive}
            title="Clique aqui para fechar"
            onClick={handleDropdownConfig}
          >
            <IoClose size={24} />
          </button>
        ) : (
          <button
            className={classButton}
            title="Clique aqui para alterar as configurações"
            onClick={handleDropdownConfig}
          >
            <FaCog size={20} />
          </button>
        )}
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
          <div className="font-bold text-sm">
            {model.label}{" "}
            {/* <span className="hidden 2xl:inline-block"> · {region?.label}</span> */}
          </div>
          <div className="text-xs">
            {/* <span className={group.value !== model.value || group.value !== product.value ? "hidden" : ""}>{frame.init ? formatDate(frame.init) : dates.length > 0 ? formatDate(dates[0]) : "Data não definida"}</span> */}
            <span>
              {/* {group.value !== product.value ? (<>{product.label}</>) : (<>{group.label}</>)} */}
            </span>
            <span>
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
            </span>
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
                  onClick={pauseTimer}
                  title="Pausar"
                >
                  <FaPause />
                </button>
              ) : (
                <>
                  {loadingImages ? (
                    <button
                      className={classButton}
                      title="Carregando imagens..."
                    >
                      <span className="flex justify-center items-center">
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
                          ></circle>
                          <path
                            className="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                          ></path>
                        </svg>
                      </span>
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
                </>
              )}
              <button
                className={classButton}
                onClick={handleIncreaseTime}
                title="Avançar o tempo de previsão atual (Tecla de seta direito)"
              >
                <FaChevronRight />
              </button>
            </>
          )}
        </div>
        {frame.forecastTime !== null && (
          <>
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
              {openDropdownTime ? (
                <button
                  className={classButtonActive}
                  title="Clique aqui para fechar"
                  onClick={handleDropdownTime}
                >
                  <IoClose size={24} />
                </button>
              ) : (
                <button
                  className={classButton}
                  title="Clique aqui para selecionar o tempo (forecast) de previsão"
                  onClick={handleDropdownTime}
                >
                  <FaClock size={20} />
                </button>
              )}
              {openDropdownTime && (
                <DropDownTime
                  forecastTime={forecastTime}
                  hours={hours}
                  onChangeTime={(time) => {
                    endComparisonPlaybackSession();
                    setForecastTime(time);
                    updateFrameState({ forecastTime: time });
                  }}
                />
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
