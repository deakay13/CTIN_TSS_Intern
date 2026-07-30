export const FRM_RESPONSIVE_CHECKPOINTS = {
  mobile: [320, 768],
  tablet: [769, 1024],
  desktop: [1025, 1440],
} as const;

export const FRM_RESPONSIVE_QUERIES = {
  mobile: "(max-width: 768px)",
  tablet: "(min-width: 769px) and (max-width: 1024px)",
  desktop: "(min-width: 1025px)",
} as const;

// SharePoint can render a web part in a narrow column even when the browser
// viewport is desktop-sized. Switch to the compact hierarchy before the
// 180px navigation and a usable content column would start competing.
export const FRM_COMPACT_CONTAINER_MAX_WIDTH = 640;
