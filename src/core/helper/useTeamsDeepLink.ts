import * as React from 'react';
import type { WebPartContext } from '@microsoft/sp-webpart-base';
import {
    extractRouteKeyFromTeamsContext,
    getRoutePathFromKey,
    parseDeepLinkSubEntityId,
    type DeepLinkRouteKey,
    type ITeamsPageContext,
    type IDeepLinkParams,
} from './teamsDeepLinkHelper';

/**
 * Hook to read Teams context and extract deep link route information.
 * 
 * This hook attempts to read the Teams context from the SPFx WebPartContext
 * and extract the subEntityId (route key) for deep link navigation.
 * 
 * @param context - The SPFx WebPartContext
 * @returns Object containing the extracted route key, path, loading state, and context
 */
export function useTeamsDeepLink(context: WebPartContext): {
    routeKey: DeepLinkRouteKey | undefined;
    routePath: string | undefined;
    isLoading: boolean;
    teamsContext: ITeamsPageContext | undefined;
    error: Error | undefined;
    updateCount: number;
    deepLinkParams: IDeepLinkParams;
} {
    const [routeKey, setRouteKey] = React.useState<DeepLinkRouteKey | undefined>(undefined);
    const [teamsContext, setTeamsContext] = React.useState<ITeamsPageContext | undefined>(undefined);
    const [isLoading, setIsLoading] = React.useState(true);
    const [error, setError] = React.useState<Error | undefined>(undefined);
    const [updateCount, setUpdateCount] = React.useState(0);
    const [deepLinkParams, setDeepLinkParams] = React.useState<IDeepLinkParams>({ routeKey: undefined });

    React.useEffect(() => {
        let isMounted = true;

        async function loadTeamsContext(): Promise<void> {
            try {
                // Check if we're running in Teams
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const sdkContext = context.sdks?.microsoftTeams;

                if (!sdkContext) {
                    // Not running in Teams, skip deep link processing
                    if (isMounted) {
                        setIsLoading(false);
                    }
                    return;
                }

                // Try to get the Teams context
                let pageContext: ITeamsPageContext | undefined;

                try {
                    // Method 1: Use Teams SDK to get context
                    const teamsJs = sdkContext.teamsJs;
                    if (teamsJs?.app?.getContext) {
                        const teamsAppContext = await teamsJs.app.getContext();

                        pageContext = {
                            page: {
                                id: teamsAppContext?.page?.id,
                                subPageId: teamsAppContext?.page?.subPageId,
                            },
                        };


                    }
                } catch (sdkError) {
                    console.warn('[useTeamsDeepLink] Failed to get Teams context from SDK:', sdkError);
                }

                if (isMounted) {
                    setTeamsContext(pageContext);

                    // Extract and validate the route key
                    const extractedRouteKey = extractRouteKeyFromTeamsContext(pageContext);
                    setRouteKey(extractedRouteKey);

                    // Parse full deep link params from subPageId
                    const subPageId = pageContext?.page?.subPageId;
                    const parsedParams = parseDeepLinkSubEntityId(subPageId);
                    setDeepLinkParams(parsedParams);

                    setUpdateCount((prev) => prev + 1);

                    if (extractedRouteKey) {

                    }

                    setIsLoading(false);
                }
            } catch (err) {
                console.error('[useTeamsDeepLink] Error loading Teams context:', err);
                if (isMounted) {
                    setError(err instanceof Error ? err : new Error('Failed to load Teams context'));
                    setIsLoading(false);
                }
            }
        }

        void loadTeamsContext();

        return () => {
            isMounted = false;
        };
    }, [context]);

    const routePath = routeKey ? getRoutePathFromKey(routeKey, deepLinkParams) : undefined;

    return {
        routeKey,
        routePath,
        isLoading,
        teamsContext,
        error,
        updateCount,
        deepLinkParams,
    };
}
