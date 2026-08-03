import * as React from "react";

/**
 * Detect mobile viewport via matchMedia API.
 * An toàn với SSR / SPFx (guard typeof window).
 * Dùng matchMedia thay vì resize event để tránh layout thrashing.
 *
 * @param breakpoint - chiều rộng (px) để coi là mobile. Mặc định 768px.
 */
export function useIsMobile(breakpoint = 768): boolean {
  const query = `(max-width: ${breakpoint}px)`;

  const [isMobile, setIsMobile] = React.useState<boolean>(
    () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(query).matches,
  );

  React.useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;

    const mql = window.matchMedia(query);
    // Sync state in case breakpoint changed
    setIsMobile(mql.matches);

    const handler = (e: MediaQueryListEvent): void => setIsMobile(e.matches);
    mql.addEventListener("change", handler);
    return () => mql.removeEventListener("change", handler);
  }, [query]);

  return isMobile;
}
