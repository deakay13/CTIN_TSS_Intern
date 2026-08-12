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
    (CatalogLookupRepository as jest.Mock).mockImplementation(() => ({
      getCustomerOptions: jest.fn().mockResolvedValue([{ value: "CUST1", label: "Customer 1", id: "CUST1" }]),
      getProjectOptions: jest.fn().mockResolvedValue([{ value: "PROJ1", label: "Project 1", id: "PROJ1" }]),
      getAssetOptions: jest.fn().mockResolvedValue([{ value: "ASSET1", label: "Asset 1" }]),
    }));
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
    const { getResult } = await renderHook(useIntakeEditForm, {
      isOpen: true,
      onClose: mockOnClose,
      onUpdate: mockOnUpdate,
      item: mockItem as any,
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
      deletedAttachmentNames: ["doc1.pdf"],
      attachments: [{ fileName: "new.png", fileUrl: "url" }],
    }));
    expect(mockOnClose).toHaveBeenCalled();
  });
});
