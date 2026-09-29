import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { PowerAutomateEmailService } from "@core/services/PowerAutomateEmailService";
import { IntakeCommandRepository } from "@features/intakeRequest/repositories/IntakeCommandRepository";
import IntakeLogRepository from "@features/intakeRequest/repositories/IntakeLogRepository";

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
const mockGetTicketById = jest.fn();
const mockGetIntakeById = jest.fn();

jest.mock(
  "../../../../../src/webparts/tss/composition/intake/SharePointIntakeEmailContactResolver",
  () => ({
    SharePointIntakeEmailContactResolver: jest.fn().mockImplementation(() => ({
      resolve: mockResolveContact,
    })),
  }),
);
jest.mock(
  "../../../../../src/features/intakeRequest/repositories/IntakeRequestRepository",
  () => ({
    IntakeRequestRepository: jest.fn().mockImplementation(() => ({
      getIntakeById: mockGetIntakeById,
    })),
  }),
);
jest.mock(
  "../../../../../src/features/tickets/adapters/sharepointAdapter/SharePointTicketStore",
  () => ({
    __esModule: true,
    default: jest.fn().mockImplementation(() => ({
      getById: mockGetTicketById,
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
    mockResolveContact.mockClear();
    mockGetTicketById.mockClear();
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
  const replyContextWithoutAssignee: IIntakeEmailReplyContext = {
    ...replyContext,
    assigneeName: undefined,
    assigneeEmail: undefined,
  };
  const createRuntime = () => {
    const runtimeEmailService = createRuntimeEmailService();
    const frm: IFrmRuntime = {
      mode: "sharepoint",
      status: "ready",
      services: { runtimeEmailService } as never,
      retry: jest.fn(),
    };
    const runtime = createIntakeEmailReplyRuntime(context, frm);
    return { runtime, runtimeEmailService };
  };

  const setResolvedAssigneeFromTicket = (assignee?: Partial<{
    primaryAssigneeId: string;
    primaryAssigneeName: string;
  }>): void => {
    mockGetTicketById.mockResolvedValue(assignee);
  };

  beforeEach(() => {
    mockResolveContact.mockClear();
    mockGetTicketById.mockReset();
    mockGetIntakeById.mockReset();
    mockGetIntakeById.mockResolvedValue({
      id: 42,
      emailToRecipients: ["original-to@example.com"],
      emailCcRecipients: ["original-copy@example.com"],
    });
  });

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
    const { runtime, runtimeEmailService } = createRuntime();
    expect(runtime.status).toBe("ready");
    expect(runtime.service).toBeDefined();
    await expect(runtime.service!.prepare(replyContext)).resolves.toEqual(
      expect.objectContaining({
        recommendedKey: "EMAIL_TEMPLATE_ID::3",
        sourceToRecipients: ["original-to@example.com"],
        sourceCcRecipients: ["original-copy@example.com"],
      }),
    );
    expect(mockGetIntakeById).toHaveBeenCalledWith(42);
    expect(mockGetTicketById).not.toHaveBeenCalled();
    expect(runtimeEmailService.prepareChoices).toHaveBeenCalledWith(
      expect.objectContaining({
        variables: expect.objectContaining({
          AssigneeEmail: "agent@ctin.vn",
        }),
      }),
      undefined,
    );
  });

  it.each([undefined, 84])("sends customer replies without an internal portal CTA (ticket %s)", async (ticketId) => {
    const sendEmail = jest.spyOn(PowerAutomateEmailService.prototype, "sendEmail")
      .mockResolvedValue(true);
    const updateIntake = jest.spyOn(IntakeCommandRepository.prototype, "updateIntake")
      .mockResolvedValue(undefined);
    const addLog = jest.spyOn(IntakeLogRepository.prototype, "addNotificationLog")
      .mockResolvedValue(undefined);
    try {
      const { runtime } = createRuntime();
      await expect(runtime.service!.send({
        context: { ...replyContext, ticketId, sourceCcRecipients: ["copy@ctin.vn"] },
        selectedTemplateKey: "EMAIL_TEMPLATE_ID::3",
        recipientEmail: replyContext.recipientEmail!,
        recipientName: replyContext.recipientName!,
        subject: "Xác nhận tiếp nhận yêu cầu TSS-202609-0012",
        body: "Dear anh Cường,\n\nCTIN đã nhận thông tin và sẽ phối hợp xử lý.",
      })).resolves.toEqual({ status: "sent" });

      const payload = sendEmail.mock.calls[0][0];
      expect(payload.receiver.email).toBe(replyContext.recipientEmail);
      expect(payload.cc).toContainEqual({ email: "copy@ctin.vn", name: "copy@ctin.vn" });
      expect(payload.emailContent).toContain("CTIN đã nhận thông tin và sẽ phối hợp xử lý.");
      expect(payload.emailContent).not.toContain("Mở cổng hỗ trợ TSS");
      expect(payload.emailContent).not.toContain("Xem chi tiết phiếu");
      expect(payload.emailContent).not.toContain("teams.microsoft.com");
      expect(payload.emailContent).not.toContain('class="tss-cta-wrapper"');
    } finally {
      sendEmail.mockRestore();
      updateIntake.mockRestore();
      addLog.mockRestore();
    }
  });

  it("stops preparation when the source Intake cannot be loaded for To/CC", async () => {
    mockGetIntakeById.mockResolvedValue(undefined);
    const { runtime, runtimeEmailService } = createRuntime();

    await expect(runtime.service!.prepare(replyContext)).rejects.toThrow(
      "Không thể tải email tiếp nhận gốc để lấy danh sách To/Cc.",
    );
    expect(runtimeEmailService.prepareChoices).not.toHaveBeenCalled();
  });

  it("keeps supplied source To/CC without loading the Intake again", async () => {
    const { runtime } = createRuntime();

    await expect(runtime.service!.prepare({
      ...replyContext,
      sourceToRecipients: ["supplied-to@example.com"],
      sourceCcRecipients: ["supplied-copy@example.com"],
    })).resolves.toEqual(expect.objectContaining({
      sourceToRecipients: ["supplied-to@example.com"],
      sourceCcRecipients: ["supplied-copy@example.com"],
    }));
    expect(mockGetIntakeById).not.toHaveBeenCalled();
  });

  it("loads only the missing source recipient list", async () => {
    const { runtime } = createRuntime();

    await expect(runtime.service!.prepare({
      ...replyContext,
      sourceToRecipients: ["supplied-to@example.com"],
      sourceCcRecipients: undefined,
    })).resolves.toEqual(expect.objectContaining({
      sourceToRecipients: ["supplied-to@example.com"],
      sourceCcRecipients: ["original-copy@example.com"],
    }));
    expect(mockGetIntakeById).toHaveBeenCalledWith(42);
  });

  it("keeps context assignee as source of truth and skips ticket lookup when present", async () => {
    const { runtime, runtimeEmailService } = createRuntime();
    setResolvedAssigneeFromTicket({
      primaryAssigneeId: "wrong@ctin.vn",
      primaryAssigneeName: "Wrong Agent",
    });

    await runtime.service!.prepare(replyContext);

    expect(mockGetTicketById).not.toHaveBeenCalled();
    expect(mockResolveContact).toHaveBeenCalledWith({
      email: "agent@ctin.vn",
      fallbackName: "Trần Văn B",
    }, undefined);
    expect(runtimeEmailService.prepareChoices).toHaveBeenCalledWith(
      expect.objectContaining({
        variables: expect.objectContaining({
          AssigneeEmail: "agent@ctin.vn",
        }),
      }),
      undefined,
    );
  });

  it("resolves assignee from Ticket when context is missing assigneeEmail and assigneeName", async () => {
    setResolvedAssigneeFromTicket({
      primaryAssigneeId: "ticket.agent@ctin.vn",
      primaryAssigneeName: "Kỹ sư A",
    });
    const { runtime, runtimeEmailService } = createRuntime();

    await runtime.service!.prepare(replyContextWithoutAssignee);

    expect(mockGetTicketById).toHaveBeenCalledWith(replyContext.ticketId);
    expect(mockResolveContact).toHaveBeenCalledWith({
      email: "ticket.agent@ctin.vn",
      fallbackName: "Kỹ sư A",
    }, undefined);
    expect(runtimeEmailService.prepareChoices).toHaveBeenCalledWith(
      expect.objectContaining({
        variables: expect.objectContaining({
          AssigneeEmail: "ticket.agent@ctin.vn",
        }),
      }),
      undefined,
    );
  });

  it("returns existing blocking message when context and ticket are missing assignee info", async () => {
    const { runtime } = createRuntime();
    const contextWithoutTicket = {
      ...replyContextWithoutAssignee,
      ticketId: undefined,
      assigneeName: undefined,
      assigneeEmail: undefined,
    };
    await expect(runtime.service!.prepare(contextWithoutTicket)).rejects.toThrow(
      "Phiếu chưa được phân công kỹ sư xử lý. Vui lòng phân công trước khi gửi email.",
    );
    expect(mockGetTicketById).not.toHaveBeenCalled();
  });

  it("returns existing blocking message when linked ticket is missing primary assignee", async () => {
    const { runtime } = createRuntime();
    mockGetTicketById.mockResolvedValue({});

    await expect(runtime.service!.prepare(replyContextWithoutAssignee)).rejects.toThrow(
      "Phiếu chưa được phân công kỹ sư xử lý. Vui lòng phân công trước khi gửi email.",
    );
  });

  it("returns existing blocking message when linked ticket is missing", async () => {
    const { runtime } = createRuntime();
    mockGetTicketById.mockResolvedValue(undefined);

    await expect(runtime.service!.prepare(replyContextWithoutAssignee)).rejects.toThrow(
      "Phiếu chưa được phân công kỹ sư xử lý. Vui lòng phân công trước khi gửi email.",
    );
    expect(mockGetTicketById).toHaveBeenCalledWith(replyContext.ticketId);
  });

  it("returns a load error when lookup Ticket fails", async () => {
    const { runtime } = createRuntime();
    mockGetTicketById.mockRejectedValue(
      new Error("Network error while loading ticket"),
    );

    await expect(
      runtime.service!.prepare(replyContextWithoutAssignee),
    ).rejects.toThrow(
      "Không thể tải thông tin kỹ sư xử lý cho phiếu liên quan. Vui lòng thử lại sau.",
    );
  });
});
