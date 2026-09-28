export const RMA_CASE_EXPAND = [
  "TicketId",
  "CustomerId",
  "ProjectId",
  "OldDeviceId",
  "OwnerId",
  "VendorId",
  "NewDeviceId",
] as const;

export const RMA_CASE_SELECT = [
  "Id", "Title", "OldSerialSnapshot", "VendorSrNumber", "VendorRmaNumber",
  "RmaCreatedAt", "SubmittedToVendorAt", "VendorProcessingAt", "OutcomeType", "Status",
  "GoodDeviceReceivedAt", "NewSerialCandidate", "CustomerInstalledAt",
  "DefectiveDeviceReceivedAt", "DefectiveDeviceReturnedAt", "VendorRejectedAt",
  "VendorRejectedReason", "CancelledAt", "CancelledReason", "ClosedAt", "Notes",
  "ActiveDeviceKey", "OpenOperationKey", "ConsistencyState", "PendingOperationKey",
  "LastErrorCode", "Modified", "OData__UIVersionString",
  "TicketId/Id", "TicketId/TicketCode",
  "CustomerId/Id", "CustomerId/CustomerCode", "CustomerId/CustomerName",
  "ProjectId/Id", "ProjectId/ProjectCode",
  "OldDeviceId/Id", "OldDeviceId/DeviceCode", "OldDeviceId/DeviceName",
  "OwnerId/Id", "OwnerId/FullName", "OwnerId/Title", "OwnerId/Email",
  "VendorId/Id", "VendorId/VendorID", "VendorId/VendorName",
  "NewDeviceId/Id", "NewDeviceId/DeviceCode", "NewDeviceId/DeviceName",
] as const;

export const RMA_EVENT_EXPAND = ["RmaCaseId", "TicketId", "ActorId"] as const;

export const RMA_EVENT_SELECT = [
  "Id", "Title", "EventType", "StatusBefore", "StatusAfter", "ActorEmailSnapshot",
  "ActorDisplayNameSnapshot", "OccurredAt", "Reason", "ChangesJson", "EvidenceJson",
  "OperationKey", "PersistenceState", "AttemptCount", "LastErrorCode",
  "OData__UIVersionString",
  "RmaCaseId/Id", "RmaCaseId/Title",
  "TicketId/Id", "TicketId/TicketCode",
  "ActorId/Id", "ActorId/FullName", "ActorId/Title",
] as const;
