import * as React from "react";
import { useLocation } from "react-router-dom";
import { activityLogger } from "@core/services/ActivityLogger";

export function useActivityLogger(): void {
  const location = useLocation();
  const prevPathRef = React.useRef(location.pathname + location.search);

  React.useEffect(() => {
    activityLogger.install();
  }, []);

  React.useEffect(() => {
    const currentPath = location.pathname + location.search;
    activityLogger.logNavigation(prevPathRef.current, currentPath);
    prevPathRef.current = currentPath;
  }, [location.pathname, location.search]);
}
