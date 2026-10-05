export { safeCall, safeAction, extractSharePointErrorMessage, type SafeResult } from "./apiHelper";

export { buildRoutePath } from "./routePathHelper";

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
  formatDaysValue,
  formatEffortDays,
  formatEffortWithDayUnit,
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

export { scrollToFirstError } from "./scrollToFirstError";

export {
  getEmployeeDisplayName,
  getHrmEmployeeDisplayName,
  type IEmployeeNameSource,
} from "./employeeHelper";
