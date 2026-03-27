import type { WebPartContext } from "@microsoft/sp-webpart-base";
import {
  PowerAutomateEmailService,
  type IEmailNotificationPayload,
} from "@core/services";
import { budgetToWords, formatCurrency } from "@core/helper";
import { ENV_TEAMS_APP_ID_SRM } from "@config/EnvConfig";
import { createLogger } from "@core/helper";
import { OTHER_CUSTOMER_VALUE } from "../config/constants";

const logger = createLogger("NotificationService");

const SRM_ENTITY_ID = "srm-assign-project-code";

export interface INotificationApprover {
  name: string;
  email: string;
}

export interface IAssignProjectCodeNotificationRequest {
  id: number;
  projectYear?: number;
  projectName: string;
  customerName: string;
  requesterName: string;
  requesterEmail: string;
  bu: string;
  amName?: string;
  typeOfBusiness?: string;
  budget?: number | string;
  procurementMethod?: string;
  description?: string;
  projectCode?: string;
  rejectionReason?: string;
  approvers: INotificationApprover[];
  status: string;
  requesterRole?: string;
  deptLevel2?: string;
  approvedByName?: string;
  otherCustomer?: string;
  notificationVariant?: "workflow" | "leadershipPeer" | "edit";
  changes?: {
    field: string;
    label: string;
    oldValue: string;
    newValue: string;
  }[];
}

export default class AssignProjectCodeNotificationService {
  private emailService: PowerAutomateEmailService;

  constructor(context: WebPartContext) {
    this.emailService = new PowerAutomateEmailService(context);
  }

  public async sendNotification(
    request: IAssignProjectCodeNotificationRequest,
  ): Promise<void> {
    for (const approver of request.approvers) {
      const payload = this.buildPayload(request, approver);
      await this.emailService.sendEmail(payload);
    }
  }

  private buildPayload(
    request: IAssignProjectCodeNotificationRequest,
    approver: INotificationApprover,
  ): IEmailNotificationPayload {
    const approvalDeepLink = this.buildApprovalDeepLink(request);
    const variant = request.notificationVariant || "workflow";
    let subject = "";
    let actionText = "";
    let statusText = "";
    let headerTitle = "Yêu Cầu Cấp Mã Dự Án";
    let ctaLabel = "Mở SRM và xử lý yêu cầu";

    if (variant === "edit") {
      ctaLabel = "Xem chi tiết trên SRM";
      headerTitle = "Thông Báo Điều Chỉnh Dự Án";
      subject = `[Điều chỉnh Cấp mã dự án] ${request.projectName}`;
      actionText = `đã được <b>${request.requesterName}</b> điều chỉnh thông tin`;
      statusText = "Đã điều chỉnh";
    } else if (variant === "leadershipPeer") {
      ctaLabel = "Xem chi tiết trên SRM";
      headerTitle = "Thông Báo Kết Quả Xử Lý";
      if (request.status === "Approved") {
        subject = `[Thông báo kết quả Cấp mã dự án] ${request.projectName}`;
        actionText = `đã được <b>${request.approvedByName || "người có thẩm quyền"}</b> phê duyệt hoàn tất${request.projectCode ? ". Mã dự án: " + request.projectCode : ""}`;
        statusText = "Đã phê duyệt";
      } else {
        subject = `[Thông báo kết quả Cấp mã dự án] ${request.projectName}`;
        actionText = `đã bị <b>${request.approvedByName || "người có thẩm quyền"}</b> từ chối. Lý do: ${request.rejectionReason || "Không rõ"}`;
        statusText = "Bị từ chối";
      }
    } else {
      switch (request.status) {
        case "PendingBUApproval":
        case "Submitted":
          subject = `[Phê duyệt Cấp mã dự án] ${request.projectName} - ${request.requesterName}`;
          actionText = `từ <b>${request.requesterName}</b> (${request.deptLevel2 || request.bu}), cần Anh/Chị phê duyệt`;
          statusText = "Chờ Lãnh đạo BU phê duyệt";
          break;
        case "PendingBODApproval":
          subject = `[Phê duyệt Cấp mã dự án] ${request.projectName} - ${request.requesterName}`;
          actionText = `từ <b>${request.requesterName}</b> (${request.deptLevel2 || request.bu}) đã được LĐBU <b>${request.approvedByName || "đơn vị"}</b> duyệt, cần Anh/Chị phê duyệt`;
          statusText = "Chờ TGĐ / PTGĐ phê duyệt";
          break;
        case "Approved":
          subject = `[Đã phê duyệt Cấp mã dự án] ${request.projectName}`;
          actionText = `đã được <b>${request.approvedByName || "TGĐ / PTGĐ"}</b> phê duyệt hoàn tất. Mã dự án: ${request.projectCode}`;
          statusText = "Đã phê duyệt";
          break;
        case "Rejected":
          subject = `[Từ chối Cấp mã dự án] ${request.projectName}`;
          actionText = `đã bị <b>${request.approvedByName || "người có thẩm quyền"}</b> từ chối. Lý do: ${request.rejectionReason}`;
          statusText = "Bị từ chối";
          break;
        default:
          subject = `[Thông báo Cấp mã dự án] ${request.projectName}`;
          actionText = "có cập nhật mới";
          statusText = request.status;
      }
    }

    let formattedBudgetHTML = "";
    if (request.budget) {
      const formatted = formatCurrency(request.budget);
      const words = budgetToWords(request.budget);
      if (formatted !== "—") {
        formattedBudgetHTML = `
                        <tr>
                            <td style="padding: 12px; border-bottom: 1px solid #eeeeee; color: #666666; vertical-align: top;">Ngân sách dự kiến:</td>
                            <td style="padding: 12px; border-bottom: 1px solid #eeeeee;">
                                <div style="font-weight: bold; margin-bottom: 4px;">${formatted} VNĐ</div>
                                ${words ? `<div style="font-size: 13px; font-style: italic; color: #64748b;">(Bằng chữ: ${words})</div>` : ""}
                            </td>
                        </tr>`;
      }
    }

    let changesHTML = "";
    if (variant === "edit" && request.changes && request.changes.length > 0) {
      const changeRows = request.changes
        .map(
          (c) => `
                        <tr>
                            <td style="padding: 8px 12px; border-bottom: 1px solid #eeeeee; color: #475569; font-size: 13px;">${c.label}</td>
                            <td style="padding: 8px 12px; border-bottom: 1px solid #eeeeee; color: #dc2626; font-size: 13px; text-decoration: line-through;">${c.oldValue || "—"}</td>
                            <td style="padding: 8px 12px; border-bottom: 1px solid #eeeeee; color: #059669; font-weight: 600; font-size: 13px;">${c.newValue || "—"}</td>
                        </tr>`,
        )
        .join("");

      changesHTML = `
                    <table width="100%" style="background-color: #fafafa; border-radius: 6px; border-collapse: collapse; margin: 16px 0;">
                        <tr style="background: #f1f5f9;">
                            <th style="padding: 8px 12px; text-align: left; font-size: 12px; color: #64748b; border-bottom: 1px solid #e2e8f0;">Trường</th>
                            <th style="padding: 8px 12px; text-align: left; font-size: 12px; color: #64748b; border-bottom: 1px solid #e2e8f0;">Giá trị cũ</th>
                            <th style="padding: 8px 12px; text-align: left; font-size: 12px; color: #64748b; border-bottom: 1px solid #e2e8f0;">Giá trị mới</th>
                        </tr>
                        ${changeRows}
                    </table>`;
    }

    const emailContent = `
<div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f4f4f4; padding: 20px; line-height: 1.6;">
    <table width="100%" cellpadding="0" cellspacing="0" style="max-width: 600px; margin: auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; border: 1px solid #e0e0e0; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">
        <thead>
            <tr>
                <td style="background-color: #006aad; padding: 20px; text-align: center;">
                    <h2 style="color: #ffffff; margin: 0; text-transform: uppercase; font-size: 20px; letter-spacing: 1px;">${headerTitle}</h2>
                </td>
            </tr>
        </thead>
        <tbody>
            <tr>
                <td style="padding: 30px;">
                    <p style="margin-top: 0; font-size: 16px;">Kính gửi Anh/Chị <b>${approver.name}</b>,</p>
                    <p>Yêu cầu cấp mã dự án ${actionText}:</p>
                    <table width="100%" style="background-color: #fafafa; border-radius: 6px; border-collapse: collapse; margin: 20px 0;">
                        <tr>
                            <td style="padding: 12px; border-bottom: 1px solid #eeeeee; color: #666666; width: 40%;">Tên dự án:</td>
                            <td style="padding: 12px; border-bottom: 1px solid #eeeeee; font-weight: bold;">${request.projectName}</td>
                        </tr>
                        <tr>
                            <td style="padding: 12px; border-bottom: 1px solid #eeeeee; color: #666666;">Khách hàng:</td>
                            <td style="padding: 12px; border-bottom: 1px solid #eeeeee;">${request.customerName === OTHER_CUSTOMER_VALUE && request.otherCustomer ? request.otherCustomer : request.customerName}</td>
                        </tr>
                        <tr>
                            <td style="padding: 12px; border-bottom: 1px solid #eeeeee; color: #666666;">Phòng/Đơn vị:</td>
                            <td style="padding: 12px; border-bottom: 1px solid #eeeeee; font-weight: bold;">${request.deptLevel2 || request.bu}</td>
                        </tr>
                        <tr>
                            <td style="padding: 12px; border-bottom: 1px solid #eeeeee; color: #666666;">Người yêu cầu:</td>
                            <td style="padding: 12px; border-bottom: 1px solid #eeeeee;"><b>${request.requesterName}</b></td>
                        </tr>
                        ${
                          request.typeOfBusiness
                            ? `
                        <tr>
                            <td style="padding: 12px; border-bottom: 1px solid #eeeeee; color: #666666;">Lĩnh vực KD:</td>
                            <td style="padding: 12px; border-bottom: 1px solid #eeeeee;">${request.typeOfBusiness}</td>
                        </tr>`
                            : ""
                        }
                        ${formattedBudgetHTML}
                        ${
                          request.procurementMethod
                            ? `
                        <tr>
                            <td style="padding: 12px; border-bottom: 1px solid #eeeeee; color: #666666;">Hình thức mua sắm:</td>
                            <td style="padding: 12px; border-bottom: 1px solid #eeeeee;">${request.procurementMethod}</td>
                        </tr>`
                            : ""
                        }
                        <tr>
                            <td style="padding: 12px; border-bottom: 1px solid #eeeeee; color: #666666;">Trạng thái hiện tại:</td>
                            <td style="padding: 12px; border-bottom: 1px solid #eeeeee; font-weight: bold; color: #006aad;">${statusText}</td>
                        </tr>
                        ${
                          request.projectCode
                            ? `
                        <tr>
                            <td style="padding: 12px; border-bottom: 1px solid #eeeeee; color: #666666;">Mã dự án được cấp:</td>
                            <td style="padding: 12px; border-bottom: 1px solid #eeeeee; font-weight: bold; color: #059669;">${request.projectCode}</td>
                        </tr>`
                            : ""
                        }
                        ${
                          request.description
                            ? `
                        <tr>
                            <td style="padding: 12px; border-bottom: 1px solid #eeeeee; color: #666666;">Mô tả:</td>
                            <td style="padding: 12px; border-bottom: 1px solid #eeeeee; font-size: 13px;">${request.description}</td>
                        </tr>`
                            : ""
                        }
                        ${
                          request.rejectionReason
                            ? `
                        <tr>
                            <td style="padding: 12px; color: #666666;">Lý do từ chối:</td>
                            <td style="padding: 12px; color: #dc2626;">${request.rejectionReason}</td>
                        </tr>`
                            : ""
                        }
                    </table>

                    ${changesHTML}

                    ${
                      approvalDeepLink
                        ? `
                    <div style="text-align: center; margin: 24px 0 12px;">
                        <a href="${approvalDeepLink}" style="display: inline-block; background: #006aad; color: #ffffff; text-decoration: none; font-weight: 600; border-radius: 8px; padding: 10px 18px;">
                            ${ctaLabel}
                        </a>
                    </div>`
                        : ""
                    }

                    <p style="color: #666; font-style: italic; font-size: 14px;">Vui lòng truy cập hệ thống SRM để xem chi tiết.</p>
                </td>
            </tr>
            <tr>
                <td style="background-color: #f8f9fa; padding: 15px; text-align: center; font-size: 12px; color: #999999; border-top: 1px solid #eeeeee;">
                    Đây là thông báo tự động từ Hệ thống SRM CTIN.
                </td>
            </tr>
        </tbody>
    </table>
</div>`.trim();

    return {
      receiver: {
        email: approver.email,
        name: approver.name,
      },
      sender: {
        email: request.requesterEmail,
        name: request.requesterName,
      },
      subject,
      emailContent,
    };
  }

  private buildApprovalDeepLink(
    request: IAssignProjectCodeNotificationRequest,
  ): string {
    if (typeof window === "undefined") return "";

    if (ENV_TEAMS_APP_ID_SRM) {
      const subEntityParts = [
        "assignProjectCode",
        "approval",
        String(request.id),
      ];
      if (request.projectYear) {
        subEntityParts.push(String(request.projectYear));
      }
      if (request.bu) {
        subEntityParts.push(encodeURIComponent(request.bu));
      }

      const contextObj = {
        subEntityId: subEntityParts.join(":"),
      };
      const encodedContext = encodeURIComponent(JSON.stringify(contextObj));
      return `https://teams.microsoft.com/l/entity/${ENV_TEAMS_APP_ID_SRM}/${SRM_ENTITY_ID}?context=${encodedContext}`;
    }

    return "";
  }
}
