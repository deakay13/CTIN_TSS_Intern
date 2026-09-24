import type { IRmaAuthorizationPort, IRmaMdmPort, IRmaTicketPort, IRmaVendorCommunicationPort } from "./IRmaIntegrationPorts";
import type { IRmaAttachmentRepository, IRmaCaseRepository, IRmaEventRepository } from "./IRmaRepositories";
import type { IRmaActor } from "../domain/RmaCommands";
import type { RmaAccessService } from "../access/RmaAccessService";
import type { RmaCaseService } from "../services/RmaCaseService";
import type { RmaBulkCreateService } from "../services/RmaBulkCreateService";
import type { RmaBulkSubmitService } from "../services/RmaBulkSubmitService";
import type { RmaReplacementCoordinator } from "../services/RmaReplacementCoordinator";
import type { RmaWorkflowService } from "../services/RmaWorkflowService";

export interface IRmaRuntime {
  readonly actor: IRmaActor;
  readonly cases: IRmaCaseRepository;
  readonly events: IRmaEventRepository;
  readonly attachments: IRmaAttachmentRepository;
  readonly tickets: IRmaTicketPort;
  readonly mdm: IRmaMdmPort;
  readonly authorization: IRmaAuthorizationPort;
  readonly communication: IRmaVendorCommunicationPort;
  readonly accessService: RmaAccessService;
  readonly caseService: RmaCaseService;
  readonly bulkCreateService: RmaBulkCreateService;
  readonly bulkSubmitService: RmaBulkSubmitService;
  readonly workflowService: RmaWorkflowService;
  readonly replacementCoordinator: RmaReplacementCoordinator;
  readonly subscribeMdmChanges?: (listener: (projectId?: number) => void) => () => void;
  readonly getOperationWarnings?: (rmaCaseId: number) => readonly string[];
}

