import { getFrameLayoutCells } from "../lib/frameLayout";

export default function FrameLayoutIcon({ quantity, className = "size-5" }) {
  const cells = getFrameLayoutCells(quantity);

  return (
    <svg
      className={className}
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
    >
      {cells.map((cell) => (
        <rect key={`${cell.x}-${cell.y}`} {...cell} rx="1.25" />
      ))}
    </svg>
  );
}
