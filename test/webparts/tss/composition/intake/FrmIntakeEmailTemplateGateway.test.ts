import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { IIntakeEmailReplyContext } from
  "@features/intakeRequest/contracts/IIntakeEmailReply";
import type { IFrmRuntime } from
  "@features/supportRuntime/modules/frmRuntimeTypes";
import { FrmIntakeEmailTemplateGateway } from
  "../../../../../src/webparts/tss/composition/intake/FrmIntakeEmailTemplateGateway";
import { createIntakeEmailReplyRuntime } from
  "../../../../../src/webparts/tss/composition/intake/createIntakeEmailReplyRuntime";

const mockResolveContact = jest.fn().mockResolvedValue({
  name: "Trần Văn B",
  phone: "0901000000",
  found: true,
});

jest.mock(
  "../../../../../src/webparts/tss/composition/intake/SharePointIntakeEmailContactResolver",
  () => ({
    SharePointIntakeEmailContactResolver: jest.fn().mockImplementation(() => ({
      resolve: mockResolveContact,
    })),
  }),
);

const replyContext: IIntakeEmailReplyContext = {
  intakeId: 42,
  ticketId: 84,
  referenceCode: "TKT-0084",
  recipientEmail: "khachhang@example.com",
  recipientName: "Nguyễn Văn A",
  customerKey: "CUST-01",
  projectKey: "PROJ-01",
  ticketTypeKey: "Incident",
  severityCode: "SVRT-03",
  statusKey: "New",
  summary: "Không thể đăng nhập",
  issueDescription: "Ứng dụng báo sai mật khẩu",
  assigneeName: "Trần Văn B",
  assigneeEmail: "agent@ctin.vn",
  rootCause: "Sai cấu hình",
  workaround: "Đặt lại mật khẩu",
  resolution: "Đã cập nhật cấu hình",
};

const createRuntimeEmailService = () => ({
  prepareChoices: jest.fn().mockResolvedValue({
    choices: [{
      key: "EMAIL_TEMPLATE_ID::3",
      name: "Xác nhận khách hàng",
      templateType: "Acknowledgement",
      templateIdentity: {
        templateType: "Acknowledgement",
        scope: { type: "Customer", valueKey: "CUST-01" },
      },
      scope: { type: "Customer", valueKey: "CUST-01" },
      priority: 10,
      subject: "Đã tiếp nhận TKT-0084",
      body: "Kính gửi Nguyễn Văn A",
      findings: [],
    }],
    recommendedKey: "EMAIL_TEMPLATE_ID::3",
    isAmbiguous: false,
  }),
});

const createContactResolver = () => ({
  resolve: jest.fn().mockResolvedValue({
    name: "Trần Văn B",
    phone: "0901000000",
    found: true,
  }),
});

describe("FrmIntakeEmailTemplateGateway", () => {
  let consoleInfo: jest.SpyInstance;

  beforeEach(() => {
    consoleInfo = jest.spyOn(console, "info").mockImplementation();
  });

  afterEach(() => {
    consoleInfo.mockRestore();
  });

  it("requests Acknowledgement choices and maps all verified context variables", async () => {
    const runtimeEmailService = createRuntimeEmailService();
    const contactResolver = createContactResolver();
    const gateway = new FrmIntakeEmailTemplateGateway(
      runtimeEmailService as never,
      contactResolver,
    );
    const controller = new AbortController();

    const result = await gateway.prepare(replyContext, controller.signal);

    expect(runtimeEmailService.prepareChoices).toHaveBeenCalledWith(
      expect.objectContaining({
        templateType: "Acknowledgement",
        customerKey: "CUST-01",
        projectKey: "PROJ-01",
        ticketTypeKey: "Incident",
        severityCode: "SVRT-03",
        statusKey: "New",
        variables: expect.objectContaining({
          TicketNumber: "TKT-0084",
          RequesterEmail: "khachhang@example.com",
          AssigneeName: "Trần Văn B",
          AssigneeEmail: "agent@ctin.vn",
          AssigneePhone: "0901000000",
          IssueDescription: "Ứng dụng báo sai mật khẩu",
          RootCause: "Sai cấu hình",
          Resolution: "Đã cập nhật cấu hình",
        }),
      }),
      controller.signal,
    );
    expect(contactResolver.resolve).toHaveBeenCalledWith({
      email: "agent@ctin.vn",
      fallbackName: "Trần Văn B",
    }, controller.signal);
    expect(result).toEqual({
      choices: [{
        key: "EMAIL_TEMPLATE_ID::3",
        name: "Xác nhận khách hàng",
        scopeLabel: "Khách hàng: CUST-01",
        subject: "Đã tiếp nhận TKT-0084",
        body: "Kính gửi Nguyễn Văn A",
      }],
      recommendedKey: "EMAIL_TEMPLATE_ID::3",
      warning: undefined,
    });
    expect(consoleInfo).toHaveBeenCalledWith(
      "[TSS_INTAKE_EMAIL_ASSIGNEE_VARIABLES]",
      expect.stringContaining('"event": "TSS_INTAKE_EMAIL_ASSIGNEE_VARIABLES"'),
    );
    const diagnostic = JSON.parse(consoleInfo.mock.calls[0][1]);
    expect(diagnostic).toEqual(expect.objectContaining({
      ticketId: 84,
      intakeId: 42,
      context: {
        assigneeName: "Trần Văn B",
        assigneeEmail: "agent@ctin.vn",
      },
      templateVariables: {
        AssigneeName: "Trần Văn B",
        AssigneeEmail: "agent@ctin.vn",
        assigneePhonePresent: true,
      },
      diagnosis: expect.objectContaining({
        missingAssigneeName: false,
        missingAssigneePhone: false,
        assigneeNameSource: "TSS_Employees.FullName",
        assigneePhoneSource: "TSS_Employees.Phone",
      }),
    }));
  });

  it("keeps ambiguous FRM choices available for manual selection", async () => {
    const runtimeEmailService = createRuntimeEmailService();
    runtimeEmailService.prepareChoices.mockResolvedValue({
      ...(await runtimeEmailService.prepareChoices()),
      recommendedKey: undefined,
      isAmbiguous: true,
    });
    const gateway = new FrmIntakeEmailTemplateGateway(
      runtimeEmailService as never,
      createContactResolver(),
    );

    const result = await gateway.prepare(replyContext);

    expect(result.recommendedKey).toBeUndefined();
    expect(result.warning).toContain("Vui lòng chọn một mẫu");
    expect(result.choices).toHaveLength(1);
  });

  it("blocks preparation when the assigned engineer is absent from TSS_Employees", async () => {
    const runtimeEmailService = createRuntimeEmailService();
    const contactResolver = {
      resolve: jest.fn().mockResolvedValue({
        name: "Trần Văn B",
        found: false,
      }),
    };
    const gateway = new FrmIntakeEmailTemplateGateway(
      runtimeEmailService as never,
      contactResolver,
    );

    await expect(gateway.prepare(replyContext)).rejects.toThrow(
      "Kỹ sư được phân công chưa có thông tin liên hệ đầy đủ trong danh mục nhân viên.",
    );
    expect(runtimeEmailService.prepareChoices).not.toHaveBeenCalled();
  });

  it("blocks preparation when the assigned engineer has no phone number", async () => {
    const runtimeEmailService = createRuntimeEmailService();
    const contactResolver = {
      resolve: jest.fn().mockResolvedValue({
        name: "Trần Văn B",
        found: true,
      }),
    };
    const gateway = new FrmIntakeEmailTemplateGateway(
      runtimeEmailService as never,
      contactResolver,
    );

    await expect(gateway.prepare(replyContext)).rejects.toThrow(
      "Kỹ sư được phân công chưa có thông tin liên hệ đầy đủ trong danh mục nhân viên.",
    );
    expect(runtimeEmailService.prepareChoices).not.toHaveBeenCalled();
  });
});

describe("createIntakeEmailReplyRuntime", () => {
  const context = {} as WebPartContext;

  it("maps loading and error FRM states without constructing a reply service", () => {
    const retry = jest.fn();
    const loading = createIntakeEmailReplyRuntime(context, {
      mode: "sharepoint",
      status: "loading",
      retry,
    });
    const failed = createIntakeEmailReplyRuntime(context, {
      mode: "sharepoint",
      status: "error",
      error: "Không thể kết nối FRM.",
      retry,
    });

    expect(loading).toEqual({ status: "loading", retry: expect.any(Function) });
    expect(loading.service).toBeUndefined();
    expect(failed.error).toBe("Không thể kết nối FRM.");
    failed.retry();
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("constructs the ready INT service from the FRM runtime service", async () => {
    const runtimeEmailService = createRuntimeEmailService();
    const frm: IFrmRuntime = {
      mode: "sharepoint",
      status: "ready",
      services: { runtimeEmailService } as never,
      retry: jest.fn(),
    };

    const runtime = createIntakeEmailReplyRuntime(context, frm);

    expect(runtime.status).toBe("ready");
    expect(runtime.service).toBeDefined();
    await expect(runtime.service!.prepare(replyContext)).resolves.toEqual(
      expect.objectContaining({ recommendedKey: "EMAIL_TEMPLATE_ID::3" }),
    );
  });
});
