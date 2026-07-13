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
import styles from "./Srm.module.scss";
import { Layout } from "@features/layout/layout";
import { routes } from "@core/helper/routes_helper";
import { usePageFactory } from "@core/helper/pageFactory";
import { buildRoutePath } from "@core/helper/routePathHelper";
import { useTeamsDeepLink } from "@core/helper/useTeamsDeepLink";
import { SpotlightSearch, ToastProvider, ErrorBoundary } from "@core/ui";
import { useActivityLogger } from "@core/hooks/useActivityLogger";
import DepartmentRepository, { SRMRole } from "@core/repositories/DepartmentRepository";
import { ThemeProvider, createTheme } from "@fluentui/react";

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

export interface ISrmProps {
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
          deepLinkParams: {
            itemId: deepLinkParams.itemId,
            year: deepLinkParams.year,
            month: deepLinkParams.month,
            departmentCode: deepLinkParams.departmentCode,
          },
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

const Srm: React.FC<ISrmProps> = ({ context, currentUser }) => {
  const { homePage, categoriesPage, plansPage, projectsPage, reportsPage, systemSyncPage } = usePageFactory(context, currentUser);

  const routeElements = routes(currentUser, homePage, categoriesPage, plansPage, projectsPage, reportsPage, systemSyncPage);

  const [spotlightOpen, setSpotlightOpen] = React.useState(false);
  const [hiddenSidebarItems, setHiddenSidebarItems] = React.useState<string[]>([]);

  React.useEffect(() => {
    // Check role to hide specific sidebar items dynamically
    const deptRepo = new DepartmentRepository(context);
    deptRepo.getUserSRMRole(currentUser.email)
      .then((role) => {
        if (role === SRMRole.Employee) {
          setHiddenSidebarItems(["categories", "systemSync"]); // Employee: ẩn Danh mục & Import Hub, thấy Kế hoạch
        } else if (role === SRMRole.UnitManager) {
          setHiddenSidebarItems(["systemSync"]); // UnitManager: ẩn Import Hub, thấy Danh mục & Kế hoạch
        } else {
          setHiddenSidebarItems([]); // Manager: thấy toàn bộ
        }
      })
      .catch(console.error);
  }, [context, currentUser.email]);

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
              <DeepLinkNavigator context={context}>
                <div
                  className={`${styles.srm} ${!!context.sdks.microsoftTeams ? styles.inTeams : ""}`}
                >
                  <Routes>
                    {routeElements.map(({ route, element }) => (
                      <Route
                        key={route.key}
                        path={buildRoutePath(route)}
                        element={
                          <Layout route={route} hiddenSidebarItems={hiddenSidebarItems}>
                            {element}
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
            </HashRouter>
          </ErrorBoundary>
        </ListPreferenceProvider>
      </ToastProvider>
    </ThemeProvider>
  );
};

export default Srm;
