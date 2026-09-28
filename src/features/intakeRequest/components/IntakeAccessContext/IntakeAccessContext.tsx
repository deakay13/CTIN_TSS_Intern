import * as React from 'react';
import { AccessDenied } from '@core/ui/AccessDenied';
import { PageState } from '@core/ui/page/PageState';
import { formatSupportDataAccessMessage, toSupportDataAccessMessage } from '@features/supportCore';
import {
  IntakeAccessService,
  createDeniedIntakeAccessSnapshot,
  IIntakeAccessSnapshot,
} from '../../services/IntakeAccessService';

export interface IIntakeAccessContextValue {
  isLoading: boolean;
  error?: string;
  access: IIntakeAccessSnapshot;
  reload: () => Promise<void>;
}

const deniedAccess = createDeniedIntakeAccessSnapshot();

const IntakeAccessContext = React.createContext<IIntakeAccessContextValue>({
  isLoading: true,
  access: deniedAccess,
  reload: async () => undefined,
});

export interface IIntakeAccessProviderProps {
  service: IntakeAccessService;
  userEmail: string;
  isSiteAdminFallback?: boolean;
  children?: React.ReactNode;
}

export const IntakeAccessProvider: React.FC<IIntakeAccessProviderProps> = ({
  service,
  userEmail,
  isSiteAdminFallback = false,
  children,
}) => {
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | undefined>();
  const [access, setAccess] = React.useState<IIntakeAccessSnapshot>(deniedAccess);

  const reload = React.useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setError(undefined);
    try {
      setAccess(await service.resolve(userEmail, isSiteAdminFallback));
    } catch (caughtError) {
      setAccess(deniedAccess);
      const message = toSupportDataAccessMessage(caughtError, 'Không thể tải quyền Intake.', 'Yêu cầu tiếp nhận');
      console.error('[INTAKE_ACCESS_LOAD_FAILED]', JSON.stringify({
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
    <IntakeAccessContext.Provider value={{ isLoading, error, access, reload }}>
      {children}
    </IntakeAccessContext.Provider>
  );
};

export const useIntakeAccess = (): IIntakeAccessContextValue => React.useContext(IntakeAccessContext);

export const IntakeRouteGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isLoading, error, access, reload } = useIntakeAccess();
  
  if (isLoading) {
    return <PageState kind="loading" message="Đang kiểm tra quyền truy cập Intake..." />;
  }
  if (error) {
    return (
      <PageState
        kind="error"
        message={error}
        action={{ label: "Thử lại", onClick: reload }}
      />
    );
  }

  if (!access.hasAnyAccess || !access.can('intake.read')) {
    return (
      <AccessDenied
        resourceCode="INTAKE"
        message={formatSupportDataAccessMessage("Yêu cầu tiếp nhận")}
      />
    );
  }
  
  return <>{children}</>;
};
