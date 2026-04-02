import * as React from "react";
import type { ICurrentUser } from "@core/models";
import { InlineAlert } from "@core/ui/InlineAlert";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { IRouteMeta } from "@webparts/srm/routing/routes";
import { useNavigate } from "react-router-dom";
import { HomeDashboardGrid } from "../components/HomeDashboardGrid";
import { useHomePageVM } from "../viewmodels/useHomePageVM";
import { EFFORT_LIMIT } from "../constants/homeDashboard.constants";
import { HomeDashboardProvider } from "../components/HomeDashboardContext";
import styles from "./HomePage.module.scss";

export interface IHomePageProps {
  context: WebPartContext;
  currentUser: ICurrentUser;
  routes: IRouteMeta[];
}

const getGreetingMessage = (): { greeting: string; wish: string } => {
  const hour = new Date().getHours();

  if (hour >= 5 && hour < 12) {
    return {
      greeting: "Chào buổi sáng",
      wish: "Chúc bạn một ngày làm việc hiệu quả!",
    };
  }

  if (hour >= 12 && hour < 18) {
    return {
      greeting: "Chào buổi chiều",
      wish: "Chúc bạn buổi chiều làm việc năng suất!",
    };
  }

  if (hour >= 18 && hour < 22) {
    return {
      greeting: "Chào buổi tối",
      wish: "Chúc bạn buổi tối vui vẻ!",
    };
  }

  return {
    greeting: "Xin chào",
    wish: "Chúc bạn nghỉ ngơi tốt!",
  };
};

export const HomePage: React.FC<IHomePageProps> = ({ context, currentUser }) => {
  const displayName = currentUser?.displayName || "Bạn";
  const navigate = useNavigate();

  const vmState = useHomePageVM(context, currentUser);
  const { greeting, wish } = getGreetingMessage();

  const contextValue = React.useMemo(
    () => ({
      ...vmState,
      effortLimit: EFFORT_LIMIT,
    }),
    [vmState]
  );

  return (
    <div className={styles.homeShell}>
      <header className={styles.homeHeader}>
        <h1>
          {greeting}, {displayName}!
        </h1>
        <p>{wish}</p>
      </header>

      {vmState.error ? (
        <InlineAlert type="error" message={vmState.error} className={styles.marginBottom} />
      ) : null}

      {!vmState.error ? (
        <HomeDashboardProvider value={contextValue}>
          <HomeDashboardGrid homeVariant={vmState.homeVariant} />
        </HomeDashboardProvider>
      ) : null}
    </div>
  );
};
