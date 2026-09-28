import * as React from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { AccessDenied } from "@core/ui/AccessDenied";
import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import { formatSupportDataAccessMessage } from "@features/supportCore";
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

  if (isLoading) {
    return (
      <PageLayout
        title="RMA"
        description="Theo dõi bảo hành, sửa chữa và thay thế thiết bị từ Ticket."
      >
        <PageState kind="loading" message="Đang tải dữ liệu hồ sơ RMA..." />
      </PageLayout>
    );
  }
  if (error) {
    return (
      <PageLayout
        title="RMA"
        description="Theo dõi bảo hành, sửa chữa và thay thế thiết bị từ Ticket."
      >
        <PageState kind="error" message={error} action={{ label: "Thử lại", onClick: () => void reload() }} />
      </PageLayout>
    );
  }
  if (!access?.can(RMA_PERMISSION_ACTION_CODES.read)) {
    return <AccessDenied resourceCode="RMA" message={formatSupportDataAccessMessage("RMA")} />;
  }

  const rawRmaId = searchParams.get("rmaId");
  const rawDeviceId = searchParams.get("deviceId");
  const rmaCaseId = parsePositiveId(rawRmaId);
  const deviceId = parsePositiveId(rawDeviceId);
  const backToList = (): void => navigate("/assets?section=rma");

  if (rawRmaId && !rmaCaseId) {
    return (
      <PageLayout
        title="RMA"
        description="Theo dõi bảo hành, sửa chữa và thay thế thiết bị từ Ticket."
      >
        <PageState
          kind="error"
          message="Mã hồ sơ RMA trên đường dẫn không hợp lệ."
          action={{ label: "Về danh sách RMA", onClick: backToList }}
        />
      </PageLayout>
    );
  }
  if (rawDeviceId && !deviceId) {
    return (
      <PageLayout
        title="RMA"
        description="Theo dõi bảo hành, sửa chữa và thay thế thiết bị từ Ticket."
      >
        <PageState
          kind="error"
          message="Mã thiết bị trên đường dẫn không hợp lệ."
          action={{ label: "Về danh sách RMA", onClick: backToList }}
        />
      </PageLayout>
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
