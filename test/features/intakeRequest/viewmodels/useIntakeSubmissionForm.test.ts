/**
 * @jest-environment jsdom
 */
import * as React from "react";
import { act } from "react-test-renderer";
import { useIntakeSubmissionForm } from "@features/intakeRequest/viewmodels/useIntakeSubmissionForm";
import { renderHook, flushPromises } from "../../../helpers/renderHook";
import CatalogLookupRepository from "@features/supportCatalog/repositories/CatalogLookupRepository";

jest.mock("@features/supportCatalog/repositories/CatalogLookupRepository");

describe("useIntakeSubmissionForm", () => {
  const mockOnSubmit = jest.fn();
  const mockOnCheckDuplicate = jest.fn();
  const mockOnClose = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (CatalogLookupRepository as jest.Mock).mockImplementation(() => ({
      getCustomerOptions: jest.fn().mockResolvedValue([{ value: "CUST1", label: "Customer 1" }]),
      getProjectOptions: jest.fn().mockResolvedValue([{ value: "PROJ1", label: "Project 1" }]),
      getProjectDeviceOptions: jest.fn().mockResolvedValue({ options: [] }),
    }));
  });

  it("should initialize default state correctly and fetch options when open", async () => {
    const { getResult } = await renderHook(useIntakeSubmissionForm, {
      isOpen: true,
      onClose: mockOnClose,
      onSubmit: mockOnSubmit,
    });

    const result = getResult();
    expect(result.source).toBe("Hotline");
    expect(result.senderName).toBe("");
    expect(result.senderEmail).toBe("");
    expect(result.customerOptions).toEqual([{ value: "CUST1", label: "Customer 1" }]);
    expect(result.projectOptions).toEqual([{ value: "PROJ1", label: "Project 1" }]);
    expect(result.assetOptions).toEqual([]);
  });

  it("loads only the selected project's device options on demand", async () => {
    const getProjectDeviceOptions = jest.fn().mockResolvedValue({
      options: [{ value: "56", label: "MTC-BTNPTT21", serial: "FOX2422PBJ8" }],
    });
    (CatalogLookupRepository as jest.Mock).mockImplementation(() => ({
      getCustomerOptions: jest.fn().mockResolvedValue([{ value: "CPT", label: "CPT", id: 12 }]),
      getProjectOptions: jest.fn().mockResolvedValue([{ value: "DA-CPT", label: "DA-CPT", id: 34 }]),
      getProjectDeviceOptions,
    }));
    const { getResult } = await renderHook(useIntakeSubmissionForm, {
      isOpen: true,
      onClose: mockOnClose,
      onSubmit: mockOnSubmit,
    });
    await flushPromises();

    await act(async () => {
      getResult().setSelectedProjectKey("DA-CPT");
    });
    await act(async () => {
      await getResult().loadProjectDeviceOptions("FOX");
    });

    expect(getProjectDeviceOptions).toHaveBeenCalledWith(34, "FOX", undefined);
    expect(getResult().assetOptions).toEqual([
      expect.objectContaining({ value: "56", serial: "FOX2422PBJ8" }),
    ]);
  });

  it("should validate required fields before submitting", async () => {
    const { getResult } = await renderHook(useIntakeSubmissionForm, {
      isOpen: true,
      onClose: mockOnClose,
      onSubmit: mockOnSubmit,
    });

    await act(async () => {
      await getResult().handleSubmit();
    });

    expect(getResult().errorMsg).toBe("Vui lòng nhập Họ tên người gửi.");

    await act(async () => {
      getResult().setSenderName("Nguyen Van A");
    });
    await act(async () => {
      await getResult().handleSubmit();
    });
    expect(getResult().errorMsg).toBe("Vui lòng nhập Email người gửi hợp lệ.");

    await act(async () => {
      getResult().setSenderEmail("invalidemail");
    });
    await act(async () => {
      await getResult().handleSubmit();
    });
    expect(getResult().errorMsg).toBe("Vui lòng nhập Email người gửi hợp lệ.");

    await act(async () => {
      getResult().setSenderEmail("a@example.com");
    });
    await act(async () => {
      await getResult().handleSubmit();
    });
    expect(getResult().errorMsg).toBe("Vui lòng nhập Tiêu đề yêu cầu.");
    
    await act(async () => {
      getResult().setSubject("Fix my pc");
    });
    await act(async () => {
      await getResult().handleSubmit();
    });
    expect(getResult().errorMsg).toBe("Vui lòng nhập Nội dung chi tiết.");
  });

  it("should submit successfully when all fields are valid", async () => {
    const { getResult } = await renderHook(useIntakeSubmissionForm, {
      isOpen: true,
      onClose: mockOnClose,
      onSubmit: mockOnSubmit,
    });

    await act(async () => {
      getResult().setSenderName("Nguyen Van A");
      getResult().setSenderEmail("a@example.com");
      getResult().setSubject("Subject");
      getResult().setContent("Content");
      getResult().setNote("Note internally");
    });
    await act(async () => {
      await getResult().handleSubmit();
    });

    expect(getResult().errorMsg).toBeUndefined();
    expect(mockOnSubmit).toHaveBeenCalledWith(expect.objectContaining({
      source: "Hotline",
      senderName: "Nguyen Van A",
      senderEmail: "a@example.com",
      subject: "Subject",
      content: "Content",
      note: "Note internally",
    }));
    expect(mockOnClose).toHaveBeenCalled();
  });

  it("should handle duplicate check flow", async () => {
    mockOnCheckDuplicate.mockResolvedValueOnce(true);

    const { getResult } = await renderHook(useIntakeSubmissionForm, {
      isOpen: true,
      onClose: mockOnClose,
      onCheckDuplicate: mockOnCheckDuplicate,
      onSubmit: mockOnSubmit,
    });

    await act(async () => {
      getResult().setSenderName("Nguyen Van A");
      getResult().setSenderEmail("a@example.com");
      getResult().setSubject("Subject");
      getResult().setContent("Content");
    });
    await act(async () => {
      await getResult().handleSubmit();
    });

    // Should prompt for duplicate confirmation
    expect(getResult().isDuplicateConfirmOpen).toBe(true);
    expect(mockOnSubmit).not.toHaveBeenCalled();

    // Confirm duplicate
    await act(async () => {
      await getResult().executeSubmit(getResult().pendingPayload!);
    });

    expect(mockOnSubmit).toHaveBeenCalled();
    expect(getResult().isDuplicateConfirmOpen).toBe(false);
  });

  it("submits selected lookup IDs separately from their display values", async () => {
    (CatalogLookupRepository as jest.Mock).mockImplementation(() => ({
      getCustomerOptions: jest.fn().mockResolvedValue([{ value: "CPT", label: "CPT", id: 12 }]),
      getProjectOptions: jest.fn().mockResolvedValue([{ value: "DA-CPT", label: "DA-CPT", id: 34 }]),
      getProjectDeviceOptions: jest.fn().mockResolvedValue({
        options: [{ value: "56", label: "MTC-BTNPTT21", serial: "FOX2422PBJ8" }],
      }),
    }));
    const { getResult } = await renderHook(useIntakeSubmissionForm, {
      isOpen: true,
      onClose: mockOnClose,
      onSubmit: mockOnSubmit,
    });
    await flushPromises();

    await act(async () => {
      getResult().setSenderName("Nguyen Van A");
      getResult().setSenderEmail("a@example.com");
      getResult().setSubject("Subject");
      getResult().setContent("Content");
      getResult().setSelectedCustomerKey("CPT");
      getResult().setSelectedProjectKey("DA-CPT");
    });
    await act(async () => {
      await getResult().loadProjectDeviceOptions("");
      getResult().handleDeviceChange("56", "FOX2422PBJ8");
    });
    await act(async () => {
      await getResult().handleSubmit();
    });

    expect(mockOnSubmit).toHaveBeenCalledWith(expect.objectContaining({
      suggestedSerial: "FOX2422PBJ8",
      suggestedCustomerRawId: 12,
      suggestedProjectRawId: 34,
      suggestedSerialRawId: 56,
    }));
  });
});
