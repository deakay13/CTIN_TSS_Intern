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
  summary: "Yêu cầu thứ nhất",
};

const secondContext: IIntakeEmailReplyContext = {
  intakeId: 2,
  referenceCode: "INT-0002",
  recipientEmail: "second@example.com",
  recipientName: "Nguyễn Văn B",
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

  it("locks duplicate sends after partial success and exposes its warning", async () => {
    const service = createService();
    service.send.mockResolvedValue({
      status: "sent_with_tracking_error",
      warning: "Email đã được gửi nhưng chưa cập nhật trạng thái.",
    });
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

    expect(hook.getResult().isSendLocked).toBe(true);
    expect(hook.getResult().warning).toContain("đã được gửi");
    expect(onSent).not.toHaveBeenCalled();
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
});
