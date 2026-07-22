import type { WebPartContext } from "@microsoft/sp-webpart-base";
import * as ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import ProjectRepository from "../../projects/repositories/ProjectRepository";
import WorklogRepository from "../../reports/repositories/WorklogRepository";
import { IProject } from "../../projects/models/IProject";
import { IWorklog } from "../../reports/models/IWorklog";
import { createLogger } from "@core/helper";

const logger = createLogger("ExcelExportBackupService");

export default class ExcelExportBackupService {
  private readonly projectRepo: ProjectRepository;
  private readonly worklogRepo: WorklogRepository;

  constructor(context: WebPartContext) {
    this.projectRepo = new ProjectRepository(context);
    this.worklogRepo = new WorklogRepository(context);
  }

  /**
   * Truy vấn toàn bộ dữ liệu dự án và nhật ký công việc từ SharePoint,
   * sau đó cấu trúc và xuất ra file Excel backup khớp mẫu Import Hub.
   */
  public async exportBackup(onProgress: (msg: string, percent: number) => void): Promise<void> {
    try {
      // 1. Tải toàn bộ dữ liệu từ SharePoint
      onProgress("Đang tải danh sách dự án từ SharePoint...", 10);
      const allProjects = await this.projectRepo.getAll();
      const activeProjects = allProjects.filter(p => !p.isDeleted);

      onProgress("Đang tải danh sách nhật ký công việc (worklog) từ SharePoint...", 30);
      const allWorklogs = await this.worklogRepo.getAll();

      onProgress("Đang cấu trúc dữ liệu theo định dạng sao lưu...", 50);

      // Tạo bản đồ (Map) dự án theo ID để tra cứu nhanh thông tin dự án
      const projectMap = new Map<number, IProject>();
      activeProjects.forEach(p => projectMap.set(p.id, p));

      // Gom nhóm nhật ký công việc theo Năm -> cặp [Email + Mã dự án/hoạt động] -> mảng Worklog trong năm
      // Nhóm theo Năm:
      // Map<year, Map<email-projCode, IWorklog[]>>
      const yearGroups = new Map<number, Map<string, IWorklog[]>>();

      // Thu thập ID của các dự án đã có worklog
      const projectsWithWorklogs = new Set<number>();
      for (const wl of allWorklogs) {
        if (wl.activityType === "Project" && wl.projectId) {
          projectsWithWorklogs.add(wl.projectId);
        }
      }
      // Lọc ra các dự án chưa có bất kỳ worklog nào
      const projectsWithoutWorklogs = activeProjects.filter(p => !projectsWithWorklogs.has(p.id));

      for (const wl of allWorklogs) {
        const year = wl.year || new Date().getFullYear();
        if (!yearGroups.has(year)) {
          yearGroups.set(year, new Map<string, IWorklog[]>());
        }

        const email = wl.employeeEmail ? wl.employeeEmail.toLowerCase() : "";
        
        // Xác định mã dự án/hoạt động
        let projCode = "CHUA_CO_MA";
        if (wl.activityType === "Project") {
          if (wl.projectId) {
            const p = projectMap.get(wl.projectId);
            projCode = p ? (p.internalCode || "CHUA_CO_MA") : "CHUA_CO_MA";
          }
        } else if (wl.activityType === "Learning") {
          projCode = "HOCTAP";
        } else if (wl.activityType === "Seminar") {
          projCode = "HOITHAO";
        } else if (wl.activityType === "Other") {
          projCode = "KHAC";
        }

        const groupKey = `${email}-${projCode.toLowerCase()}`;
        const emailProjGroups = yearGroups.get(year)!;
        if (!emailProjGroups.has(groupKey)) {
          emailProjGroups.set(groupKey, []);
        }
        emailProjGroups.get(groupKey)!.push(wl);
      }

      onProgress("Đang tạo file Excel sao lưu...", 70);
      const wb = new ExcelJS.Workbook();
      wb.creator = "CTIN TSS";
      wb.created = new Date();

      // Nếu không có năm nào có dữ liệu, tạo ít nhất sheet năm hiện tại
      if (yearGroups.size === 0) {
        const currentYear = new Date().getFullYear();
        yearGroups.set(currentYear, new Map<string, IWorklog[]>());
      }

      // Sắp xếp các năm tăng dần
      const sortedYears: number[] = [];
      yearGroups.forEach((_, year) => {
        sortedYears.push(year);
      });
      sortedYears.sort((a, b) => a - b);

      for (const year of sortedYears) {
        const sheet = wb.addWorksheet(String(year));

        // Thiết lập độ rộng cột cho đẹp mắt
        sheet.getColumn(1).width = 6;   // STT
        sheet.getColumn(2).width = 15;  // Mã dự án
        sheet.getColumn(3).width = 30;  // Tên dự án
        sheet.getColumn(4).width = 35;  // Mô tả dự án
        sheet.getColumn(5).width = 15;  // Ngày bắt đầu
        sheet.getColumn(6).width = 20;  // Mã nhân sự
        sheet.getColumn(7).width = 12;  // Vai trò
        sheet.getColumn(8).width = 20;  // Khách hàng
        sheet.getColumn(9).width = 10;  // BU
        sheet.getColumn(10).width = 20; // AM
        sheet.getColumn(11).width = 25; // Công nghệ
        sheet.getColumn(12).width = 15; // Giai đoạn
        sheet.getColumn(13).width = 15; // Kết quả
        sheet.getColumn(14).width = 20; // Tiến độ hiện tại

        // Định dạng cột tuần từ 23 đến 74
        for (let c = 23; c <= 74; c++) {
          sheet.getColumn(c).width = 10;
        }
        sheet.getColumn(76).width = 30; // Kế hoạch tiếp theo
        sheet.getColumn(77).width = 30; // Rủi ro
        sheet.getColumn(78).width = 30; // Kiến nghị

        // Viết header dòng 1 và 2
        sheet.mergeCells("A1:N1");
        const titleCell = sheet.getCell("A1");
        titleCell.value = `DỮ LIỆU SAO LƯU TSS NĂM ${year}`;
        titleCell.font = { bold: true, size: 14, color: { argb: "FF1F4E79" } };
        titleCell.alignment = { vertical: "middle", horizontal: "left" };
        sheet.getRow(1).height = 30;

        const headers: Record<number, string> = {
          1: "STT",
          2: "Mã dự án",
          3: "Tên dự án",
          4: "Mô tả dự án",
          5: "Ngày bắt đầu",
          6: "Mã nhân sự",
          7: "Vai trò",
          8: "Khách hàng",
          9: "BU",
          10: "AM",
          11: "Công nghệ",
          12: "Giai đoạn",
          13: "Kết quả dự án",
          14: "Tiến độ hiện tại"
        };

        // Ghi tiêu đề cột dòng 2
        Object.keys(headers).forEach(colIndex => {
          const c = Number(colIndex);
          const cell = sheet.getCell(2, c);
          cell.value = headers[c];
          cell.font = { bold: true };
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFE9EEF4" }
          };
          cell.alignment = { vertical: "middle", horizontal: "center" };
        });

        // Điền header cột cho tuần
        for (let c = 23; c <= 74; c++) {
          const weekNum = c - 22;
          const cell = sheet.getCell(2, c);
          cell.value = `Tuần ${weekNum}`;
          cell.font = { bold: true };
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFE2EFDA" }
          };
          cell.alignment = { vertical: "middle", horizontal: "center" };
        }

        // Header các cột metadata cuối
        const metaHeaders: Record<number, string> = {
          76: "Kế hoạch tiếp theo",
          77: "Rủi ro/Khó khăn",
          78: "Kiến nghị"
        };
        Object.keys(metaHeaders).forEach(colIndex => {
          const c = Number(colIndex);
          const cell = sheet.getCell(2, c);
          cell.value = metaHeaders[c];
          cell.font = { bold: true };
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFEBF1F5" }
          };
          cell.alignment = { vertical: "middle", horizontal: "center" };
        });
        sheet.getRow(2).height = 25;

        // Điền các block dữ liệu từ dòng 3
        const emailProjGroups = yearGroups.get(year)!;
        let rowIdx = 3;
        let stt = 1;

        const entriesList: { key: string; logs: IWorklog[] }[] = [];
        emailProjGroups.forEach((logs, key) => {
          entriesList.push({ key, logs });
        });

        // Nếu là năm lớn nhất (hoặc duy nhất), chèn thêm các dự án hoạt động nhưng chưa có worklog
        const maxYear = sortedYears[sortedYears.length - 1];
        if (year === maxYear) {
          projectsWithoutWorklogs.forEach(p => {
            const mockLog: IWorklog = {
              id: -p.id, // ID âm để tránh trùng lặp
              employeeEmail: p.leaderEmail || "", // Để trống nếu không có người phụ trách
              employeeName: p.leaderName || "",
              week: 0,
              year: year,
              weekLabel: "",
              activityType: "Project",
              projectId: p.id,
              projectTitle: p.title,
              effort: 0,
              scope: "",
              description: "",
              createdAt: new Date().toISOString(),
              modifiedAt: new Date().toISOString()
            };
            entriesList.push({ key: `mock-${p.id}`, logs: [mockLog] });
          });
        }

        for (const entry of entriesList) {
          const logs = entry.logs;
          const firstLog = logs[0];
          const employeeEmail = firstLog.employeeEmail || "";
          const empCode = employeeEmail;

          // Xác định thông tin dự án
          let isProject = firstLog.activityType === "Project";
          let projCode = "";
          let projName = "";
          let projDesc = "";
          let startDateStr = "";
          let customer = "";
          let bu = "";
          let am = "";
          let technologies = "";
          let stage = "";
          let result = "";
          let currentProgress = "";

          if (isProject && firstLog.projectId) {
            const p = projectMap.get(firstLog.projectId);
            if (p) {
              projCode = p.internalCode || "";
              projName = p.title || "";
              projDesc = p.description || "";
              startDateStr = p.startDate ? new Date(p.startDate).toLocaleDateString("vi-VN") : "";
              customer = p.customer || "";
              bu = p.businessUnitCode || "";
              am = p.am || "";
              technologies = p.technologyTitles?.join(", ") || "";
              stage = p.milestoneTitle || "";
              result = p.statusTitle || "";
              currentProgress = p.currentProgress || "";
            } else {
              // Fallback nếu dự án bị xoá hoặc không tìm thấy
              projCode = firstLog.projectTitle || "Project";
              projName = firstLog.projectTitle || "";
            }
          } else {
            // Không phải hoạt động dự án (HOCTAP, HOITHAO, KHAC)
            if (firstLog.activityType === "Learning") {
              projCode = "HOCTAP";
              projName = "Học tập";
            } else if (firstLog.activityType === "Seminar") {
              projCode = "HOITHAO";
              projName = "Hội thảo";
            } else {
              projCode = "KHAC";
              projName = "Khác";
            }
            stage = firstLog.phaseTitle || "";
            result = firstLog.statusTitle || "";
            currentProgress = firstLog.currentProgress || "";
          }

          // Xác định vai trò của nhân sự trong dự án
          let role = "Member";
          if (isProject && firstLog.projectId) {
            const p = projectMap.get(firstLog.projectId);
            if (p && p.leaderEmail?.toLowerCase() === employeeEmail.toLowerCase()) {
              role = "PM";
            }
          }

          // Tìm tuần lớn nhất có ghi dữ liệu để điền ghi chú cuối tuần (NextPlan, Risk, Recommendation)
          let latestLog = logs[0];
          for (const wl of logs) {
            if ((wl.year * 100 + wl.week) > (latestLog.year * 100 + latestLog.week)) {
              latestLog = wl;
            }
          }

          // Ghi thông tin block 3 dòng
          const rScope = sheet.getRow(rowIdx);
          const rEffort = sheet.getRow(rowIdx + 1);
          const rDesc = sheet.getRow(rowIdx + 2);

          // Cột 1: STT
          rScope.getCell(1).value = stt++;
          rScope.getCell(1).font = { bold: true };
          rScope.getCell(1).alignment = { horizontal: "center", vertical: "middle" };
          sheet.mergeCells(rowIdx, 1, rowIdx + 2, 1); // Merge cột STT cho cả 3 dòng

          // Điền các cột metadata dự án (tại dòng Scope - dòng r)
          rScope.getCell(2).value = projCode;
          rScope.getCell(3).value = projName;
          rScope.getCell(4).value = projDesc;
          rScope.getCell(5).value = startDateStr;
          rScope.getCell(6).value = empCode;
          rScope.getCell(7).value = role;
          rScope.getCell(8).value = customer;
          rScope.getCell(9).value = bu;
          rScope.getCell(10).value = am;
          rScope.getCell(11).value = technologies;
          rScope.getCell(12).value = stage;
          rScope.getCell(13).value = result;
          rScope.getCell(14).value = currentProgress;

          // Điền các ghi chú cuối tuần (tại dòng Scope - dòng r)
          rScope.getCell(76).value = latestLog.nextPlan || "";
          rScope.getCell(77).value = latestLog.risk || "";
          rScope.getCell(78).value = latestLog.recommendation || "";

          // Căn chỉnh metadata dọc ở trung tâm cho cả 3 dòng (để dễ nhìn)
          for (let c = 2; c <= 14; c++) {
            sheet.mergeCells(rowIdx, c, rowIdx + 2, c);
            const cell = rScope.getCell(c);
            cell.alignment = { vertical: "middle", wrapText: true };
            // Căn giữa một số cột ngắn
            if ([2, 5, 6, 7, 9, 12, 13].includes(c)) {
              cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
            }
          }
          // Merge cột ghi chú cuối tuần cho cả 3 dòng
          for (let c = 76; c <= 78; c++) {
            sheet.mergeCells(rowIdx, c, rowIdx + 2, c);
            rScope.getCell(c).alignment = { vertical: "middle", wrapText: true };
          }

          // Điền thông tin các tuần (từ cột 23 đến 74)
          // Khởi tạo các ô tuần trống để tránh lỗi Excel hiển thị không đều
          for (let c = 23; c <= 74; c++) {
            rScope.getCell(c).value = "";
            rEffort.getCell(c).value = "";
            rDesc.getCell(c).value = "";
          }

          // Điền dữ liệu tuần thực tế
          for (const wl of logs) {
            const weekNum = wl.week;
            const c = weekNum + 22; // Cột tương ứng tuần
            if (c >= 23 && c <= 74) {
              rScope.getCell(c).value = wl.scope || "";
              rEffort.getCell(c).value = wl.effort || "";
              rDesc.getCell(c).value = wl.description || "";
            }
          }

          // Định dạng styles cho tuần (Scope - chữ in đậm, Effort - số, Desc - chữ thường)
          for (let c = 23; c <= 74; c++) {
            rScope.getCell(c).alignment = { horizontal: "center", vertical: "middle" };
            rScope.getCell(c).font = { bold: true, size: 10, color: { argb: "FF1F4E79" } };
            rScope.getCell(c).fill = {
              type: "pattern",
              pattern: "solid",
              fgColor: { argb: "FFF2F2F2" }
            };

            rEffort.getCell(c).alignment = { horizontal: "center", vertical: "middle" };
            rEffort.getCell(c).font = { bold: true, size: 11, color: { argb: "FF375623" } };
            rEffort.getCell(c).numFmt = "0.0"; // Format số công 1 chữ số thập phân

            rDesc.getCell(c).alignment = { horizontal: "left", vertical: "middle", wrapText: true };
            rDesc.getCell(c).font = { size: 10, italic: true };
          }

          // Thêm viền (Borders) cho toàn bộ block
          const borderStyle: ExcelJS.Border = { style: "thin", color: { argb: "FFD9D9D9" } };
          for (let rOffset = 0; rOffset < 3; rOffset++) {
            const currRow = sheet.getRow(rowIdx + rOffset);
            for (let c = 1; c <= 78; c++) {
              if (c === 75) continue; // Cột trống phân tách
              const cell = currRow.getCell(c);
              cell.border = {
                top: borderStyle,
                bottom: borderStyle,
                left: borderStyle,
                right: borderStyle
              };
            }
          }

          // Phân dòng và điều chỉnh chiều cao
          rScope.height = 20;
          rEffort.height = 20;
          rDesc.height = 25;

          rowIdx += 3;
        }
      }

      onProgress("Đang xuất file Excel...", 90);
      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      });

      const today = new Date();
      const dateStr = `${today.getDate().toString().padStart(2, '0')}${(today.getMonth() + 1).toString().padStart(2, '0')}${today.getFullYear()}`;
      saveAs(blob, `TSS_Backup_DauRa_${dateStr}.xlsx`);
      onProgress("Xuất dữ liệu dự phòng thành công!", 100);
      
    } catch (err) {
      logger.error("exportBackup failed:", err);
      throw err;
    }
  }
}
