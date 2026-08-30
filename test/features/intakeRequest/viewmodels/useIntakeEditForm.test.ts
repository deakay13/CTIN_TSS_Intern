/**
 * @jest-environment jsdom
 */
import * as React from "react";
import { act } from "react-test-renderer";
import { useIntakeEditForm } from "@features/intakeRequest/viewmodels/useIntakeEditForm";
import { renderHook, flushPromises } from "../../../helpers/renderHook";
import CatalogLookupRepository from "@features/supportCatalog/repositories/CatalogLookupRepository";

jest.mock("@features/supportCatalog/repositories/CatalogLookupRepository");

describe("useIntakeEditForm", () => {
  const mockOnUpdate = jest.fn();
  const mockOnClose = jest.fn();
  let getAssetOptions: jest.Mock;
  let getProjectDeviceOptions: jest.Mock;

  const mockItem = {
    id: 1,
    source: "Portal",
    senderName: "Old Name",
    senderEmail: "old@example.com",
    senderPhone: "0123456789",
    suggestedSerial: "SN123",
    subject: "Old Subject",
    content: "Old Content",
    note: "Old Note",
    suggestedCustomerId: "CUST1",
    attachments: [
      { fileName: "doc1.pdf", fileUrl: "url1" }
    ]
  };

  beforeEach(() => {
    jest.clearAllMocks();
    getAssetOptions = jest.fn().mockResolvedValue([{ value: "ASSET1", label: "Asset 1" }]);
    getProjectDeviceOptions = jest.fn().mockResolvedValue({ options: [] });
    (CatalogLookupRepository as jest.Mock).mockImplementation(() => ({
      getCustomerOptions: jest.fn().mockResolvedValue([
        { value: "CUST1", label: "Customer 1", code: "CUST1", name: "Customer 1", id: 12 },
        { value: "CUST2", label: "Customer 2", code: "CUST2", name: "Customer 2", id: 13 },
      ]),
      getProjectOptions: jest.fn().mockResolvedValue([
        { value: "PROJ1", label: "Project 1", id: 34, customerId: 12 },
        { value: "PROJ2", label: "Project 2", id: 35, customerId: 13 },
      ]),
      getAssetOptions,
      getProjectDeviceOptions,
    }));
  });

  it("filters projects by the selected customer", async () => {
    const { getResult } = await renderHook(useIntakeEditForm, {
      isOpen: true,
      onClose: mockOnClose,
      onUpdate: mockOnUpdate,
      item: mockItem as any,
    });
    await flushPromises();

    expect(getResult().projectOptions).toEqual([
      expect.objectContaining({ value: "PROJ1", customerId: 12 }),
    ]);

    await act(async () => {
      getResult().setSelectedCustomerKey("CUST2");
    });

    expect(getResult().selectedProjectKey).toBe("");
    expect(getResult().projectOptions).toEqual([
      expect.objectContaining({ value: "PROJ2", customerId: 13 }),
    ]);
  });

  it("resolves display-formatted lookup values from the saved raw lookup IDs", async () => {
    const { getResult } = await renderHook(useIntakeEditForm, {
      isOpen: true,
      onClose: mockOnClose,
      onUpdate: mockOnUpdate,
      item: {
        ...mockItem,
        suggestedCustomerId: "CUST1 - Customer 1",
        suggestedCustomerRawId: 12,
        suggestedProjectId: "PROJ1 - Project 1",
        suggestedProjectRawId: 34,
      } as any,
    });
    await flushPromises();

    expect(getResult().selectedCustomerKey).toBe("CUST1");
    expect(getResult().selectedProjectKey).toBe("PROJ1");
    expect(getResult().projectOptions).toEqual([
      expect.objectContaining({ value: "PROJ1", customerId: 12 }),
    ]);
  });

  it("loads only the selected project's device options on demand", async () => {
    getProjectDeviceOptions.mockResolvedValue({
      options: [{ value: "56", label: "MTC-BTNPTT21", serial: "FOX2422PBJ8" }],
    });
    const { getResult } = await renderHook(useIntakeEditForm, {
      isOpen: true,
      onClose: mockOnClose,
      onUpdate: mockOnUpdate,
      item: mockItem as any,
    });
    await flushPromises();

    await act(async () => {
      getResult().setSelectedProjectKey("PROJ1");
    });
    await act(async () => {
      await getResult().loadProjectDeviceOptions("FOX");
    });

    expect(getAssetOptions).not.toHaveBeenCalled();
    expect(getProjectDeviceOptions).toHaveBeenCalledWith(34, "FOX", undefined);
    expect(getResult().assetOptions).toEqual([
      expect.objectContaining({ value: "56", serial: "FOX2422PBJ8" }),
    ]);
  });

  it("should map item data correctly to state", async () => {
    const { getResult } = await renderHook(useIntakeEditForm, {
      isOpen: true,
      onClose: mockOnClose,
      onUpdate: mockOnUpdate,
      item: mockItem as any,
    });

    const result = getResult();
    expect(result.source).toBe("Portal");
    expect(result.senderName).toBe("Old Name");
    expect(result.senderEmail).toBe("old@example.com");
    expect(result.subject).toBe("Old Subject");
    expect(result.content).toBe("Old Content");
    expect(result.note).toBe("Old Note");
    expect(result.selectedCustomerKey).toBe("CUST1");
    expect(result.existingAttachments.length).toBe(1);
    expect(result.existingAttachments[0].fileName).toBe("doc1.pdf");
  });

  it("should validate required fields before updating", async () => {
    const { getResult } = await renderHook(useIntakeEditForm, {
      isOpen: true,
      onClose: mockOnClose,
      onUpdate: mockOnUpdate,
      item: mockItem as any,
    });

    await act(async () => {
      getResult().setSenderName("");
    });
    await act(async () => {
      await getResult().handleSubmit();
    });
    expect(getResult().errorMsg).toBe("Vui lòng nhập Họ tên người gửi.");

    await act(async () => {
      getResult().setSenderName("Valid Name");
      getResult().setSenderEmail("");
    });
    await act(async () => {
      await getResult().handleSubmit();
    });
    expect(getResult().errorMsg).toBe("Vui lòng nhập Email người gửi hợp lệ.");
  });

  it("should submit successfully and include deleted and new attachments", async () => {
    const infoSpy = jest.spyOn(console, "info").mockImplementation(() => undefined);
    getProjectDeviceOptions.mockResolvedValue({
      options: [{ value: "56", label: "MTC-BTNPTT21", serial: "FOX2422PBJ8" }],
    });
    const { getResult } = await renderHook(useIntakeEditForm, {
      isOpen: true,
      onClose: mockOnClose,
      onUpdate: mockOnUpdate,
      item: mockItem as any,
    });
    await flushPromises();
    await act(async () => {
      getResult().setSelectedProjectKey("PROJ1");
    });
    await act(async () => {
      await getResult().loadProjectDeviceOptions("");
    });
    await act(async () => {
      getResult().setSelectedDeviceKey("56");
      getResult().setSerial("FOX2422PBJ8");
    });

    await act(async () => {
      getResult().setDeletedAttachmentNames(["doc1.pdf"]);
      getResult().setNewAttachments([{ fileName: "new.png", fileUrl: "url" }]);
    });
    await act(async () => {
      await getResult().handleSubmit();
    });

    expect(getResult().errorMsg).toBeUndefined();
    expect(mockOnUpdate).toHaveBeenCalledWith(expect.objectContaining({
      intakeId: 1,
      senderName: "Old Name",
      senderEmail: "old@example.com",
      suggestedCustomerRawId: 12,
      suggestedProjectRawId: 34,
      suggestedSerialRawId: 56,
      deletedAttachmentNames: ["doc1.pdf"],
      attachments: [{ fileName: "new.png", fileUrl: "url" }],
    }));
    expect(mockOnClose).toHaveBeenCalled();
    const logEntries = infoSpy.mock.calls.map(([message]) => JSON.parse(String(message)));
    expect(logEntries).toEqual(expect.arrayContaining([
      expect.objectContaining({
        event: "TSS_INTAKE_SUPPLEMENT_SUBMIT",
        intakeId: 1,
        serial: expect.objectContaining({ provided: true, isNumeric: false }),
      }),
      expect.objectContaining({
        event: "TSS_INTAKE_SUPPLEMENT_SUBMIT_SUCCEEDED",
        intakeId: 1,
      }),
    ]));
    infoSpy.mockRestore();
  });
});
