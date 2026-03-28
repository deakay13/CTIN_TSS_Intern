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
import { SpotlightSearch, ToastProvider, FeedbackButton } from "@core/ui";
import { useActivityLogger } from "@core/hooks/useActivityLogger";

export interface ISrmProps {
  context: WebPartContext;
  currentUser: ICurrentUser;
}

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message?: string }
> {
  public constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  public static getDerivedStateFromError(error: Error): {
    hasError: boolean;
    message: string;
  } {
    return { hasError: true, message: error.message };
  }

  public componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error("Srm ErrorBoundary caught error", error, errorInfo);
  }

  public render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div
          style={{
            padding: "24px",
            color: "#b91c1c",
            background: "#fee2e2",
            borderRadius: 12,
          }}
        >
          <h2>Đã xảy ra lỗi khi tải Srm</h2>
          <p>{this.state.message}</p>
        </div>
      );
    }
    return this.props.children;
  }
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
          height: "100vh",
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
  const { assignProjectCodePage, categoriesPage, projectsPage, reportsPage } = usePageFactory(context, currentUser);

  const routeElements = routes(currentUser, assignProjectCodePage, categoriesPage, projectsPage, reportsPage);

  const [spotlightOpen, setSpotlightOpen] = React.useState(false);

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
    <ToastProvider position="top-right" maxToasts={5}>
      <ListPreferenceProvider>
        <ErrorBoundary>
          <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <DeepLinkNavigator context={context}>
              <div
                className={`${styles.srm} ${!!context.sdks.microsoftTeams ? (styles as any).inTeams : ""}`}
              >
                <Routes>
                  {routeElements.map(({ route, element }) => (
                    <Route
                      key={route.key}
                      path={buildRoutePath(route)}
                      element={
                        <Layout route={route}>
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
            <FeedbackButton context={context} />
          </HashRouter>
        </ErrorBoundary>
      </ListPreferenceProvider>
    </ToastProvider>
  );
};

export default Srm;
