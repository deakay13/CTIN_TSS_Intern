import * as React from "react";
import { toSupportDataAccessMessage } from "@features/supportCore";
import type { RmaPermissionActionCode } from "../domain/RmaPermissions";
import type { IRmaAccessSnapshot, RmaAccessService } from "./RmaAccessService";

export interface IRmaAccessContextValue {
  readonly isLoading: boolean;
  readonly error?: string;
  readonly access?: IRmaAccessSnapshot;
  reload(): Promise<void>;
}

const RmaAccessContext = React.createContext<IRmaAccessContextValue | undefined>(undefined);

export const RmaAccessProvider: React.FC<{
  service: RmaAccessService;
  userEmail: string;
  children: React.ReactNode;
}> = ({ service, userEmail, children }) => {
  const [state, setState] = React.useState<Omit<IRmaAccessContextValue, "reload">>({ isLoading: true });
  const reload = React.useCallback(async (): Promise<void> => {
    setState({ isLoading: true });
    try {
      setState({ isLoading: false, access: await service.resolve(userEmail) });
    } catch (caught) {
      const message = toSupportDataAccessMessage(caught, "Không thể tải quyền RMA.", "RMA");
      setState({ isLoading: false, error: message });
    }
  }, [service, userEmail]);

  React.useEffect(() => { void reload(); }, [reload]);
  const value = React.useMemo(() => ({ ...state, reload }), [state, reload]);
  return <RmaAccessContext.Provider value={value}>{children}</RmaAccessContext.Provider>;
};

export const useRmaAccess = (): IRmaAccessContextValue => {
  const value = React.useContext(RmaAccessContext);
  if (!value) throw new Error("useRmaAccess must be used inside RmaAccessProvider.");
  return value;
};

export const useCanRma = (action: RmaPermissionActionCode): boolean => {
  const { access } = useRmaAccess();
  return access?.can(action) === true;
};

