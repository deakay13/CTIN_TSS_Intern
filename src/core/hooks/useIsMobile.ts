import * as React from "react";

/**
 * Detect mobile viewport với debounce resize.
 * An toàn với SSR / SPFx (guard typeof window).
 *
 * @param breakpoint - chiều rộng (px) để coi là mobile. Mặc định 768px.
 */
export function useIsMobile(breakpoint = 768): boolean {
  const [isMobile, setIsMobile] = React.useState<boolean>(
    () => typeof window !== "undefined" && window.innerWidth <= breakpoint,
  );

  React.useEffect(() => {
    if (typeof window === "undefined") return;

    const handler = (): void => setIsMobile(window.innerWidth <= breakpoint);
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, [breakpoint]);

  return isMobile;
}
