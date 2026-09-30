/**
 * @jest-environment jsdom
 */
import { act } from "react-test-renderer";

import type {
  IIntakeEmailReplyContext,
  IIntakeEmailReplyRuntime,
  IIntakeEmailReplyService,
  IIntakeEmailTemplateChoiceSet,
} from "@features/intakeRequest/contracts/IIntakeEmailReply";
import { useIntakeEmailReplyVM } from
  "@features/intakeRequest/viewmodels/useIntakeEmailReplyVM";
import { flushPromises, renderHook } from "../../../helpers/renderHook";

const firstContext: IIntakeEmailReplyContext = {
  intakeId: 1,
  referenceCode: "INT-0001",
  recipientEmail: "first@example.com",
  recipientName: "Nguyễn Văn A",
  sourceToRecipients: ["original-to@example.com"],
  sourceCcRecipients: ["support@example.com"],
  summary: "Yêu cầu thứ nhất",
};

const secondContext: IIntakeEmailReplyContext = {
  intakeId: 2,
  referenceCode: "INT-0002",
  recipientEmail: "second@example.com",
  recipientName: "Nguyễn Văn B",
  sourceToRecipients: [],
  sourceCcRecipients: [],
  summary: "Yêu cầu thứ hai",
};

const choices: IIntakeEmailTemplateChoiceSet = {
  choices: [
    {
      key: "customer-template",
      name: "Mẫu khách hàng",
      scopeLabel: "Khách hàng: CUST-01",
      subject: "Đã tiếp nhận INT-0001",
      body: "Kính gửi Nguyễn Văn A",
    },
    {
      key: "default-template",
      name: "Mẫu mặc định",
      scopeLabel: "Mặc định",
      subject: "Xác nhận INT-0001",
      body: "Nội dung mặc định",
    },
  ],
  recommendedKey: "customer-template",
  systemCcRecipient: "flow.erp@ctin.vn",
};

const createRuntime = (
  service: jest.Mocked<IIntakeEmailReplyService>,
): IIntakeEmailReplyRuntime => ({
  status: "ready",
  service,
  retry: jest.fn(),
});

const createService = (): jest.Mocked<IIntakeEmailReplyService> => ({
  prepare: jest.fn().mockResolvedValue(choices),
  send: jest.fn().mockResolvedValue({ status: "sent" }),
});

describe("useIntakeEmailReplyVM", () => {
  it("auto-selects the recommended template and fills editable content", async () => {
    const service = createService();
    const hook = await renderHook(
      (props: { context: IIntakeEmailReplyContext }) => useIntakeEmailReplyVM({
        isOpen: true,
        context: props.context,
        runtime: createRuntime(service),
      }),
      { context: firstContext },
    );

    expect(hook.getResult().selectedTemplateKey).toBe("customer-template");
    expect(hook.getResult().subject).toBe("Đã tiếp nhận INT-0001");
    expect(hook.getResult().body).toBe("Kính gửi Nguyễn Văn A");
    expect(hook.getResult().recipientEmail).toBe("first@example.com");
    expect(hook.getResult().requiredCcRecipients).toBe(
      "flow.erp@ctin.vn",
    );
    expect(hook.getResult().additionalCcRecipients).toBe(
      "original-to@example.com; support@example.com",
    );
    expect(hook.getResult().ccRecipients).toBe(
      "original-to@example.com; support@example.com; flow.erp@ctin.vn",
    );
    expect(hook.getResult().ccWarning).toBeUndefined();
    hook.unmount();
  });

  it("keeps the customer sender visible when it was included in the original Cc", async () => {
    const service = createService();
    const hook = await renderHook(
      () => useIntakeEmailReplyVM({
        isOpen: true,
        context: {
          ...firstContext,
          sourceCcRecipients: ["first@example.com", "support@example.com"],
        },
        runtime: createRuntime(service),
      }),
      {},
    );

    expect(hook.getResult().additionalCcRecipients).toBe(
      "original-to@example.com; first@example.com; support@example.com",
    );
    expect(hook.getResult().ccRecipients).toBe(
      "original-to@example.com; support@example.com; flow.erp@ctin.vn",
    );
    hook.unmount();
  });

  it("allows manual template selection and preserves subsequent edits", async () => {
    const service = createService();
    const runtime = createRuntime(service);
    const hook = await renderHook(
      () => useIntakeEmailReplyVM({ isOpen: true, context: firstContext, runtime }),
      {},
    );

    act(() => {
      hook.getResult().selectTemplate("default-template");
      hook.getResult().setSubject("Tiêu đề đã chỉnh");
      hook.getResult().setBody("Nội dung đã chỉnh");
    });

    expect(hook.getResult().selectedTemplateKey).toBe("default-template");
    expect(hook.getResult().subject).toBe("Tiêu đề đã chỉnh");
    expect(hook.getResult().body).toBe("Nội dung đã chỉnh");
    expect(service.prepare).toHaveBeenCalledTimes(1);
    hook.unmount();
  });

  it("allows additional CC recipients while preserving the original and system CC", async () => {
    const service = createService();
    const hook = await renderHook(
      () => useIntakeEmailReplyVM({
        isOpen: true,
        context: firstContext,
        runtime: createRuntime(service),
      }),
      {},
    );

    act(() => hook.getResult().setAdditionalCcRecipients(
      "original-to@example.com; support@example.com; copied@example.com",
    ));

    expect(hook.getResult().additionalCcRecipients).toBe(
      "original-to@example.com; support@example.com; copied@example.com",
    );
    expect(hook.getResult().ccRecipients).toBe(
      "original-to@example.com; support@example.com; copied@example.com; flow.erp@ctin.vn",
    );

    await act(async () => {
      await hook.getResult().send();
    });

    expect(service.send).toHaveBeenCalledWith(expect.objectContaining({
      context: expect.objectContaining({
        sourceToRecipients: ["original-to@example.com"],
        sourceCcRecipients: ["support@example.com"],
      }),
      additionalCcRecipients: [
        "original-to@example.com",
        "support@example.com",
        "copied@example.com",
      ],
    }));
    hook.unmount();
  });

  it("removes an original recipient from the outgoing CC when the user deletes it", async () => {
    const service = createService();
    const hook = await renderHook(
      () => useIntakeEmailReplyVM({
        isOpen: true,
        context: firstContext,
        runtime: createRuntime(service),
      }),
      {},
    );

    act(() => hook.getResult().setAdditionalCcRecipients("support@example.com"));

    expect(hook.getResult().ccRecipients).toBe(
      "support@example.com; flow.erp@ctin.vn",
    );

    await act(async () => {
      await hook.getResult().send();
    });

    expect(service.send).toHaveBeenCalledWith(expect.objectContaining({
      additionalCcRecipients: ["support@example.com"],
    }));
    hook.unmount();
  });

  it("blocks sending when an added CC recipient is invalid", async () => {
    const service = createService();
    const hook = await renderHook(
      () => useIntakeEmailReplyVM({
        isOpen: true,
        context: firstContext,
        runtime: createRuntime(service),
      }),
      {},
    );

    act(() => hook.getResult().setAdditionalCcRecipients("invalid-address"));

    expect(hook.getResult().ccError).toBe("Danh sách CC không hợp lệ. Vui lòng kiểm tra lại.");
    expect(hook.getResult().canSend).toBe(false);
    hook.unmount();
  });

  it("does not allow a stale preparation response to overwrite a newer target", async () => {
    let resolveFirst!: (value: IIntakeEmailTemplateChoiceSet) => void;
    const firstPromise = new Promise<IIntakeEmailTemplateChoiceSet>((resolve) => {
      resolveFirst = resolve;
    });
    const secondChoices: IIntakeEmailTemplateChoiceSet = {
      choices: [{
        key: "second-template",
        name: "Mẫu thứ hai",
        scopeLabel: "Mặc định",
        subject: "Đã tiếp nhận INT-0002",
        body: "Kính gửi Nguyễn Văn B",
      }],
      recommendedKey: "second-template",
    };
    const service = createService();
    service.prepare.mockImplementation((context) =>
      context.intakeId === 1 ? firstPromise : Promise.resolve(secondChoices));
    const runtime = createRuntime(service);
    const hook = await renderHook(
      (props: { context: IIntakeEmailReplyContext }) => useIntakeEmailReplyVM({
        isOpen: true,
        context: props.context,
        runtime,
      }),
      { context: firstContext },
    );

    await hook.rerender({ context: secondContext });
    expect(hook.getResult().selectedTemplateKey).toBe("second-template");

    await act(async () => {
      resolveFirst(choices);
      await flushPromises();
    });

    expect(hook.getResult().selectedTemplateKey).toBe("second-template");
    expect(hook.getResult().subject).toBe("Đã tiếp nhận INT-0002");
    hook.unmount();
  });

  it("requires manual selection for an ambiguous choice set", async () => {
    const service = createService();
    service.prepare.mockResolvedValue({
      ...choices,
      recommendedKey: undefined,
      warning: "Có nhiều mẫu cùng độ ưu tiên. Vui lòng chọn một mẫu.",
    });
    const hook = await renderHook(
      () => useIntakeEmailReplyVM({
        isOpen: true,
        context: firstContext,
        runtime: createRuntime(service),
      }),
      {},
    );

    expect(hook.getResult().selectedTemplateKey).toBeUndefined();
    expect(hook.getResult().warning).toContain("Vui lòng chọn");
    expect(hook.getResult().canSend).toBe(false);
    hook.unmount();
  });

  it("blocks concurrent sends before React updates the sending state", async () => {
    let resolveSend!: (value: { status: "sent" }) => void;
    const service = createService();
    service.send.mockReturnValue(new Promise((resolve) => {
      resolveSend = resolve;
    }));
    const hook = await renderHook(
      () => useIntakeEmailReplyVM({
        isOpen: true,
        context: firstContext,
        runtime: createRuntime(service),
      }),
      {},
    );

    let firstSend!: Promise<void>;
    let duplicateSend!: Promise<void>;
    act(() => {
      firstSend = hook.getResult().send();
      duplicateSend = hook.getResult().send();
    });

    expect(service.send).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveSend({ status: "sent" });
      await Promise.all([firstSend, duplicateSend]);
    });
    hook.unmount();
  });

  it("locks duplicate sends after partial success and exposes its warning", async () => {
    const service = createService();
    service.send.mockResolvedValue({
      status: "sent_with_tracking_error",
      warning: "Email đã được gửi nhưng chưa cập nhật trạng thái.",
    });
    const onSent = jest.fn();
    const onSendWarning = jest.fn();
    const hook = await renderHook(
      () => useIntakeEmailReplyVM({
        isOpen: true,
        context: firstContext,
        runtime: createRuntime(service),
        onSent,
        onSendWarning,
      }),
      {},
    );

    await act(async () => {
      await hook.getResult().send();
    });

    expect(hook.getResult().isSendLocked).toBe(true);
    expect(hook.getResult().warning).toContain("đã được gửi");
    expect(onSent).not.toHaveBeenCalled();
    expect(onSendWarning).toHaveBeenCalledWith(
      "Email đã được gửi nhưng chưa cập nhật trạng thái.",
    );
    await act(async () => {
      await hook.getResult().send();
    });
    expect(service.send).toHaveBeenCalledTimes(1);
    hook.unmount();
  });

  it("notifies the caller after email and tracking both succeed", async () => {
    const service = createService();
    const onSent = jest.fn();
    const hook = await renderHook(
      () => useIntakeEmailReplyVM({
        isOpen: true,
        context: firstContext,
        runtime: createRuntime(service),
        onSent,
      }),
      {},
    );

    await act(async () => {
      await hook.getResult().send();
    });

    expect(onSent).toHaveBeenCalledTimes(1);
    hook.unmount();
  });

  it("notifies the caller with the send error message", async () => {
    const service = createService();
    service.send.mockRejectedValue(new Error("Dịch vụ gửi email không phản hồi."));
    const onSendFailed = jest.fn();
    const hook = await renderHook(
      () => useIntakeEmailReplyVM({
        isOpen: true,
        context: firstContext,
        runtime: createRuntime(service),
        onSendFailed,
      }),
      {},
    );

    await act(async () => {
      await hook.getResult().send();
    });

    expect(hook.getResult().error).toBe("Dịch vụ gửi email không phản hồi.");
    expect(onSendFailed).toHaveBeenCalledWith("Dịch vụ gửi email không phản hồi.");

    service.send.mockResolvedValue({ status: "sent" });
    await act(async () => {
      await hook.getResult().send();
    });
    expect(service.send).toHaveBeenCalledTimes(2);
    hook.unmount();
  });

  it("delegates retry to a failed runtime", async () => {
    const retry = jest.fn();
    const runtime: IIntakeEmailReplyRuntime = {
      status: "error",
      error: "Không thể kết nối FRM.",
      retry,
    };
    const hook = await renderHook(
      () => useIntakeEmailReplyVM({ isOpen: true, context: firstContext, runtime }),
      {},
    );

    act(() => hook.getResult().retry());

    expect(hook.getResult().error).toBe("Không thể kết nối FRM.");
    expect(hook.getResult().canRetry).toBe(true);
    expect(retry).toHaveBeenCalledTimes(1);
    hook.unmount();
  });

  it("warns when the original To/CC was not captured but still adds the system CC", async () => {
    const service = createService();
    const hook = await renderHook(
      () => useIntakeEmailReplyVM({
        isOpen: true,
        context: {
          ...firstContext,
          sourceToRecipients: undefined,
          sourceCcRecipients: undefined,
        },
        runtime: createRuntime(service),
      }),
      {},
    );

    expect(hook.getResult().ccRecipients).toBe("flow.erp@ctin.vn");
    expect(hook.getResult().ccWarning).toContain("chưa lưu hoặc chưa đọc được To/Cc gốc");
    hook.unmount();
  });

  it("uses source To/CC returned while preparing an auto-opened Ticket reply", async () => {
    const service = createService();
    service.prepare.mockResolvedValue({
      ...choices,
      sourceToRecipients: ["original-to@example.com"],
      sourceCcRecipients: ["original-copy@example.com"],
    });
    const hook = await renderHook(
      () => useIntakeEmailReplyVM({
        isOpen: true,
        context: {
          ...firstContext,
          sourceToRecipients: undefined,
          sourceCcRecipients: undefined,
        },
        runtime: createRuntime(service),
      }),
      {},
    );

    expect(hook.getResult().ccRecipients).toBe(
      "original-to@example.com; original-copy@example.com; flow.erp@ctin.vn",
    );

    await act(async () => {
      await hook.getResult().send();
    });
    expect(service.send).toHaveBeenCalledWith(expect.objectContaining({
      context: expect.objectContaining({
        sourceToRecipients: ["original-to@example.com"],
        sourceCcRecipients: ["original-copy@example.com"],
      }),
    }));
    hook.unmount();
  });
});
