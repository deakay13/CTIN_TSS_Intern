import {
  RMA_CASE_EXPAND,
  RMA_CASE_SELECT,
} from "@features/rma/repositories/sharepoint/RmaSharePointFields";
import { mapRmaCase } from "@features/rma/repositories/sharepoint/RmaSharePointMapper";
import {
  serializeRmaCaseCreate,
  serializeRmaCasePatch,
} from "@features/rma/repositories/sharepoint/RmaSharePointSerializer";

const row = {
  Id: 31,
  Title: "RMA-20260828-B8C3B732",
  TicketId: { Id: 42, TicketCode: "TSS-0042" },
  CustomerId: { Id: 2, CustomerCode: "CUS-02", CustomerName: "Khách hàng A" },
  ProjectId: { Id: 3, ProjectCode: "PRJ-03", ProjectName: "Dự án A" },
  OldDeviceId: { Id: 501, DeviceCode: "DEV-501", DeviceName: "Cisco Router" },
  OldSerialSnapshot: "OLD-01",
  OwnerId: { Id: 17, FullName: "Nguyễn Văn A", Title: "Nguyen Van A" },
  VendorId: { Id: 7, VendorID: "VEN-07", VendorName: "Cisco" },
  RmaCreatedAt: "2026-09-11T12:00:00Z",
  OutcomeType: "Pending",
  Status: "Draft",
  ActiveDeviceKey: "DEVICE:501",
  OpenOperationKey: "b8c3b732-e93b-4b06-9f6a-92db150c02c5",
  ConsistencyState: "Consistent",
  Modified: "2026-09-11T09:00:00Z",
  "@odata.etag": 'W/"3"',
};

describe("RMA SharePoint mapping", () => {
  test("selects and expands every lookup child explicitly", () => {
    expect(RMA_CASE_SELECT).toEqual(expect.arrayContaining([
      "TicketId/Id", "TicketId/TicketCode",
      "CustomerId/Id", "CustomerId/CustomerCode",
      "ProjectId/Id", "ProjectId/ProjectCode",
      "OldDeviceId/Id", "OldDeviceId/DeviceCode", "OldDeviceId/DeviceName",
      "OwnerId/Id", "OwnerId/FullName", "OwnerId/Title",
      "VendorId/Id", "VendorId/VendorID", "VendorId/VendorName",
      "NewDeviceId/Id", "NewDeviceId/DeviceCode", "NewDeviceId/DeviceName",
    ]));
    expect(RMA_CASE_EXPAND).toEqual([
      "TicketId", "CustomerId", "ProjectId", "OldDeviceId", "OwnerId", "VendorId", "NewDeviceId",
    ]);
    expect(RMA_CASE_SELECT).not.toContain("ProjectId/ProjectName");
  });

  test("prefers the Vietnamese employee FullName and preserves the opaque ETag", () => {
    expect(mapRmaCase(row)).toMatchObject({
      id: 31,
      oldDeviceName: "Cisco Router",
      ownerName: "Nguyễn Văn A",
      rmaCreatedAt: "2026-09-11",
      version: 'W/"3"',
    });
    expect(mapRmaCase({ ...row, OwnerId: { Id: 17, Title: "Nguyen Van A" }, __metadata: { etag: 'W/"4"' }, "@odata.etag": undefined }))
      .toMatchObject({ ownerName: "Nguyen Van A", version: 'W/"4"' });
  });

  test("serializes lookup IDs and date-only values without expanded objects", () => {
    const payload = serializeRmaCaseCreate({
      code: "RMA-20260828-B8C3B732",
      ticketId: 42,
      customerId: 2,
      projectId: 3,
      oldDeviceId: 501,
      oldSerialSnapshot: "OLD-01",
      ownerId: 17,
      vendorId: 7,
      rmaCreatedAt: "2026-09-11",
      outcomeType: "Replacement",
      status: "Draft",
      newSerialCandidate: "NEW-01",
      newDeviceId: 777,
      activeDeviceKey: "DEVICE:501",
      openOperationKey: "b8c3b732-e93b-4b06-9f6a-92db150c02c5",
      consistencyState: "Pending",
    });

    expect(payload).toMatchObject({
      Title: "RMA-20260828-B8C3B732",
      TicketIdId: 42,
      CustomerIdId: 2,
      ProjectIdId: 3,
      OldDeviceIdId: 501,
      OwnerIdId: 17,
      VendorIdId: 7,
      NewDeviceIdId: 777,
      NewSerialCandidate: "NEW-01",
      RmaCreatedAt: "2026-09-11T12:00:00Z",
    });
    expect(payload).not.toHaveProperty("TicketId");
    expect(payload).not.toHaveProperty("OwnerId");

    expect(serializeRmaCasePatch({ newDeviceId: undefined })).toEqual({ NewDeviceIdId: null });
  });
});
