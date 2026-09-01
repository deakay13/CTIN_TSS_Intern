import * as React from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { AccessDenied } from "@core/ui/AccessDenied";
import { PageState } from "@core/ui/page/PageState";
import {
  RMA_PERMISSION_ACTION_CODES,
  RmaRoutePage,
  useRmaAccess,
  type IRmaRuntime,
} from "@features/rma";
import type { IDeviceRmaHistoryNavigation } from "@features/supportCatalog";

export interface IRmaAssetsRouteProps {
  readonly runtime: IRmaRuntime;
  readonly assetsElement?: React.ReactNode;
  readonly renderAssets?: (navigation: IDeviceRmaHistoryNavigation) => React.ReactNode;
}

const parsePositiveId = (raw: string | null): number | undefined => {
  if (!raw || !/^\d+$/.test(raw)) return undefined;
  const value = Number(raw);
  return Number.isSafeInteger(value) && value > 0 ? value : undefined;
};

export const RmaAssetsRoute: React.FC<IRmaAssetsRouteProps> = ({ runtime, assetsElement, renderAssets }) => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isLoading, error, access, reload } = useRmaAccess();

  if (searchParams.get("section") !== "rma") {
    const navigation: IDeviceRmaHistoryNavigation = {
      canView: !isLoading && access?.can(RMA_PERMISSION_ACTION_CODES.read) === true,
      open: (deviceId) => navigate(`/assets?section=rma&deviceId=${deviceId}`),
    };
    return <>{renderAssets ? renderAssets(navigation) : assetsElement}</>;
  }

  if (isLoading) return <PageState kind="loading" message="Đang kiểm tra quyền truy cập RMA..." />;
  if (error) {
    return <PageState kind="error" message={error} action={{ label: "Thử lại", onClick: () => void reload() }} />;
  }
  if (!access?.can(RMA_PERMISSION_ACTION_CODES.read)) {
    return <AccessDenied resourceCode="RMA" message="Bạn không có quyền xem hồ sơ RMA." />;
  }

  const rawRmaId = searchParams.get("rmaId");
  const rawDeviceId = searchParams.get("deviceId");
  const rmaCaseId = parsePositiveId(rawRmaId);
  const deviceId = parsePositiveId(rawDeviceId);
  const backToList = (): void => navigate("/assets?section=rma");

  if (rawRmaId && !rmaCaseId) {
    return (
      <PageState
        kind="error"
        message="Mã hồ sơ RMA trên đường dẫn không hợp lệ."
        action={{ label: "Về danh sách RMA", onClick: backToList }}
      />
    );
  }
  if (rawDeviceId && !deviceId) {
    return (
      <PageState
        kind="error"
        message="Mã thiết bị trên đường dẫn không hợp lệ."
        action={{ label: "Về danh sách RMA", onClick: backToList }}
      />
    );
  }

  return (
    <RmaRoutePage
      runtime={runtime}
      rmaCaseId={rmaCaseId}
      deviceId={deviceId}
      onNavigate={(query) => {
        const next = new URLSearchParams({ section: "rma" });
        if (query.rmaCaseId) next.set("rmaId", String(query.rmaCaseId));
        if (query.deviceId) next.set("deviceId", String(query.deviceId));
        navigate(`/assets?${next.toString()}`);
      }}
      onOpenTicket={(ticketId) => navigate(`/tickets/${ticketId}`)}
    />
  );
};
