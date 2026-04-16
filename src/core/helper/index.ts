export { safeCall, safeAction, type SafeResult } from "./apiHelper";

export { buildRoutePath } from "./routePathHelper";
export { routes } from "./routes_helper";

export {
  getDayOfWeek,
  formatDateToVietnamese,
  formatISODateToVietnamese,
  formatVietnameseDate,
  formatDateTime,
  isFutureDate,
  formatDateToISOString,
  formatDateToString,
  parseDateFromString,
  sortWorkingDays,
  generateYearOptions,
  buildYearOptions,
  toSharePointDateOnly,
  toSharePointDateTime,
  formatSharePointDateToISO,
} from "./dateHelper";

export {
  removeVietnameseTones,
  formatNumber,
  convertToVietnameseFormat,
  convertFromVietnameseFormat,
  getTodayString,
  getInitials,
  formatCurrency,
} from "./dataHelper";

export {
  EFFORT_DAY_MIN,
  EFFORT_DAY_MAX,
  EFFORT_DAY_STEP,
  EFFORT_HOUR_MIN,
  EFFORT_HOUR_MAX,
  hoursToDays,
  daysToHours,
  formatDaysValue,
  formatEffortDaysFromHours,
  formatEffortWithDayUnitFromHours,
} from "./effortHelper";

export {
  SUPPORTED_DEEP_LINK_ROUTE_KEYS,
  isValidDeepLinkRouteKey,
  getRoutePathFromKey,
  parseSubEntityIdFromTeamsContext,
  parseTeamsContextFromUrl,
  extractRouteKeyFromTeamsContext,
  generateTeamsDeepLink,
  parseDeepLinkSubEntityId,
  extractDeepLinkParamsFromTeamsContext,
  generateDeepLinkWithParams,
  generateAttendanceTrackingDeepLink,
  generateAttendanceTrackingDeepLinkByCode,
  generateTimekeepingApprovalDeepLink,
  type DeepLinkRouteKey,
  type ITeamsPageContext,
  type IDeepLinkParams,
} from "./teamsDeepLinkHelper";

export { useTeamsDeepLink } from "./useTeamsDeepLink";

export { createLogger } from "./debugLogger";

export { budgetToWords } from "./currencyHelper";
