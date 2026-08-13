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
import { Layout } from "@features/layout/layout";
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
} from "@features/supportOrganization/repositories";
import { SupportOrganizationTeamMembershipProvider } from "@features/supportOrganization/services/PermissionPreviewPrincipalProviders";
import { AdmRouteGuard } from "./routing/AdmRouteGuard";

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

const Tss: React.FC<ITssProps> = ({ context, currentUser }) => {
  const routeElements = useTssPageModules(context, currentUser);
  const routeCatalog = routeElements.map(({ route }) => route);
  const isSharePointLive = String(ENV_TSS_DATA_SOURCE).toLowerCase() === "sharepoint";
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

  const userEmail = currentUser.email || context.pageContext.user.email || "";
  const isSiteAdmin = Boolean((context.pageContext.legacyPageContext as { isSiteAdmin?: boolean }).isSiteAdmin);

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
            <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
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
                              <Layout route={route} routes={routeCatalog}>
                              {route.key === "admHub" ? (
                                <AdmAccessProvider
                                  service={admAccessService}
                                  userEmail={userEmail}
                                  isSiteAdminFallback={isSiteAdmin}
                                >
                                  <AdmRouteGuard>{element}</AdmRouteGuard>
                                </AdmAccessProvider>
                              ) : 
                               route.key.startsWith("intake") ? <IntakeRouteGuard>{element}</IntakeRouteGuard> : element}
                            </Layout>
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
                  </IntakeAccessProvider>
                </MdmAccessProvider>
            </HashRouter>
          </ErrorBoundary>
        </ListPreferenceProvider>
      </ToastProvider>
    </ThemeProvider>
  );
};

export default Tss;
