/**
 * Teams Deep Link Helper
 * Utility functions for Microsoft Teams deep linking functionality
 */

/**
 * Supported route keys that can be used in deep links.
 * Maps to the `key` property in ROUTES.
 */
export const SUPPORTED_DEEP_LINK_ROUTE_KEYS = [
    'home',
    'meeting-registration',
    'policies',
    'attendance',
    'attendanceRule',
    'leave',
    'leaveApprovalRules',
    'leaveRequest',
    'employees',
    'certificates',
    'timekeeping',
    'attendanceTracking',
    'timekeepingApproval',
] as const;

export type DeepLinkRouteKey = typeof SUPPORTED_DEEP_LINK_ROUTE_KEYS[number];

/**
 * Validates if a given key is a supported deep link route key.
 * @param key - The key to validate
 * @returns True if the key is a valid deep link route key
 */
export function isValidDeepLinkRouteKey(key: string | undefined | null): key is DeepLinkRouteKey {
    if (!key) return false;
    return SUPPORTED_DEEP_LINK_ROUTE_KEYS.includes(key as DeepLinkRouteKey);
}

/**
 * Maps route key to actual route path (as defined in routes.tsx)
 */
export function getRoutePathFromKey(key: DeepLinkRouteKey): string {
    const routeMap: Record<DeepLinkRouteKey, string> = {
        'home': '/',
        'meeting-registration': '/meeting-registration',
        'policies': '/policies',
        'attendance': '/attendance',
        'attendanceRule': '/attendanceRule',
        'leave': '/leave',
        'leaveApprovalRules': '/leaveApprovalRules',
        'leaveRequest': '/leaveRequest',
        'employees': '/employees',
        'certificates': '/certificates',
        'timekeeping': '/timekeeping',
        'attendanceTracking': '/attendance-tracking',
        'timekeepingApproval': '/timekeeping-approval',
    };
    return routeMap[key];
}

/**
 * Interface for Teams page context (partial, containing only what we need)
 */
export interface ITeamsPageContext {
    page?: {
        id?: string;        // entityId of the tab
        subPageId?: string; // subEntityId - this is what we use for deep linking
    };
}

/**
 * Parses the subEntityId (route key) from Teams context object.
 * @param context - The Teams context object from app.getContext()
 * @returns The subEntityId/subPageId if present, otherwise undefined
 */
export function parseSubEntityIdFromTeamsContext(context: ITeamsPageContext | undefined): string | undefined {
    return context?.page?.subPageId;
}

/**
 * Parses the context parameter from URL query string.
 * Teams passes context as a base64-encoded JSON string in the URL.
 * @param url - The current URL (defaults to window.location.href)
 * @returns Parsed context object or undefined if not found/invalid
 */
export function parseTeamsContextFromUrl(url?: string): ITeamsPageContext | undefined {
    try {
        const urlToParse = url || (typeof window !== 'undefined' ? window.location.href : '');
        const urlObj = new URL(urlToParse);
        const contextParam = urlObj.searchParams.get('context');

        if (!contextParam) return undefined;

        // Teams passes context as base64-encoded JSON
        const decoded = atob(contextParam);
        return JSON.parse(decoded) as ITeamsPageContext;
    } catch (error) {
        console.warn('[TeamsDeepLink] Failed to parse context from URL:', error);
        return undefined;
    }
}

/**
 * Extracts and validates the route key from Teams context.
 * Tries multiple methods:
 * 1. From Teams SDK context (app.getContext())
 * 2. From URL query parameter (context=)
 * 
 * Supports subEntityId with params format: "routeKey:itemId:action"
 * Example: "leaveRequest:6" will return "leaveRequest"
 * 
 * @param teamsContext - Optional Teams context from SDK
 * @returns A validated route key or undefined
 */
export function extractRouteKeyFromTeamsContext(
    teamsContext?: ITeamsPageContext
): DeepLinkRouteKey | undefined {
    // Try from Teams SDK context first
    let subEntityId = parseSubEntityIdFromTeamsContext(teamsContext);

    // Fallback: try parsing from URL
    if (!subEntityId) {
        const urlContext = parseTeamsContextFromUrl();
        subEntityId = parseSubEntityIdFromTeamsContext(urlContext);
    }

    // First, check if it's a simple route key (backward compatibility)
    if (isValidDeepLinkRouteKey(subEntityId)) {
        return subEntityId;
    }

    // If not, try parsing as subEntityId with params (e.g., "leaveRequest:6")
    const params = parseDeepLinkSubEntityId(subEntityId);
    if (params.routeKey) {
        return params.routeKey;
    }

    return undefined;
}

/**
 * Generates a Microsoft Teams deep link URL for tabbed apps.
 * 
 * @param entityId - The entity ID of the tab (usually the tab configuration ID)
 * @param subEntityId - The sub-entity ID (route key) to navigate to within the app
 * @param appId - The Teams app ID
 * @param label - Optional label for the link
 * @param webUrl - Optional fallback URL for web/browser
 * @returns The deep link URL
 * 
 * @example
 * generateTeamsDeepLink(
 *   'tab-entity-id',
 *   'attendance-tracking',
 *   'your-app-guid',
 *   'View Attendance'
 * )
 * // Returns: https://teams.microsoft.com/l/entity/your-app-guid/tab-entity-id?context=...
 */
export function generateTeamsDeepLink(
    entityId: string,
    subEntityId: DeepLinkRouteKey,
    appId: string,
    label?: string,
    webUrl?: string
): string {
    const context: Record<string, string> = {
        subEntityId,
    };

    if (label) {
        context.subEntityLabel = label;
    }

    if (webUrl) {
        context.subEntityWebUrl = webUrl;
    }

    const contextEncoded = encodeURIComponent(JSON.stringify(context));

    return `https://teams.microsoft.com/l/entity/${appId}/${encodeURIComponent(entityId)}?context=${contextEncoded}`;
}

/**
 * Interface for parsed deep link parameters.
 * 
 * For leaveRequest: routeKey:itemId:year
 * For attendanceTracking (single item): routeKey:itemId:year:month:departmentCode
 * For attendanceTracking (by code): routeKey:code:explanationCode:year:month:departmentCode
 */
export interface IDeepLinkParams {
    routeKey: DeepLinkRouteKey | undefined;
    itemId?: number;
    year?: number;
    /** Month (1-12), used for attendanceTracking */
    month?: number;
    /** Department code, used for attendanceTracking */
    departmentCode?: string;
    /** Explanation code, used for attendanceTracking to show multiple records with same code */
    explanationCode?: string;
}

/**
 * Deep link format with params:
 * - For leaveRequest: "routeKey:itemId:year"
 * - For attendanceTracking (single item): "routeKey:itemId:year:month:departmentCode"
 * - For attendanceTracking (by code): "routeKey:code:explanationCode:year:month:departmentCode"
 * 
 * Examples:
 * - "leaveRequest" -> { routeKey: "leaveRequest" }
 * - "leaveRequest:123:2025" -> { routeKey: "leaveRequest", itemId: 123, year: 2025 }
 * - "attendanceTracking:456:2026:1:KTDN" -> { routeKey: "attendanceTracking", itemId: 456, year: 2026, month: 1, departmentCode: "KTDN" }
 * - "attendanceTracking:code:EXP-2026-001:2026:1:KTDN" -> { routeKey: "attendanceTracking", explanationCode: "EXP-2026-001", year: 2026, month: 1, departmentCode: "KTDN" }
 */
export function parseDeepLinkSubEntityId(subEntityId: string | undefined): IDeepLinkParams {
    if (!subEntityId) {
        return { routeKey: undefined };
    }

    const parts = subEntityId.split(':');
    const routeKeyCandidate = parts[0];

    // Validate route key
    const routeKey = isValidDeepLinkRouteKey(routeKeyCandidate) ? routeKeyCandidate : undefined;

    // Check if this is a "code:" format deep link for attendanceTracking
    // Format: attendanceTracking:code:explanationCode:year:month:departmentCode
    if (routeKey === "attendanceTracking" && parts[1] === "code") {
        const explanationCode = parts[2] || undefined;
        const yearParsed = parts[3] ? parseInt(parts[3], 10) : undefined;
        const validYear = yearParsed && !isNaN(yearParsed) && yearParsed >= 2000 && yearParsed <= 2100 ? yearParsed : undefined;
        const monthParsed = parts[4] ? parseInt(parts[4], 10) : undefined;
        const validMonth = monthParsed && !isNaN(monthParsed) && monthParsed >= 1 && monthParsed <= 12 ? monthParsed : undefined;
        const departmentCode = parts[5] || undefined;

        return {
            routeKey,
            explanationCode,
            year: validYear,
            month: validMonth,
            departmentCode,
        };
    }

    // Standard format: routeKey:itemId:year:month:departmentCode
    // Parse optional itemId (second part)
    const itemId = parts[1] ? parseInt(parts[1], 10) : undefined;
    const validItemId = itemId && !isNaN(itemId) ? itemId : undefined;

    // Parse optional year (third part)
    const yearParsed = parts[2] ? parseInt(parts[2], 10) : undefined;
    const validYear = yearParsed && !isNaN(yearParsed) && yearParsed >= 2000 && yearParsed <= 2100 ? yearParsed : undefined;

    // Parse optional month (fourth part) - for attendanceTracking
    const monthParsed = parts[3] ? parseInt(parts[3], 10) : undefined;
    const validMonth = monthParsed && !isNaN(monthParsed) && monthParsed >= 1 && monthParsed <= 12 ? monthParsed : undefined;

    // Parse optional departmentCode (fifth part) - for attendanceTracking
    const departmentCode = parts[4] || undefined;

    return {
        routeKey,
        itemId: validItemId,
        year: validYear,
        month: validMonth,
        departmentCode,
    };
}

/**
 * Extracts deep link params from Teams context, including itemId if present.
 * 
 * @param teamsContext - Optional Teams context from SDK
 * @returns Parsed deep link params including routeKey, itemId, and action
 */
export function extractDeepLinkParamsFromTeamsContext(
    teamsContext?: ITeamsPageContext
): IDeepLinkParams {
    // Try from Teams SDK context first
    let subEntityId = parseSubEntityIdFromTeamsContext(teamsContext);

    // Fallback: try parsing from URL
    if (!subEntityId) {
        const urlContext = parseTeamsContextFromUrl();
        subEntityId = parseSubEntityIdFromTeamsContext(urlContext);
    }

    return parseDeepLinkSubEntityId(subEntityId);
}

/**
 * Generates a Microsoft Teams deep link URL with optional item parameters.
 * Use this for linking to specific items like a leave request approval.
 * 
 * @param entityId - The entity ID of the tab
 * @param routeKey - The route key (e.g., 'leaveRequest')
 * @param appId - The Teams app ID
 * @param itemId - Optional item ID (e.g., leave request ID)
 * @param year - Optional year (for lists like LST_LeaveRequests_2025)
 * @param label - Optional label for the link
 * @param webUrl - Optional fallback URL for web/browser
 * @returns The deep link URL
 * 
 * @example
 * generateDeepLinkWithParams(
 *   'tab-entity-id',
 *   'leaveRequest',
 *   'your-app-guid',
 *   123,
 *   2025,
 *   'Phê duyệt đơn nghỉ phép'
 * )
 * // Returns: https://teams.microsoft.com/l/entity/your-app-guid/tab-entity-id?context={"subEntityId":"leaveRequest:123:2025","subEntityLabel":"..."}
 */
export function generateDeepLinkWithParams(
    entityId: string,
    routeKey: DeepLinkRouteKey,
    appId: string,
    itemId?: number,
    year?: number,
    label?: string,
    webUrl?: string
): string {
    // Build subEntityId with params: routeKey:itemId:year
    let subEntityId: string = routeKey;
    if (itemId !== undefined) {
        subEntityId = `${routeKey}:${itemId}`;
        if (year !== undefined) {
            subEntityId = `${subEntityId}:${year}`;
        }
    }

    const context: Record<string, string> = {
        subEntityId,
    };

    if (label) {
        context.subEntityLabel = label;
    }

    if (webUrl) {
        context.subEntityWebUrl = webUrl;
    }

    const contextEncoded = encodeURIComponent(JSON.stringify(context));

    return `https://teams.microsoft.com/l/entity/${appId}/${encodeURIComponent(entityId)}?context=${contextEncoded}`;
}

/**
 * Generates a Microsoft Teams deep link URL for attendance tracking approval.
 * Use this for linking to specific attendance tracking items.
 * 
 * Format: attendanceTracking:itemId:year:month:departmentCode
 * 
 * @param entityId - The entity ID of the tab
 * @param appId - The Teams app ID
 * @param itemId - The attendance tracking item ID
 * @param year - The year (e.g., 2026)
 * @param month - The month (1-12)
 * @param departmentCode - The department code (e.g., "KTDN")
 * @param label - Optional label for the link
 * @param webUrl - Optional fallback URL for web/browser
 * @returns The deep link URL
 * 
 * @example
 * generateAttendanceTrackingDeepLink(
 *   'tab-entity-id',
 *   'your-app-guid',
 *   123,
 *   2026,
 *   1,
 *   'KTDN',
 *   'Phê duyệt giải trình'
 * )
 * // Returns: https://teams.microsoft.com/l/entity/your-app-guid/tab-entity-id?context={"subEntityId":"attendanceTracking:123:2026:1:KTDN"}
 */
export function generateAttendanceTrackingDeepLink(
    entityId: string,
    appId: string,
    itemId: number,
    year: number,
    month: number,
    departmentCode: string,
    label?: string,
    webUrl?: string
): string {
    // Build subEntityId with params: attendanceTracking:itemId:year:month:departmentCode
    const subEntityId = `attendanceTracking:${itemId}:${year}:${month}:${departmentCode}`;

    const context: Record<string, string> = {
        subEntityId,
    };

    if (label) {
        context.subEntityLabel = label;
    }

    if (webUrl) {
        context.subEntityWebUrl = webUrl;
    }

    const contextEncoded = encodeURIComponent(JSON.stringify(context));

    return `https://teams.microsoft.com/l/entity/${appId}/${encodeURIComponent(entityId)}?context=${contextEncoded}`;
}

/**
 * Generates a Teams deep link for attendance tracking by ExplanationCode.
 * This allows opening a modal that shows all records with the same ExplanationCode.
 * 
 * @param entityId - Teams tab entity ID
 * @param appId - Teams app ID
 * @param explanationCode - The ExplanationCode shared by multiple attendance records
 * @param year - The year of the attendance records
 * @param month - The month of the attendance records (1-12)
 * @param departmentCode - The department code
 * @param label - Optional label for the link
 * @param webUrl - Optional web URL fallback
 * @returns The deep link URL
 * 
 * @example
 * generateAttendanceTrackingDeepLinkByCode(
 *   'tab-entity-id',
 *   'your-app-guid',
 *   'EXP-2026-001',
 *   2026,
 *   1,
 *   'KTDN',
 *   'Phê duyệt giải trình'
 * )
 * // Returns: https://teams.microsoft.com/l/entity/your-app-guid/tab-entity-id?context={"subEntityId":"attendanceTracking:code:EXP-2026-001:2026:1:KTDN"}
 */
export function generateAttendanceTrackingDeepLinkByCode(
    entityId: string,
    appId: string,
    explanationCode: string,
    year: number,
    month: number,
    departmentCode: string,
    label?: string,
    webUrl?: string
): string {
    // Build subEntityId with code format: attendanceTracking:code:{explanationCode}:{year}:{month}:{departmentCode}
    const subEntityId = `attendanceTracking:code:${explanationCode}:${year}:${month}:${departmentCode}`;

    const context: Record<string, string> = {
        subEntityId,
    };

    if (label) {
        context.subEntityLabel = label;
    }

    if (webUrl) {
        context.subEntityWebUrl = webUrl;
    }

    const contextEncoded = encodeURIComponent(JSON.stringify(context));

    return `https://teams.microsoft.com/l/entity/${appId}/${encodeURIComponent(entityId)}?context=${contextEncoded}`;
}

/**
 * Generates a Microsoft Teams deep link URL for Timekeeping Approval by Month/Year.
 * 
 * Format: timekeepingApproval::year:month
 * (Skips itemId by using empty string between colons)
 * 
 * @param entityId - The entity ID of the tab
 * @param appId - The Teams app ID
 * @param year - The year (e.g., 2026)
 * @param month - The month (1-12)
 * @param label - Optional label for the link
 * @param webUrl - Optional fallback URL for web/browser
 * @returns The deep link URL
 * 
 * @example
 * generateTimekeepingApprovalDeepLink(
 *   'tab-entity-id',
 *   'your-app-guid',
 *   2026,
 *   1,
 *   'Phê duyệt bảng công T1/2026'
 * )
 * // Returns: https://teams.microsoft.com/l/entity/your-app-guid/tab-entity-id?context={"subEntityId":"timekeepingApproval::2026:1"}
 */
export function generateTimekeepingApprovalDeepLink(
    entityId: string,
    appId: string,
    year: number,
    month: number,
    label?: string,
    webUrl?: string
): string {
    // Build subEntityId with format: timekeepingApproval::year:month
    const subEntityId = `timekeepingApproval::${year}:${month}`;

    const context: Record<string, string> = {
        subEntityId,
    };

    if (label) {
        context.subEntityLabel = label;
    }

    if (webUrl) {
        context.subEntityWebUrl = webUrl;
    }

    const contextEncoded = encodeURIComponent(JSON.stringify(context));

    return `https://teams.microsoft.com/l/entity/${appId}/${encodeURIComponent(entityId)}?context=${contextEncoded}`;
}
