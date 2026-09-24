import * as React from "react";
import type { IRmaRuntime } from "../contracts/IRmaRuntime";
import { RmaDetailPageContent } from "../components/RmaDetailPageContent";
import { RmaListPageContent } from "../components/RmaListPageContent";

export interface IRmaRoutePageProps {
  readonly runtime: IRmaRuntime;
  readonly rmaCaseId?: number;
  readonly deviceId?: number;
  readonly onNavigate: (query: { rmaCaseId?: number; deviceId?: number }) => void;
  readonly onOpenTicket?: (ticketId: number) => void;
}

export const RmaRoutePage: React.FC<IRmaRoutePageProps> = ({ runtime, rmaCaseId, deviceId, onNavigate, onOpenTicket }) => (
  rmaCaseId
    ? <RmaDetailPageContent rmaCaseId={rmaCaseId} runtime={runtime} onOpenTicket={onOpenTicket} />
    : <RmaListPageContent actor={runtime.actor} service={runtime.caseService} bulkSubmitService={runtime.bulkSubmitService} initialDeviceId={deviceId} onOpen={(id) => onNavigate({ rmaCaseId: id, deviceId })} />
);
