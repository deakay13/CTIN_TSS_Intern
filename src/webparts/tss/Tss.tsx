import * as React from "react";
import {
  HashRouter,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from "react-router-dom";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { ICurrentUser } from "@core/models";
import { ListPreferenceProvider } from "@core/context";
import styles from "./Tss.module.scss";
import { buildRoutePath } from "@core/helper/routePathHelper";
import { useTeamsDeepLink } from "@core/helper/useTeamsDeepLink";
import { SpotlightSearch, ToastProvider, ErrorBoundary } from "@core/ui";
import { useActivityLogger } from "@core/hooks/useActivityLogger";
import { ThemeProvider, createTheme } from "@fluentui/react";
import { useTssPageModules } from "./composition/useTssPageModules";
import { ENV_TSS_DATA_SOURCE } from "@config/EnvConfig";
import {
  AdmAccessProvider,
} from "@features/supportAccess/ui";
import {
  AdmAccessService,
  AuthorizationService,
} from "@features/supportAccess/services";
import {
  MdmAccessService,
  MdmAccessProvider,
} from "@features/supportCatalog";
import { CatalogSnapshotSyncService } from "@features/supportCatalog/services/CatalogSnapshotSyncService";
import {
  IntakeAccessService,
} from "@features/intakeRequest/services/IntakeAccessService";
import {
  IntakeAccessProvider,
  IntakeRouteGuard,
} from "@features/intakeRequest/components/IntakeAccessContext";
import {
  MockPermissionActionRepository,
  MockPermissionAssignmentRepository,
  MockPermissionSetRepository,
  SharePointPermissionActionRepository,
  SharePointPermissionAssignmentRepository,
  SharePointPermissionSetRepository,
} from "@features/supportAccess/repositories";
import {
  SharePointSupportTeamRepository,
  SupportTeamRepositoryMock,
  SharePointTssEmployeeRepository,
  TssEmployeeRepositoryMock,
} from "@features/supportOrganization/repositories";
import { SupportOrganizationTeamMembershipProvider } from "@features/supportOrganization/services/PermissionPreviewPrincipalProviders";
import { AdmRouteGuard } from "./routing/AdmRouteGuard";
import {
  MockUserBar,
  MockForbiddenBanner,
  MockUserSwitcher,
  MockUserService,
} from "@features/mockUser";
import type { MockModeState } from "@features/mockUser";
import { RmaAccessProvider } from "@features/rma";
import { createRmaRuntime } from "./composition/rma/RmaRuntime";
import { NavigationAccessProvider } from "./composition/NavigationAccessContext";
import { NavigationAccessService } from "./composition/NavigationAccessService";
import { PermissionAwareLayout } from "./composition/PermissionAwareLayout";

const lightTheme = createTheme({
  palette: {
    themePrimary: '#006aad',
    themeLighterAlt: '#f3f8fc',
    themeLighter: '#d3e6f5',
    themeLight: '#b0d1ed',
    themeTertiary: '#6da7db',
    themeSecondary: '#1d7cc2',
    themeDarkAlt: '#00609d',
    themeDark: '#005185',
    themeDarker: '#003c62',
    neutralLighterAlt: '#faf9f8',
    neutralLighter: '#f3f2f1',
    neutralLight: '#edebe9',
    neutralQuaternaryAlt: '#e1dfdd',
    neutralQuaternary: '#d2d0ce',
    neutralTertiaryAlt: '#c8c6c4',
    neutralTertiary: '#a19f9d',
    neutralSecondary: '#605e5c',
    neutralPrimaryAlt: '#3b3a39',
    neutralPrimary: '#323130',
    neutralDark: '#201f1e',
    black: '#000000',
    white: '#ffffff',
  }
});

export interface ITssProps {
  context: WebPartContext;
  currentUser: ICurrentUser;
  realUserEmail?: string;
  requestedMockEmail?: string;
}


interface IDeepLinkNavigatorProps {
  context: WebPartContext;
  children: React.ReactNode;
}

const DeepLinkNavigator: React.FC<IDeepLinkNavigatorProps> = ({
  context,
  children,
}) => {
  const navigate = useNavigate();
  useActivityLogger();
  const { routePath, isLoading, routeKey, updateCount, deepLinkParams } =
    useTeamsDeepLink(context);
  const [processedUpdateCount, setProcessedUpdateCount] = React.useState(0);

  React.useEffect(() => {
    if (!isLoading && routePath && updateCount > processedUpdateCount) {
      navigate(routePath, {
        replace: true,
        state: {
          fromDeepLink: true,
          deepLinkTimestamp: Date.now(),
          deepLinkParams: { itemId: deepLinkParams.itemId },
        },
      });
      setProcessedUpdateCount(updateCount);
    }
  }, [
    isLoading,
    routePath,
    routeKey,
    navigate,
    updateCount,
    processedUpdateCount,
    deepLinkParams,
  ]);

  if (isLoading) {
    return (
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          minHeight: 300,
          padding: "40px 0",
          color: "#6b7280",
        }}
      >
        Đang tải...
      </div>
    );
  }

  return <>{children}</>;
};

const Tss: React.FC<ITssProps> = ({ context, currentUser, realUserEmail, requestedMockEmail }) => {
  const isSharePointLive = String(ENV_TSS_DATA_SOURCE).toLowerCase() === "sharepoint";
  const isSiteAdmin = Boolean((context.pageContext.legacyPageContext as { isSiteAdmin?: boolean }).isSiteAdmin);

  const admAccessService = React.useMemo(() => {
    const actionRepo = isSharePointLive
      ? new SharePointPermissionActionRepository(context)
      : new MockPermissionActionRepository();
    const setRepo = isSharePointLive
      ? new SharePointPermissionSetRepository(context)
      : new MockPermissionSetRepository();
    const assignmentRepo = isSharePointLive
      ? new SharePointPermissionAssignmentRepository(context)
      : new MockPermissionAssignmentRepository();
    const teamRepo = isSharePointLive
      ? new SharePointSupportTeamRepository(context)
      : new SupportTeamRepositoryMock();
    return new AdmAccessService(
      new AuthorizationService(actionRepo, setRepo, assignmentRepo),
      new SupportOrganizationTeamMembershipProvider(teamRepo),
    );
  }, [context, isSharePointLive]);

  const mockUserService = React.useMemo(() => {
    const employeeRepo = isSharePointLive
      ? new SharePointTssEmployeeRepository(context)
      : new TssEmployeeRepositoryMock();
    return new MockUserService(employeeRepo, admAccessService);
  }, [context, isSharePointLive, admAccessService]);

  const [mockModeState, setMockModeState] = React.useState<MockModeState>(
    requestedMockEmail ? "checking" : "none",
  );
  const [mockUser, setMockUser] = React.useState<ICurrentUser | null>(null);
  const [showMockSwitcher, setShowMockSwitcher] = React.useState(false);

  React.useEffect(() => {
    if (!requestedMockEmail) {
      setMockModeState("none");
      setMockUser(null);
      return undefined;
    }

    let cancelled = false;
    const effectiveRealEmail = realUserEmail || context.pageContext.user.email || "";

    const validateAccess = async (): Promise<void> => {
      setMockModeState("checking");
      try {
        const isAdmin = await mockUserService.checkIsAdmin(effectiveRealEmail, isSiteAdmin);

        // Developer ease of use: on localhost/workbench, always allow mock mode.
        const isLocalhost = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
        const isWorkbench = window.location.pathname.indexOf("workbench.aspx") > -1;
        const isDevEnv = isLocalhost || isWorkbench;

        if (cancelled) return;

        if (isAdmin || isDevEnv) {
          const displayName = await mockUserService.resolveDisplayName(requestedMockEmail);
          if (cancelled) return;
          setMockModeState("allowed");
          setMockUser({
            id: undefined,
            displayName,
            email: requestedMockEmail,
            loginName: `i:0#.f|membership|${requestedMockEmail}`,
          });
          console.warn("[TSS] Mock mode ENABLED for user:", requestedMockEmail);
        } else {
          setMockModeState("forbidden");
          setMockUser(null);
          console.warn("[TSS] Mock mode DENIED - real user is not admin:", effectiveRealEmail);
        }
      } catch (e) {
        if (!cancelled) {
          console.error("[TSS] Mock mode check failed:", e);
          setMockModeState("forbidden");
          setMockUser(null);
        }
      }
    };

    void validateAccess();
    return () => {
      cancelled = true;
    };
  }, [requestedMockEmail, realUserEmail, isSiteAdmin, mockUserService, context]);

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.ctrlKey && event.altKey && event.shiftKey && (event.key === "M" || event.key === "m")) {
        event.preventDefault();

        const checkAdminAndOpen = async (): Promise<void> => {
          try {
            const effectiveRealEmail = realUserEmail || context.pageContext.user.email || "";
            const isAdmin = await mockUserService.checkIsAdmin(effectiveRealEmail, isSiteAdmin);
            const isLocalhost = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
            const isWorkbench = window.location.pathname.indexOf("workbench.aspx") > -1;

            if (isAdmin || isLocalhost || isWorkbench) {
              setShowMockSwitcher(true);
            } else {
              console.warn("[TSS] Mock mode shortcut detected, but user is not admin.");
              alert("Bạn không có quyền quản trị để sử dụng tính năng này.");
            }
          } catch (e) {
            console.error("[TSS] Error validating admin for shortcut:", e);
          }
        };

        void checkAdminAndOpen();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [context, isSiteAdmin, mockUserService, realUserEmail]);

  const effectiveCurrentUser = mockUser || currentUser;

  const rmaRuntime = React.useMemo(
    () => createRmaRuntime(context, effectiveCurrentUser, isSharePointLive),
    [context, effectiveCurrentUser.displayName, effectiveCurrentUser.email, isSharePointLive],
  );
  const { routeElements, runtimePermissions } = useTssPageModules(
    context,
    effectiveCurrentUser,
    rmaRuntime,
  );
  const routeCatalog = routeElements.map(({ route }) => route);

  const mdmAccessService = React.useMemo(() => {
    const actionRepo = isSharePointLive
      ? new SharePointPermissionActionRepository(context)
      : new MockPermissionActionRepository();
    const setRepo = isSharePointLive
      ? new SharePointPermissionSetRepository(context)
      : new MockPermissionSetRepository();
    const assignmentRepo = isSharePointLive
      ? new SharePointPermissionAssignmentRepository(context)
      : new MockPermissionAssignmentRepository();
    const teamRepo = isSharePointLive
      ? new SharePointSupportTeamRepository(context)
      : new SupportTeamRepositoryMock();
    return new MdmAccessService(
      new AuthorizationService(actionRepo, setRepo, assignmentRepo),
      new SupportOrganizationTeamMembershipProvider(teamRepo),
    );
  }, [context, isSharePointLive]);

  const intakeAccessService = React.useMemo(() => {
    const actionRepo = isSharePointLive
      ? new SharePointPermissionActionRepository(context)
      : new MockPermissionActionRepository();
    const setRepo = isSharePointLive
      ? new SharePointPermissionSetRepository(context)
      : new MockPermissionSetRepository();
    const assignmentRepo = isSharePointLive
      ? new SharePointPermissionAssignmentRepository(context)
      : new MockPermissionAssignmentRepository();
    const teamRepo = isSharePointLive
      ? new SharePointSupportTeamRepository(context)
      : new SupportTeamRepositoryMock();
    return new IntakeAccessService(
      new AuthorizationService(actionRepo, setRepo, assignmentRepo),
      new SupportOrganizationTeamMembershipProvider(teamRepo),
    );
  }, [context, isSharePointLive]);

  const navigationAccessService = React.useMemo(() => {
    const actionRepo = isSharePointLive
      ? new SharePointPermissionActionRepository(context)
      : new MockPermissionActionRepository();
    const setRepo = isSharePointLive
      ? new SharePointPermissionSetRepository(context)
      : new MockPermissionSetRepository();
    const assignmentRepo = isSharePointLive
      ? new SharePointPermissionAssignmentRepository(context)
      : new MockPermissionAssignmentRepository();
    const teamRepo = isSharePointLive
      ? new SharePointSupportTeamRepository(context)
      : new SupportTeamRepositoryMock();
    return new NavigationAccessService(
      new AuthorizationService(actionRepo, setRepo, assignmentRepo),
      new SupportOrganizationTeamMembershipProvider(teamRepo),
    );
  }, [context, isSharePointLive]);

  const userEmail = effectiveCurrentUser.email || context.pageContext.user.email || "";

  const [spotlightOpen, setSpotlightOpen] = React.useState(false);

  React.useEffect(() => {
    if (!isSharePointLive) return undefined;
    const service = new CatalogSnapshotSyncService(context);
    const sync = (): void => {
      void service.sync().catch((error) => console.warn("[TSS Catalog Snapshot] Không thể đồng bộ catalog sang bridge.", error));
    };
    sync();
    const timer = window.setInterval(sync, 15 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [context, isSharePointLive]);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        setSpotlightOpen(true);
      }
    };
    const handleOpenSpotlight = () => setSpotlightOpen(true);

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("openSpotlight", handleOpenSpotlight);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("openSpotlight", handleOpenSpotlight);
    };
  }, []);

  return (
    <ThemeProvider theme={lightTheme}>
      <ToastProvider position="top-right" maxToasts={5}>
        <ListPreferenceProvider>
          <ErrorBoundary>
            {mockModeState === "allowed" && requestedMockEmail && mockUser && (
              <MockUserBar
                context={context}
                isSharePointLive={isSharePointLive}
                mockUserEmail={requestedMockEmail}
                mockUserDisplayName={mockUser.displayName}
              />
            )}
            {mockModeState === "forbidden" && <MockForbiddenBanner />}
            {showMockSwitcher && (
              <MockUserSwitcher
                context={context}
                isSharePointLive={isSharePointLive}
                currentMockEmail={requestedMockEmail || null}
                onDismiss={() => setShowMockSwitcher(false)}
              />
            )}
            <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
              <RmaAccessProvider service={rmaRuntime.accessService} userEmail={userEmail}>
                <MdmAccessProvider
                  service={mdmAccessService}
                  userEmail={userEmail}
                  isSiteAdminFallback={isSiteAdmin}
                >
                  <IntakeAccessProvider
                    service={intakeAccessService}
                    userEmail={userEmail}
                    isSiteAdminFallback={isSiteAdmin}
                  >
                    <AdmAccessProvider
                      service={admAccessService}
                      userEmail={userEmail}
                      isSiteAdminFallback={isSiteAdmin}
                    >
                      <NavigationAccessProvider
                        service={navigationAccessService}
                        userEmail={userEmail}
                      >
                        <DeepLinkNavigator context={context}>
                          <div
                            className={`${styles.tss} ${!!context.sdks.microsoftTeams ? styles.inTeams : ""}`}
                          >
                            <Routes>
                              {routeElements.map(({ route, element }) => (
                                <Route
                                  key={route.key}
                                  path={buildRoutePath(route)}
                                  element={
                                    <PermissionAwareLayout
                                      route={route}
                                      routes={routeCatalog}
                                      runtimePermissions={runtimePermissions}
                                    >
                                      {route.key === "admHub" ? (
                                        <AdmRouteGuard>{element}</AdmRouteGuard>
                                      ) : route.key.startsWith("intake") ? (
                                        <IntakeRouteGuard>{element}</IntakeRouteGuard>
                                      ) : element}
                                    </PermissionAwareLayout>
                                  }
                                />
                              ))}
                              <Route path="*" element={<Navigate to="/" replace />} />
                            </Routes>
                          </div>
                        </DeepLinkNavigator>
                        <SpotlightSearch
                          isOpen={spotlightOpen}
                          onClose={() => setSpotlightOpen(false)}
                        />
                      </NavigationAccessProvider>
                    </AdmAccessProvider>
                  </IntakeAccessProvider>
                </MdmAccessProvider>
              </RmaAccessProvider>
            </HashRouter>
          </ErrorBoundary>
        </ListPreferenceProvider>
      </ToastProvider>
    </ThemeProvider>
  );
};

export default Tss;
