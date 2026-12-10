import { FaPause, FaPlay } from "react-icons/fa";

function ComparisonGlyph({ isPlaying }) {
  const leftArrowColor = "black";
  const rightArrowColor = isPlaying ? "black" : "white";

  return (
    <svg
      className="pointer-events-none absolute -bottom-1 -right-1 size-5 overflow-visible"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <g stroke={leftArrowColor}>
        <path d="M11 16h10" />
        <path d="M11 16l4 4" />
        <path d="M11 16l4 -4" />
      </g>
      <g stroke={rightArrowColor}>
        <path d="M13 8h-10" />
        <path d="M13 8l-4 4" />
        <path d="M13 8l-4 -4" />
      </g>
    </svg>
  );
}

export default function ComparisonPlayIcon({ isPlaying = false }) {
  const PlaybackIcon = isPlaying ? FaPause : FaPlay;

  return (
    <span
      className="relative inline-flex size-6 items-center justify-center overflow-visible"
      aria-hidden="true"
    >
      <PlaybackIcon className="size-6" />
      <ComparisonGlyph isPlaying={isPlaying} />
    </span>
  );
}
