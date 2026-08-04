import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import type {
  IIntakeConvertPayload,
  IIntakeFilter,
  IIntakeIntegrationLog,
  IIntakeRejectPayload,
  IIntakeRequest,
  IQuickIntakePayload,
} from "../models/IIntakeRequest";

export interface IIntakeRepository {
  getIntakeRequests(filter?: IIntakeFilter): Promise<readonly IIntakeRequest[]>;
  getIntakeById(id: number): Promise<IIntakeRequest | undefined>;
  acknowledgeIntake(id: number): Promise<void>;
  getIntegrationLogs(): Promise<readonly IIntakeIntegrationLog[]>;
  submitQuickIntake(payload: IQuickIntakePayload): Promise<IIntakeRequest>;
  convertIntakeToTicket(payload: IIntakeConvertPayload): Promise<void>;
  rejectIntakeRequest(payload: IIntakeRejectPayload): Promise<void>;
  retryIntegrationSync(channelId: number): Promise<void>;
}

export const MOCK_INTAKE_REQUESTS: readonly IIntakeRequest[] = [
  {
    id: 101,
    requestNumber: "INT-2026-001",
    source: "Email",
    senderName: "Nguyen Van A (EVN)",
    senderEmail: "nguyenvana@evn.com.vn",
    senderPhone: "0901234567",
    subject: "Lỗi kết nối VPN hệ thống quản lý trạm biến áp Miền Bắc",
    content: "Kính gửi bộ phận HTKT,\n\nTừ 14:00 hôm nay, hệ thống trạm biến áp 220kV không thể truy cập VPN về trung tâm điều độ. Nhờ hỗ trợ gấp để xử lý công việc.\n\nTrân trọng,",
    receivedAt: "2026-08-01T14:10:00Z",
    severity: "High",
    status: "New",
    alerts: [
      "Khẩn cấp: Trạm biến áp 220kV ảnh hưởng diện rộng.",
      "Yêu cầu phản hồi trong vòng 30 phút theo SLA.",
    ],
    attachments: [
      { id: 1, fileName: "VPN_Error_Log.txt", fileUrl: "#" },
      { id: 2, fileName: "Screenshot_Network.png", fileUrl: "#" },
    ],
  },
  {
    id: 102,
    requestNumber: "INT-2026-002",
    source: "Hotline",
    senderName: "Trần Thị B (Vietcombank)",
    senderEmail: "tranb@vietcombank.com.vn",
    senderPhone: "0988776655",
    subject: "Gọi Hotline: Gián đoạn kết nối đường truyền leased line",
    content: "Tiếp nhận qua Hotline lúc 14:25:\nKhách hàng phản ánh kênh truyền leased line từ trụ sở chính tới chi nhánh Nam Định bị mất tín hiệu hoàn toàn.",
    receivedAt: "2026-08-01T14:25:00Z",
    severity: "Critical",
    status: "New",
    alerts: [
      "Sự cố hạ tầng viễn thông kênh Leased Line ngân hàng.",
      "Đã ghi nhận thoại cuộc gọi Hotline #HL-88392.",
    ],
  },
  {
    id: 103,
    requestNumber: "INT-2026-003",
    source: "Teams",
    senderName: "Lê Hoàng C (Viettel)",
    senderEmail: "clehoang@viettel.com.vn",
    subject: "Hỏi về quy trình thay thế thiết bị Router Cisco C8300",
    content: "Dự án nâng cấp hạ tầng đang cần làm thủ tục RMA đổi thiết bị hư hỏng. Nhờ gửi form chuẩn giúp bên em.",
    receivedAt: "2026-08-01T13:45:00Z",
    severity: "Medium",
    status: "Processing",
    alerts: ["Nghiệp vụ tư vấn thủ tục RMA thiết bị."],
  },
  {
    id: 104,
    requestNumber: "INT-2026-004",
    source: "Zalo",
    senderName: "Pham Minh D (Agribank)",
    senderEmail: "dpm@agribank.com.vn",
    senderPhone: "0912334455",
    subject: "Báo lỗi ứng dụng Portal hỗ trợ khách hàng",
    content: "Gửi tin nhắn qua Zalo OA: Không đăng nhập được vào Portal HTKT bằng tài khoản SSO doanh nghiệp.",
    receivedAt: "2026-08-01T12:30:00Z",
    severity: "Low",
    status: "Acknowledged",
    alerts: [],
  },
  {
    id: 105,
    requestNumber: "INT-2026-005",
    source: "Chat",
    senderName: "Hoang Quoc E (MobiFone)",
    senderEmail: "ehoang@mobifone.vn",
    subject: "Yêu cầu kiểm tra băng thông đường truyền backup",
    content: "Vui lòng đo đạc lại thông số latency và packet loss đường backup kênh trục Miền Trung.",
    receivedAt: "2026-08-01T11:00:00Z",
    severity: "Medium",
    status: "Acknowledged",
    alerts: [],
  },
  {
    id: 106,
    requestNumber: "INT-2026-006",
    source: "Portal",
    senderName: "Vũ Văn F (FPT Telecom)",
    senderEmail: "fvu@fpt.com.vn",
    senderPhone: "0933445566",
    subject: "Yêu cầu cấp lại chứng thư số SSL máy chủ Gateway",
    content: "Chứng thư số SSL kết nối với máy chủ Gateway viễn thông Miền Nam sắp hết hạn vào cuối tuần này. Đề nghị gia hạn.",
    receivedAt: "2026-08-01T10:15:00Z",
    severity: "High",
    status: "New",
    alerts: ["Cảnh báo: SSL Certificate sắp hết hạn trong 3 ngày."],
  },
  {
    id: 107,
    requestNumber: "INT-2026-007",
    source: "Email",
    senderName: "Đoàn Thị G (VNPT)",
    senderEmail: "gdoan@vnpt.vn",
    senderPhone: "0944556677",
    subject: "Báo sự cố mất kết nối cáp quang biển AAG nhánh S1H",
    content: "Hạ tầng cáp quang biển phát hiện cảnh báo suy hao tín hiệu trên nhánh S1H. Yêu cầu phối hợp kiểm tra định tuyến.",
    receivedAt: "2026-08-01T09:30:00Z",
    severity: "Critical",
    status: "New",
    alerts: ["Sự cố cáp quang biển quốc tế ảnh hưởng băng thông."],
  },
  {
    id: 108,
    requestNumber: "INT-2026-008",
    source: "Hotline",
    senderName: "Bùi Văn H (BIDV)",
    senderEmail: "hbui@bidv.com.vn",
    senderPhone: "0955667788",
    subject: "Gọi Hotline: Cần hỗ trợ mở port 8443 dịch vụ Core Banking",
    content: "Yêu cầu mở port kết nối 8443 giữa máy chủ ứng dụng Ngân hàng và hệ thống cổng thanh toán TSS.",
    receivedAt: "2026-08-01T08:45:00Z",
    severity: "Medium",
    status: "Acknowledged",
    alerts: [],
  },
  {
    id: 109,
    requestNumber: "INT-2026-009",
    source: "Teams",
    senderName: "Nguyễn Thị I (CMC Telecom)",
    senderEmail: "inguyen@cmc.vn",
    subject: "Yêu cầu cập nhật cấu hình BGP Routing Table",
    content: "Thêm dải IP 103.45.12.0/24 vào danh sách Route Advertisement kênh leased line CMC.",
    receivedAt: "2026-08-01T08:00:00Z",
    severity: "Low",
    status: "New",
    alerts: [],
  },
  {
    id: 110,
    requestNumber: "INT-2026-010",
    source: "Email",
    senderName: "Ngô Văn K (EVN SPC)",
    senderEmail: "kngo@evnspc.vn",
    senderPhone: "0966778899",
    subject: "Yêu cầu hỗ trợ cấu hình mail server relay",
    content: "Đơn vị cần hỗ trợ cấu hình relay mail qua hệ thống TSS cho các trạm 110kV Miền Nam.",
    receivedAt: "2026-08-01T07:30:00Z",
    severity: "Medium",
    status: "New",
    alerts: [],
  },
  {
    id: 111,
    requestNumber: "INT-2026-011",
    source: "Portal",
    senderName: "Trịnh Văn L (EVN NPC)",
    senderEmail: "ltrinh@evn.com.vn",
    subject: "Đã hoàn tất: Xử lý sự cố mạng LAN văn phòng điều hành",
    content: "Kỹ thuật viên đã kiểm tra lại switch trung tâm và cấu hình lại VLAN 10. Hệ thống đã hoạt động bình thường.",
    receivedAt: "2026-07-31T16:00:00Z",
    severity: "Low",
    status: "Completed",
    alerts: [],
  },
  {
    id: 112,
    requestNumber: "INT-2026-012",
    source: "Email",
    senderName: "Mai Thị M (SHB Bank)",
    senderEmail: "mmai@shb.com.vn",
    subject: "Đã hoàn tất: Khôi phục đồng bộ dữ liệu giao dịch TSS",
    content: "Đã khắc phục xong nghẽn đường truyền kết nối database replica. Dữ liệu đã đồng bộ 100%.",
    receivedAt: "2026-07-31T14:30:00Z",
    severity: "Medium",
    status: "Completed",
    alerts: [],
  },
];

export const MOCK_INTEGRATION_LOGS: readonly IIntakeIntegrationLog[] = [
  {
    id: 1,
    channel: "Email",
    channelName: "Email Exchange Listener (support@ctin.com.vn)",
    status: "Success",
    lastSyncTime: "2026-08-02T08:15:00Z",
    endpoint: "https://outlook.office365.com/api/v2.0/me/messages",
    recordsProcessed: 42,
  },
  {
    id: 2,
    channel: "Hotline",
    channelName: "VoIP Call Center API (1900-xxxx)",
    status: "Success",
    lastSyncTime: "2026-08-02T08:10:00Z",
    endpoint: "https://pbx.ctin.com.vn/api/v1/calls/logs",
    recordsProcessed: 18,
  },
  {
    id: 3,
    channel: "Zalo",
    channelName: "Zalo Official Account Webhook",
    status: "Error",
    lastSyncTime: "2026-08-02T08:05:00Z",
    endpoint: "https://openapi.zalo.me/v2.0/oa/message",
    recordsProcessed: 0,
    errorMessage: "HTTP 502 Bad Gateway: Zalo OA Server Timeout (Retrying...)",
  },
  {
    id: 4,
    channel: "Teams",
    channelName: "MS Teams Bot Framework Listener",
    status: "Success",
    lastSyncTime: "2026-08-02T07:50:00Z",
    endpoint: "https://smba.trafficmanager.net/apis/v3/conversations",
    recordsProcessed: 12,
  },
];

export default class IntakeRepository extends ListRepository implements IIntakeRepository {
  private localState: IIntakeRequest[] = [...MOCK_INTAKE_REQUESTS];
  private localLogs: IIntakeIntegrationLog[] = [...MOCK_INTEGRATION_LOGS];

  public constructor(context?: WebPartContext) {
    super(context || ({} as WebPartContext), ENV_TSS_TARGET_SITE_URL);
  }

  public async getIntakeRequests(filter?: IIntakeFilter): Promise<readonly IIntakeRequest[]> {
    if (!this.context || !this.context.spHttpClient) {
      return this.filterLocalRequests(filter);
    }

    try {
      const queryResult = await this.getItems<Record<string, unknown>>(ENV_TSS_INTAKE_REQUESTS_LIST_TITLE, {
        select: ["Id", "Title", "RequestNumber", "Source", "SenderName", "SenderEmail", "SenderPhone", "Subject", "Content", "Created", "Severity", "Status", "Alerts"],
        orderBy: [{ field: "Created", ascending: false }],
        top: 100,
      });

      const items = queryResult.items || [];
      if (items.length === 0) return this.filterLocalRequests(filter);

      const mapped = items.map((item) => ({
        id: Number(item.Id),
        requestNumber: String(item.RequestNumber || `INT-${item.Id}`),
        source: (item.Source as any) || "Portal",
        senderName: String(item.SenderName || "N/A"),
        senderEmail: String(item.SenderEmail || ""),
        senderPhone: item.SenderPhone ? String(item.SenderPhone) : undefined,
        subject: String(item.Subject || item.Title || ""),
        content: String(item.Content || ""),
        receivedAt: String(item.Created || new Date().toISOString()),
        severity: (item.Severity as any) || "Medium",
        status: (item.Status as any) || "New",
        alerts: item.Alerts ? String(item.Alerts).split("\n").filter(Boolean) : [],
      }));

      return this.filterList(mapped, filter);
    } catch {
      return this.filterLocalRequests(filter);
    }
  }

  public async getIntakeById(id: number): Promise<IIntakeRequest | undefined> {
    const all = await this.getIntakeRequests();
    return all.find((item) => item.id === id);
  }

  public async acknowledgeIntake(id: number): Promise<void> {
    const target = this.localState.find((item) => item.id === id);
    if (target) {
      target.status = "Acknowledged";
    }
  }

  public async getIntegrationLogs(): Promise<readonly IIntakeIntegrationLog[]> {
    return this.localLogs;
  }

  public async submitQuickIntake(payload: IQuickIntakePayload): Promise<IIntakeRequest> {
    const newId = 100 + this.localState.length + 1;
    const newItem: IIntakeRequest = {
      id: newId,
      requestNumber: `INT-2026-${String(newId).padStart(3, "0")}`,
      source: payload.source,
      senderName: payload.senderName,
      senderEmail: payload.senderEmail || "hotline@ctin.com.vn",
      senderPhone: payload.senderPhone,
      subject: payload.subject,
      content: payload.content,
      receivedAt: new Date().toISOString(),
      severity: payload.severity || "Medium",
      status: "New",
      alerts: payload.source === "Hotline" ? ["Ghi nhận cuộc gọi Hotline trực tiếp."] : [],
    };

    this.localState = [newItem, ...this.localState];
    return newItem;
  }

  public async convertIntakeToTicket(payload: IIntakeConvertPayload): Promise<void> {
    const target = this.localState.find((item) => item.id === payload.intakeId);
    if (target) {
      target.status = "Converted";
      target.convertedTicketId = `TK-2026-${String(payload.intakeId).padStart(3, "0")}`;
    }
  }

  public async rejectIntakeRequest(payload: IIntakeRejectPayload): Promise<void> {
    const target = this.localState.find((item) => item.id === payload.intakeId);
    if (target) {
      target.status = payload.type === "Duplicate" ? "Duplicate" : "Rejected";
      target.rejectReason = payload.reason;
      if (payload.masterTicketNumber) {
        target.masterTicketNumber = payload.masterTicketNumber;
      }
    }
  }

  public async retryIntegrationSync(channelId: number): Promise<void> {
    const target = this.localLogs.find((l) => l.id === channelId);
    if (target) {
      target.status = "Success";
      target.lastSyncTime = new Date().toISOString();
      target.errorMessage = undefined;
      target.recordsProcessed += 5;
    }
  }

  private filterLocalRequests(filter?: IIntakeFilter): readonly IIntakeRequest[] {
    return this.filterList(this.localState, filter);
  }

  private filterList(list: readonly IIntakeRequest[], filter?: IIntakeFilter): readonly IIntakeRequest[] {
    if (!filter) return list;
    return list.filter((item) => {
      if (filter.source && filter.source !== "All" && item.source !== filter.source) {
        return false;
      }
      if (filter.severity && filter.severity !== "All" && item.severity !== filter.severity) {
        return false;
      }
      if (filter.status && filter.status !== "All") {
        if (filter.status === "Acknowledged") {
          if (item.status !== "Acknowledged" && item.status !== "Processing") return false;
        } else if (item.status !== filter.status) {
          return false;
        }
      }
      if (filter.fromDate) {
        const itemTime = new Date(item.receivedAt).getTime();
        const fromTime = new Date(filter.fromDate).getTime();
        if (!isNaN(itemTime) && !isNaN(fromTime) && itemTime < fromTime) {
          return false;
        }
      }
      if (filter.toDate) {
        const itemTime = new Date(item.receivedAt).getTime();
        const toTime = new Date(`${filter.toDate}T23:59:59`).getTime();
        if (!isNaN(itemTime) && !isNaN(toTime) && itemTime > toTime) {
          return false;
        }
      }
      if (filter.keyword && filter.keyword.trim()) {
        const kw = filter.keyword.trim().toLowerCase();
        const matchesSubject = item.subject.toLowerCase().includes(kw);
        const matchesContent = item.content.toLowerCase().includes(kw);
        const matchesSender = item.senderName.toLowerCase().includes(kw) || item.senderEmail.toLowerCase().includes(kw);
        const matchesNumber = item.requestNumber.toLowerCase().includes(kw);
        if (!matchesSubject && !matchesContent && !matchesSender && !matchesNumber) {
          return false;
        }
      }
      return true;
    });
  }
}
