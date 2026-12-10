import { TbArrowsDiff } from "react-icons/tb";
import { getComparisonIndicatorRightOffset } from "../lib/frameVisualState";

export default function ComparisonIndicator({
  isActive = false,
  disabled = false,
  isReference = false,
  onToggle,
}) {
  const handleClick = (event) => {
    event.stopPropagation();

    if (!disabled) {
      onToggle?.();
    }
  };

  const stateClass = isActive
    ? "comparison-indicator-active"
    : "comparison-indicator-inactive";
  const visibilityClass = isActive
    ? "frame-image-control-active"
    : "frame-image-control";

  return (
    <button
      type="button"
      disabled={disabled}
      className={`${visibilityClass} comparison-indicator border-0 p-0 cursor-pointer ${stateClass} ${
        disabled && !isReference ? "cursor-not-allowed opacity-50" : ""
      }`}
      style={{
        "--comparison-indicator-right": `${getComparisonIndicatorRightOffset(
          36,
          32
        )}px`,
        "--comparison-indicator-right-md": `${getComparisonIndicatorRightOffset(
          38,
          32
        )}px`,
      }}
      onClick={handleClick}
      aria-label={
        isActive
          ? "Desativar este quadro da comparação"
          : isReference
          ? "Quadro de referência; ative outro quadro para comparar"
          : disabled
          ? "Quadro incompatível com a comparação"
          : "Adicionar este quadro à comparação"
      }
      title={
        isActive
          ? "Desativar este quadro da comparação"
          : isReference
          ? "Quadro de referência da previsão"
          : disabled
          ? "Este quadro não possui o mesmo horário, produto ou região"
          : "Adicionar este quadro à comparação"
      }
    >
      <TbArrowsDiff className="size-4" aria-hidden="true" />
    </button>
  );
}
