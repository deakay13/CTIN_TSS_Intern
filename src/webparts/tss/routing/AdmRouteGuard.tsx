import * as React from "react";

import { AccessDenied } from "@core/ui/AccessDenied";
import { PageState } from "@core/ui/page/PageState";
import { useAdmAccess } from "@features/supportAccess/ui";
import { formatSupportDataAccessMessage } from "@features/supportCore";

export interface IAdmRouteGuardProps {
  readonly children: React.ReactNode;
}

export const AdmRouteGuard: React.FC<IAdmRouteGuardProps> = ({ children }) => {
  const { isLoading, error, access, reload } = useAdmAccess();

  if (isLoading) {
    return <PageState kind="loading" message="Đang kiểm tra quyền truy cập ADM..." />;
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

  if (!access.hasAnyAccess) {
    return (
      <AccessDenied
        resourceCode="ADM"
        message={formatSupportDataAccessMessage("Quản trị hệ thống")}
      />
    );
  }

  return <>{children}</>;
};
