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

export const FRM_COMPACT_CONTAINER_MAX_WIDTH = 360;
