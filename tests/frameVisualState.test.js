import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

import {
  COMPARED_FRAME_CLASS,
  getComparisonToggleFrameIds,
  getComparisonIndicatorRightOffset,
  isFrameInComparison,
} from "../src/lib/frameVisualState.js";

const indexCss = fs.readFileSync(
  new URL("../src/index.css", import.meta.url),
  "utf8"
);
const frameImageSource = fs.readFileSync(
  new URL("../src/components/FrameImage.jsx", import.meta.url),
  "utf8"
);
const frameTopSource = fs.readFileSync(
  new URL("../src/components/FrameTopIsolated.jsx", import.meta.url),
  "utf8"
);
const topBarSource = fs.readFileSync(
  new URL("../src/components/TopBar.jsx", import.meta.url),
  "utf8"
);
const configContextSource = fs.readFileSync(
  new URL("../src/contexts/ConfigContext.jsx", import.meta.url),
  "utf8"
);
const comparisonIndicatorSource = fs.readFileSync(
  new URL("../src/components/ComparisonIndicator.jsx", import.meta.url),
  "utf8"
);
const frameComponentSource = fs.readFileSync(
  new URL("../src/components/Frame.jsx", import.meta.url),
  "utf8"
);
const visibleRowsSource = topBarSource.slice(
  topBarSource.indexOf("{visibleFrameEntries.map"),
  topBarSource.indexOf("</div>\n            )}", topBarSource.indexOf("{visibleFrameEntries.map"))
);

test("identifies every frame that participates in an active comparison", () => {
  const comparison = {
    active: true,
    frameIds: [1, 3],
  };

  assert.equal(isFrameInComparison(1, comparison), true);
  assert.equal(isFrameInComparison(3, comparison), true);
  assert.equal(isFrameInComparison(2, comparison), false);
  assert.equal(COMPARED_FRAME_CLASS, "frame-compared");
});

test("does not mark frames when comparison is inactive or incomplete", () => {
  assert.equal(
    isFrameInComparison(1, { active: false, frameIds: [1, 2] }),
    false
  );
  assert.equal(isFrameInComparison(1, null), false);
  assert.equal(isFrameInComparison(1, { active: true }), false);
});

test("centers the comparison indicator against the last toolbar button", () => {
  assert.equal(getComparisonIndicatorRightOffset(36, 32), 2);
  assert.equal(getComparisonIndicatorRightOffset(38, 32), 3);
});

test("keeps the comparison indicator flat with a solid blue background", () => {
  const indicatorCss = indexCss.match(
    /\.comparison-indicator\s*\{([\s\S]*?)\n\s{2}\}/
  )?.[1];

  assert.ok(indicatorCss);
  assert.match(indicatorCss, /background-color:\s*rgb\(37 99 235\);/);
  assert.doesNotMatch(indicatorCss, /border\s*:/);
  assert.doesNotMatch(indicatorCss, /box-shadow\s*:/);
});

test("aligns the image download action with the comparison indicator", () => {
  const downloadCss = indexCss.match(
    /\.frame-image-download\s*\{([\s\S]*?)\n\s{2}\}/
  )?.[1];
  const downloadBelowComparisonCss = indexCss.match(
    /\.frame-image-download-below-comparison\s*\{([\s\S]*?)\n\s{2}\}/
  )?.[1];

  assert.ok(downloadCss);
  assert.ok(downloadBelowComparisonCss);
  assert.match(downloadCss, /right:\s*var\(--comparison-indicator-right\);/);
  assert.match(downloadCss, /top:\s*0\.75rem;/);
  assert.match(downloadBelowComparisonCss, /top:\s*3\.25rem;/);
});

test("explains the reference synchronization option in the comparison menu", () => {
  assert.match(topBarSource, /Sincronizar pelo quadro de referência/);
  assert.match(
    topBarSource,
    /Durante a animação, usa o horário e o intervalo da referência\s+para avançar\s+todos os quadros\. Cada modelo mantém sua própria rodada\./
  );
  assert.match(topBarSource, /role="switch"/);
  assert.match(topBarSource, /aria-checked=\{comparisonSyncWithReference\}/);
  assert.match(topBarSource, /bg-blue-600/);
  assert.match(topBarSource, /bg-gray-300/);
  assert.match(topBarSource, /items-center justify-between/);
  assert.match(topBarSource, /pr-2/);
  assert.match(topBarSource, /size-10 shrink-0/);
  assert.match(topBarSource, /h-5 w-9/);
  assert.match(topBarSource, /size-4 rounded-full/);
  assert.match(topBarSource, /translate-x-\[18px\]/);
  assert.doesNotMatch(topBarSource, /type="checkbox"/);
  assert.match(topBarSource, /comparisonSyncWithReference/);
  assert.match(configContextSource, /comparisonSyncWithReference: true/);
});

test("passes the synchronization mode to comparison playback validation", () => {
  assert.match(
    topBarSource,
    /syncWithReference:\s*comparisonSyncWithReference/
  );
  assert.match(
    topBarSource,
    /Cada quadro usa seu próprio horário e intervalo, sem exigir o mesmo horário válido\./
  );
});

test("realigns compared frames when reference synchronization is enabled", () => {
  assert.match(topBarSource, /synchronizeComparisonFrames/);
  assert.match(topBarSource, /updateLocalFrames\(synchronizedFrames/);
  assert.match(
    topBarSource,
    /if \(\s*!isComparisonPlaying,?\s*\|\|\s*!comparisonSyncWithReference/
  );
});

test("keeps an active comparison session when removing one compared frame", () => {
  const removeComparisonSource = topBarSource.slice(
    topBarSource.indexOf("const handleRemoveComparison"),
    topBarSource.indexOf("const handleExitComparison")
  );

  assert.match(removeComparisonSource, /stopComparisonPlayback\(\)/);
  assert.match(removeComparisonSource, /comparison: result\.comparison/);
});

test("uses a check action to select the comparison reference and no remove action on it", () => {
  assert.match(topBarSource, /setComparisonReference/);
  assert.match(visibleRowsSource, /FaCheck/);
  assert.match(visibleRowsSource, /handleSetComparisonReference/);
  assert.match(visibleRowsSource, /status\.kind === "compared"/);
  assert.match(visibleRowsSource, /status\.kind === "compatible"/);
  assert.match(
    visibleRowsSource,
    /entry\.status\.kind === "compared" \|\|\s+entry\.status\.kind === "compatible"/
  );
  assert.doesNotMatch(visibleRowsSource, /disabled=\{entry\.status\.kind === "reference"\}/);
  assert.ok(
    visibleRowsSource.indexOf("handleSetComparisonReference(entry)") <
      visibleRowsSource.indexOf("handleIncludeVisibleFrame(entry)")
  );
});

test("keeps the current reference check visible and marked in the frame list", () => {
  assert.match(visibleRowsSource, /entry\.status\.kind === "reference"/);
  assert.match(visibleRowsSource, /Quadro de referência atual/);
  assert.match(visibleRowsSource, /aria-pressed="true"/);
  assert.match(topBarSource, /bg-transparent text-blue-700/);
  assert.match(
    visibleRowsSource,
    /entry\.status\.kind === "reference"\s*\?\s*""\s*:\s*"transition-opacity/
  );
  assert.match(topBarSource, /const classActionButtonActive =/);
  assert.match(topBarSource, /className=\{classActionButtonActive\}/);
  assert.match(visibleRowsSource, /FaCheck className="size-4"/);
});

test("uses model schedules when activating comparison on a visible frame", () => {
  assert.match(frameComponentSource, /const referenceModel = models\.find/);
  assert.match(frameComponentSource, /anchorModel: referenceModel/);
  assert.match(frameComponentSource, /frameModel: model/);
  assert.match(
    frameComponentSource,
    /stopComparisonPlayback\(\)/
  );
});

test("keeps the comparison playback action available after the target hour changes", () => {
  assert.match(topBarSource, /hasComparison:/);
  assert.match(topBarSource, /disabled=\{comparisonPlaybackDisabled\}/);
  assert.match(topBarSource, /comparisonPlaybackDisabled/);
});

test("keeps comparison playback visible from the stored selection while paused", () => {
  assert.match(
    topBarSource,
    /storedComparison\?\.active && storedComparison\.frameIds\?\.length >= 2/
  );
});

test("updates the comparison target from the reference frame time change", () => {
  assert.match(frameTopSource, /updateComparisonReferenceTime/);
  assert.match(frameTopSource, /forecastTime: updates\.forecastTime/);
  assert.match(frameTopSource, /setConfig\(\(currentConfig\) =>/);
});

test("does not recreate animation intervals on every frame update", () => {
  assert.match(frameTopSource, /const animationIntervalRef = useRef\(null\)/);
  assert.match(frameTopSource, /const animationSessionRef = useRef\(0\)/);
  assert.match(frameTopSource, /isPlaybackTokenCurrent/);
  assert.match(frameTopSource, /framePlayback\.requestId/);
  assert.match(
    frameTopSource,
    /framePlaybackToken\.status !== PLAYBACK_STATUS\.PLAYING/
  );
  assert.doesNotMatch(frameTopSource, /setIsPlaying/);
});

test("invalidates a pending individual start when its animation is stopped", () => {
  const stopAnimationSource = frameTopSource.slice(
    frameTopSource.indexOf("const invalidateLocalAnimation"),
    frameTopSource.indexOf("const handleDecreaseTime")
  );
  const startTimerSource = frameTopSource.slice(
    frameTopSource.indexOf("const startTimer"),
    frameTopSource.indexOf("useEffect(() => {", frameTopSource.indexOf("const startTimer"))
  );

  assert.match(stopAnimationSource, /preloadRequestRef\.current \+= 1/);
  assert.match(startTimerSource, /requestIndividualPlayback\(frame\.id\)/);
  assert.match(startTimerSource, /commitIndividualPlayback/);
  assert.match(startTimerSource, /request\.requestId/);
});

test("lets individual playback coexist across frames without sharing a start token", () => {
  assert.match(frameTopSource, /const animationSessionRef = useRef\(0\)/);
  assert.match(frameTopSource, /const preloadRequestRef = useRef\(0\)/);
  assert.match(frameTopSource, /requestIndividualPlayback/);
  assert.match(frameTopSource, /getFramePlayback\(playbackStateRef\.current/);
  assert.match(frameTopSource, /frame\.id/);
});

test("keeps non-compared individual controls from ending comparison playback", () => {
  assert.match(frameTopSource, /if \(!request\.accepted\)/);
  assert.match(frameTopSource, /const pauseOwnedPlayback/);
  assert.match(frameTopSource, /if \(ownsComparisonPlayback\)/);
  assert.match(frameTopSource, /pauseComparisonPlayback\(\)/);
  assert.match(frameTopSource, /pauseIndividualPlayback\(frame\.id\)/);
});

test("routes an individual pause to the owner of the active shared mode", () => {
  const pauseTimerSource = frameTopSource.slice(
    frameTopSource.indexOf("const pauseOwnedPlayback"),
    frameTopSource.indexOf("const handleDecreaseTime")
  );

  assert.match(pauseTimerSource, /if \(ownsAllPlayback\)/);
  assert.match(pauseTimerSource, /pauseAllPlayback\(\)/);
  assert.match(pauseTimerSource, /if \(ownsComparisonPlayback\)/);
  assert.match(pauseTimerSource, /pauseComparisonPlayback\(\)/);
});

test("keeps individual playback isolated from comparison playback state", () => {
  assert.match(frameTopSource, /const framePlayback = getFramePlayback/);
  assert.match(frameTopSource, /framePlayback\.mode === "comparison"/);
  assert.match(frameTopSource, /framePlayback\.mode === "all"/);
  assert.match(frameTopSource, /PLAYBACK_STATUS\.PLAYING/);
});

test("does not preload comparison playback for independent frames", () => {
  assert.match(frameTopSource, /const sharedMode =/);
  assert.match(frameTopSource, /framePlayback\.mode === "comparison"/);
  assert.match(frameTopSource, /framePlayback\.mode === "all"/);
  assert.match(frameTopSource, /!sharedMode/);
});

test("pauses only compared frames when comparison playback is paused", () => {
  assert.match(configContextSource, /const pauseComparisonTimer = \(\) => pauseComparisonPlayback\(\)/);
  assert.match(configContextSource, /pauseComparisonPlayback as pauseComparisonPlaybackState/);
});

test("synchronizes frame playback only when the mode or forecast actually changed", () => {
  assert.match(frameTopSource, /getFramePlayback/);
  assert.match(frameTopSource, /updateFrameState/);
  assert.doesNotMatch(frameTopSource, /if \(timer > 0 \|\| isPlaying/);
  assert.match(frameTopSource, /frame\.forecastTime/);
});

test("stops the current animation before manual time navigation", () => {
  const decreaseSource = frameTopSource.slice(
    frameTopSource.indexOf("const handleDecreaseTime"),
    frameTopSource.indexOf("const pauseTimer")
  );
  assert.match(decreaseSource, /pauseOwnedPlayback\(\)/);
  assert.ok(
    decreaseSource.indexOf("pauseOwnedPlayback()") <
      decreaseSource.indexOf("setManualForecastTime(hours[currentIndex - 1])")
  );
  assert.match(
    decreaseSource,
    /setManualForecastTime\(hours\[currentIndex - 1\]\)/
  );
  assert.match(
    frameTopSource,
    /onChangeTime=\{\(time\) => \{[\s\S]*?pauseOwnedPlayback\(\);/
  );
});

test("shows comparison row actions on desktop hover and keeps them visible on mobile", () => {
  assert.match(visibleRowsSource, /className="group flex items-center justify-between/);
  assert.match(
    visibleRowsSource,
    /md:opacity-0 md:pointer-events-none md:group-hover:opacity-100/
  );
  assert.match(visibleRowsSource, /md:group-focus-within:opacity-100/);
  assert.match(topBarSource, /className="group flex w-full items-center justify-between/);
  assert.match(
    topBarSource,
    /md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100/
  );
});

test("keeps a newly included compatible frame when its selected hour differs", () => {
  const includeVisibleSource = topBarSource.slice(
    topBarSource.indexOf("const handleIncludeVisibleFrame"),
    topBarSource.indexOf("const handleRemoveComparison")
  );

  assert.match(includeVisibleSource, /stopComparisonPlayback\(\)/);
  assert.match(includeVisibleSource, /comparison: result\.comparison/);
});

test("passes the comparison alignment offsets to the image download action", () => {
  assert.match(frameImageSource, /--comparison-indicator-right/);
  assert.match(frameImageSource, /--comparison-indicator-right-md/);
});

test("keeps one comparison toggle on every visible frame", () => {
  const frames = [{ id: 1 }, { id: 2 }, { id: 3 }];

  assert.deepEqual(
    getComparisonToggleFrameIds({
      frames,
      quantityFrames: 2,
      referenceFrameId: 1,
    }),
    [1, 2]
  );
  assert.deepEqual(
    getComparisonToggleFrameIds({
      frames,
      quantityFrames: 3,
      referenceFrameId: 1,
    }),
    [1, 2, 3]
  );
});

test("uses a direct toggle instead of a second confirmation icon", () => {
  assert.match(comparisonIndicatorSource, /onToggle/);
  assert.doesNotMatch(comparisonIndicatorSource, /removeActionVisible/);
});

test("places the frame close action below the download action", () => {
  assert.match(indexCss, /\.frame-image-close\s*\{/);
  assert.match(indexCss, /\.frame-image-close-below-comparison\s*\{/);
  assert.match(frameImageSource, /onCloseFrame/);
  assert.match(frameImageSource, /frame-image-close-below-comparison/);
});

test("uses a larger comparison glyph in the comparison playback control", () => {
  const comparisonPlayIconSource = fs.readFileSync(
    new URL("../src/components/ComparisonPlayIcon.jsx", import.meta.url),
    "utf8"
  );

  assert.match(comparisonPlayIconSource, /inline-flex size-6/);
  assert.match(comparisonPlayIconSource, /M11 16h10/);
  assert.match(comparisonPlayIconSource, /M13 8h-10/);
  assert.match(
    comparisonPlayIconSource,
    /rightArrowColor = isPlaying \? "black" : "white"/
  );
  assert.match(comparisonPlayIconSource, /stroke="currentColor"/);
  assert.doesNotMatch(comparisonPlayIconSource, /rounded-full/);
});

test("keeps the active comparison indicator visible without hover", () => {
  assert.match(comparisonIndicatorSource, /frame-image-control-active/);
  assert.match(indexCss, /\.frame-image-control-active\s*\{/);
  assert.match(indexCss, /opacity:\s*1/);
});

test("keeps the comparison playback button separated from the comparison button", () => {
  const topBarSource = fs.readFileSync(
    new URL("../src/components/TopBar.jsx", import.meta.url),
    "utf8"
  );

  assert.match(
    topBarSource,
    /className="relative flex items-center gap-1"/
  );
});

test("reveals frame image controls only on card hover, focus, or touch", () => {
  const frameSource = fs.readFileSync(
    new URL("../src/components/Frame.jsx", import.meta.url),
    "utf8"
  );

  assert.match(frameSource, /frame-card group/);
  assert.match(indexCss, /\.frame-image-control\s*\{/);
  assert.match(indexCss, /\.frame-card:hover \.frame-image-control/);
  assert.match(indexCss, /\.frame-card:focus-within \.frame-image-control/);
  assert.match(indexCss, /@media \(hover: none\)/);
});

test("applies a reduced-motion-safe transition when animation images change", () => {
  assert.match(frameImageSource, /frame-image-transition/);
  assert.match(indexCss, /transition:\s*opacity/);
  assert.match(indexCss, /prefers-reduced-motion: reduce/);
});

test("keeps the previous image mounted while the next animation image loads", () => {
  assert.match(frameImageSource, /frame-image-transition-layer/);
  assert.match(frameImageSource, /onTransitionImageLoad/);
  assert.doesNotMatch(frameImageSource, /key=\{imageSrc\}/);
  assert.match(indexCss, /transition:\s*opacity/);
});

test("uses a white right arrow for play and black arrows for pause", () => {
  const comparisonPlayIconSource = fs.readFileSync(
    new URL("../src/components/ComparisonPlayIcon.jsx", import.meta.url),
    "utf8"
  );

  assert.match(comparisonPlayIconSource, /leftArrowColor = "black"/);
  assert.match(
    comparisonPlayIconSource,
    /rightArrowColor = isPlaying \? "black" : "white"/
  );
});

test("starts and resumes comparison from the selected forecast time", () => {
  assert.match(
    frameTopSource,
    /framePlaybackToken\.status !== PLAYBACK_STATUS\.PLAYING/
  );
  assert.match(frameTopSource, /setForecastTime\(\(currentTime\) =>/);
  assert.doesNotMatch(frameTopSource, /setForecastTime\(periodStart\)/);
});

test("synchronizes compared frames before individual playback starts", () => {
  assert.match(frameTopSource, /synchronizeComparisonFrames/);
  const startTimerSource = frameTopSource.slice(
    frameTopSource.indexOf("const startTimer"),
    frameTopSource.indexOf("useEffect(() => {", frameTopSource.indexOf("const startTimer"))
  );
  assert.match(startTimerSource, /requestIndividualPlayback\(frame\.id\)/);
  assert.match(startTimerSource, /preloadImages\(\)/);
  assert.doesNotMatch(startTimerSource, /synchronizeComparisonFrames/);
});

test("synchronizes the comparison before enabling shared playback", () => {
  assert.match(configContextSource, /synchronizeComparisonFrames/);
  const startComparisonSource = configContextSource.slice(
    configContextSource.indexOf("const startComparisonTimer"),
    configContextSource.indexOf("const pauseComparisonTimer")
  );
  assert.match(startComparisonSource, /synchronizeComparisonFrames/);
  assert.ok(
    startComparisonSource.indexOf("synchronizeComparisonFrames") <
      startComparisonSource.indexOf("startComparisonPlayback(frameIds)")
  );
});
