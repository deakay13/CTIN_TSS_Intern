import * as React from 'react';
import {
  AdmAccessService,
  createDeniedAdmAccessSnapshot,
  IAdmAccessSnapshot,
} from '../services/AdmAccessService';

export interface IAdmAccessContextValue {
  isLoading: boolean;
  error?: string;
  access: IAdmAccessSnapshot;
  reload: () => Promise<void>;
}

const deniedAccess = createDeniedAdmAccessSnapshot();

const AdmAccessContext = React.createContext<IAdmAccessContextValue>({
  isLoading: true,
  access: deniedAccess,
  reload: async () => undefined,
});

export interface IAdmAccessProviderProps {
  service: AdmAccessService;
  userEmail: string;
  isSiteAdminFallback?: boolean;
  children?: React.ReactNode;
}

export const AdmAccessProvider: React.FC<IAdmAccessProviderProps> = ({
  service,
  userEmail,
  isSiteAdminFallback = false,
  children,
}) => {
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | undefined>();
  const [access, setAccess] = React.useState<IAdmAccessSnapshot>(deniedAccess);

  const reload = React.useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setError(undefined);
    try {
      const resolvedAccess = await service.resolve(userEmail, isSiteAdminFallback);
      setAccess(resolvedAccess);
      console.info("[ADM_ACCESS_RESOLVED]", JSON.stringify({
        event: "ADM_ACCESS_RESOLVED",
        timestamp: new Date().toISOString(),
        isSiteAdminFallback,
        hasAnyAccess: resolvedAccess.hasAnyAccess,
        canManageRoles: resolvedAccess.canManageRoles,
        canPreviewPermissions: resolvedAccess.canPreviewPermissions,
      }));
    } catch (caughtError) {
      setAccess(deniedAccess);
      const message = caughtError instanceof Error ? caughtError.message : 'Không thể tải quyền ADM.';
      console.error('[ADM_ACCESS_LOAD_FAILED]', JSON.stringify({
        timestamp: new Date().toISOString(),
        userEmail: userEmail.trim().toLowerCase(),
        message,
      }));
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, [isSiteAdminFallback, service, userEmail]);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  return (
    <AdmAccessContext.Provider value={{ isLoading, error, access, reload }}>
      {children}
    </AdmAccessContext.Provider>
  );
};

export const useAdmAccess = (): IAdmAccessContextValue => React.useContext(AdmAccessContext);
