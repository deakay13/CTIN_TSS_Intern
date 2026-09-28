import * as React from "react";

import type {
  INavigationReadAccess,
  NavigationAccessService,
} from "./NavigationAccessService";
import { toSupportDataAccessMessage } from "@features/supportCore";

export interface INavigationAccessContextValue {
  readonly isLoading: boolean;
  readonly error?: string;
  readonly access?: INavigationReadAccess;
  reload(): Promise<void>;
}

const NavigationAccessContext = React.createContext<INavigationAccessContextValue | undefined>(undefined);

export const NavigationAccessProvider: React.FC<{
  readonly service: NavigationAccessService;
  readonly userEmail: string;
  readonly children: React.ReactNode;
}> = ({ service, userEmail, children }) => {
  const [state, setState] = React.useState<Omit<INavigationAccessContextValue, "reload">>({
    isLoading: true,
  });

  const reload = React.useCallback(async (): Promise<void> => {
    setState({ isLoading: true });
    try {
      setState({ isLoading: false, access: await service.resolve(userEmail) });
    } catch (caught) {
      const message = toSupportDataAccessMessage(caught, "Không thể tải quyền điều hướng.");
      setState({ isLoading: false, error: message });
    }
  }, [service, userEmail]);

  React.useEffect(() => { void reload(); }, [reload]);
  const value = React.useMemo(() => ({ ...state, reload }), [state, reload]);

  return (
    <NavigationAccessContext.Provider value={value}>
      {children}
    </NavigationAccessContext.Provider>
  );
};

export const useNavigationAccess = (): INavigationAccessContextValue => {
  const value = React.useContext(NavigationAccessContext);
  if (!value) throw new Error("useNavigationAccess must be used inside NavigationAccessProvider.");
  return value;
};
