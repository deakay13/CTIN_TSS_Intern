import * as React from "react";

const DRAG_THRESHOLD_PX = 5;

const INTERACTIVE_SELECTOR = [
  "button",
  "a[href]",
  "input",
  "select",
  "textarea",
  '[contenteditable="true"]',
  '[contenteditable=""]',
  '[role="button"]',
  '[role="link"]',
  '[role="checkbox"]',
  '[role="switch"]',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="option"]',
  '[role="combobox"]',
  '[role="textbox"]',
  "[data-is-focusable='true']",
].join(", ");

function isInteractiveTarget(target: EventTarget | null, root: HTMLElement): boolean {
  const element = target instanceof Element ? target : (target as Node | null)?.parentElement;
  if (!element || typeof element.closest !== "function") {
    return false;
  }
  const interactive = element.closest(INTERACTIVE_SELECTOR);
  return Boolean(interactive && root.contains(interactive));
}

export interface UseHorizontalDragScrollOptions {
  disabled?: boolean;
}

export function useHorizontalDragScroll(
  scrollRef: React.RefObject<HTMLDivElement | null>,
  options?: UseHorizontalDragScrollOptions,
): void {
  const disabled = Boolean(options?.disabled);

  React.useEffect(() => {
    const element = scrollRef.current;
    if (!element || disabled) {
      return;
    }

    let activePointerId: number | null = null;
    let startX = 0;
    let startY = 0;
    let initialScrollLeft = 0;
    let isDragging = false;
    let isAbandoned = false;
    let shouldSuppressClick = false;

    let originalCursor = element.style.cursor;
    let originalUserSelect = element.style.userSelect;

    const cleanupGesture = (pointerId: number | null) => {
      element.style.cursor = originalCursor;
      element.style.userSelect = originalUserSelect;

      activePointerId = null;
      isDragging = false;
      isAbandoned = false;

      if (pointerId !== null && typeof element.releasePointerCapture === "function") {
        try {
          if (
            typeof element.hasPointerCapture !== "function" ||
            element.hasPointerCapture(pointerId)
          ) {
            element.releasePointerCapture(pointerId);
          }
        } catch (_err) {
          // Ignore if pointer capture was already released
        }
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      shouldSuppressClick = false;

      if (e.pointerType !== "mouse" || e.button !== 0) {
        return;
      }

      if (element.scrollWidth - element.clientWidth <= 1) {
        return;
      }

      if (isInteractiveTarget(e.target, element)) {
        return;
      }

      activePointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      initialScrollLeft = element.scrollLeft;
      isDragging = false;
      isAbandoned = false;

      originalCursor = element.style.cursor;
      originalUserSelect = element.style.userSelect;
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (activePointerId === null || e.pointerId !== activePointerId || e.pointerType !== "mouse") {
        return;
      }

      if ((e.buttons & 1) !== 1) {
        cleanupGesture(activePointerId);
        return;
      }

      if (isAbandoned) {
        return;
      }

      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);

      if (!isDragging) {
        if (absX < DRAG_THRESHOLD_PX && absY < DRAG_THRESHOLD_PX) {
          return;
        }

        if (absY > absX) {
          isAbandoned = true;
          return;
        }

        isDragging = true;

        if (typeof element.setPointerCapture === "function") {
          try {
            element.setPointerCapture(activePointerId);
          } catch (_err) {
            // Ignore capture failures in unsupported test environments
          }
        }

        element.style.cursor = "grabbing";
        element.style.userSelect = "none";
      }

      if (isDragging) {
        e.preventDefault();
        const maxScrollLeft = Math.max(0, element.scrollWidth - element.clientWidth);
        element.scrollLeft = Math.max(0, Math.min(initialScrollLeft - dx, maxScrollLeft));
      }
    };

    const handlePointerLeave = (e: PointerEvent) => {
      if (activePointerId === null || e.pointerId !== activePointerId) {
        return;
      }
      if (!isDragging) {
        activePointerId = null;
        isAbandoned = false;
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (activePointerId === null || e.pointerId !== activePointerId) {
        return;
      }

      const pointerId = activePointerId;
      if (isDragging) {
        shouldSuppressClick = true;
      }

      cleanupGesture(pointerId);
    };

    const handlePointerCancel = (e: PointerEvent) => {
      if (activePointerId === null || e.pointerId !== activePointerId) {
        return;
      }
      cleanupGesture(activePointerId);
    };

    const handleLostPointerCapture = (e: PointerEvent) => {
      if (activePointerId !== null && e.pointerId === activePointerId) {
        cleanupGesture(activePointerId);
      }
    };

    const handleClickCapture = (e: MouseEvent) => {
      if (e.detail === 0) {
        return;
      }

      if (shouldSuppressClick) {
        e.stopPropagation();
        e.preventDefault();
        shouldSuppressClick = false;
      }
    };

    element.addEventListener("pointerdown", handlePointerDown);
    element.addEventListener("pointermove", handlePointerMove);
    element.addEventListener("pointerleave", handlePointerLeave);
    element.addEventListener("pointerup", handlePointerUp);
    element.addEventListener("pointercancel", handlePointerCancel);
    element.addEventListener("lostpointercapture", handleLostPointerCapture);
    element.addEventListener("click", handleClickCapture, true);

    return () => {
      cleanupGesture(activePointerId);
      element.removeEventListener("pointerdown", handlePointerDown);
      element.removeEventListener("pointermove", handlePointerMove);
      element.removeEventListener("pointerleave", handlePointerLeave);
      element.removeEventListener("pointerup", handlePointerUp);
      element.removeEventListener("pointercancel", handlePointerCancel);
      element.removeEventListener("lostpointercapture", handleLostPointerCapture);
      element.removeEventListener("click", handleClickCapture, true);
    };
  }, [scrollRef, disabled]);
}
