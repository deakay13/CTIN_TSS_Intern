import * as React from 'react';
import { AccessDenied } from '@core/ui/AccessDenied';
import {
  MdmAccessService,
  createDeniedMdmAccessSnapshot,
  IMdmAccessSnapshot,
} from '../services/MdmAccessService';
import {
  formatSupportDataAccessMessage,
  toSupportDataAccessMessage,
} from '@features/supportCore';

export interface IMdmAccessContextValue {
  isLoading: boolean;
  error?: string;
  access: IMdmAccessSnapshot;
  reload: () => Promise<void>;
}

const deniedAccess = createDeniedMdmAccessSnapshot();

const MdmAccessContext = React.createContext<IMdmAccessContextValue>({
  isLoading: true,
  access: deniedAccess,
  reload: async () => undefined,
});

export interface IMdmAccessProviderProps {
  service: MdmAccessService;
  userEmail: string;
  isSiteAdminFallback?: boolean;
  children?: React.ReactNode;
}

export const MdmAccessProvider: React.FC<IMdmAccessProviderProps> = ({
  service,
  userEmail,
  isSiteAdminFallback = false,
  children,
}) => {
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | undefined>();
  const [access, setAccess] = React.useState<IMdmAccessSnapshot>(deniedAccess);

  const reload = React.useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setError(undefined);
    try {
      setAccess(await service.resolve(userEmail, isSiteAdminFallback));
    } catch (caughtError) {
      setAccess(deniedAccess);
      const message = toSupportDataAccessMessage(caughtError, 'Không thể tải quyền MDM.', 'Danh mục hỗ trợ');
      console.error('[MDM_ACCESS_LOAD_FAILED]', JSON.stringify({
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
    <MdmAccessContext.Provider value={{ isLoading, error, access, reload }}>
      {children}
    </MdmAccessContext.Provider>
  );
};

export const useMdmAccess = (): IMdmAccessContextValue => React.useContext(MdmAccessContext);

import { MdmPermissionActionCode } from '../constants';

export const MdmRouteGuard: React.FC<{ children: React.ReactNode; actionCode?: MdmPermissionActionCode }> = ({ children, actionCode = 'mdm.read' as MdmPermissionActionCode }) => {
  const { isLoading, error, access } = useMdmAccess();

  if (isLoading) {
    return <div style={{ padding: '2rem', textAlign: 'center' }}>Đang kiểm tra quyền truy cập...</div>;
  }

  if (error || !access.hasAnyAccess || !access.can(actionCode)) {
    return <AccessDenied message={error || formatSupportDataAccessMessage("Danh mục hỗ trợ")} />;
  }

  return <>{children}</>;
};
