import { useEffect } from "react";
import { isPointerOutsidePanel } from "../lib/panelState";

export function useDismissOnOutside(panelRef, isOpen, onDismiss) {
  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const handlePointerDown = (event) => {
      if (isPointerOutsidePanel(panelRef.current, event.target)) {
        onDismiss(null);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [isOpen, onDismiss, panelRef]);
}
