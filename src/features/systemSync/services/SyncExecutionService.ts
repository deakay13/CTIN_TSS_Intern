import ListRepository from "../../../core/repositories/ListRepository";
import { WebPartContext } from "@microsoft/sp-webpart-base";
import { SPHttpClient } from "@microsoft/sp-http";
import {
  ENV_SRM_TARGET_SITE_URL,
  ENV_PROJECT_DETAIL_LIST_PREFIX,
} from "../../../config/EnvConfig";
import DepartmentRepository from "../../../core/repositories/DepartmentRepository";
import CategoryRepository from "../../categories/repositories/CategoryRepository";
import { IRawProjectSync, IRawWorklogSync } from "../models/ISyncData";
import { ICategory } from "../../categories/models/ICategory";
import type { ISPProjectItem, ISPWorklogItem, ISPReportItem } from "../../../core/models";

export interface IBatchRequest {
  url: string;
  method: "POST" | "DELETE" | "GET";
  body?: Record<string, unknown>;
  headers?: Record<string, string>;
}

export interface IBatchResult {
  success: boolean;
  data?: any;
  error?: string;
}

export interface ISyncSummary {
  projectsMatched: number;
  projectsCreated: number;
  worklogsDeleted: number;
  worklogsInserted: number;
  reportsAggregated: number;
  errors: string[];
}

export default class SyncExecutionService {
  private readonly context: WebPartContext;
  private readonly listRepo: ListRepository;
  private readonly deptRepo: DepartmentRepository;
  private readonly categoryRepo: CategoryRepository;
  private readonly projectListTitle: string;
  private readonly worklogListTitle: string;
  private readonly reportsListTitle: string;

  constructor(context: WebPartContext) {
    this.context = context;
    this.listRepo = new ListRepository(context, ENV_SRM_TARGET_SITE_URL);
    this.deptRepo = new DepartmentRepository(context);
    this.categoryRepo = new CategoryRepository(context);
    this.projectListTitle = ENV_PROJECT_DETAIL_LIST_PREFIX || "LST_Projects";
    this.worklogListTitle = "LST_WorkLog";
    this.reportsListTitle = "LST_Reports";
  }

  /**
   * Thực hiện đồng bộ dữ liệu Excel đã bóc tách lên SharePoint
   */
  public async executeSync(
    projects: IRawProjectSync[],
    worklogs: IRawWorklogSync[],
    onProgress: (message: string, percent: number) => void
  ): Promise<ISyncSummary> {
    const summary: ISyncSummary = {
      projectsMatched: 0,
      projectsCreated: 0,
      worklogsDeleted: 0,
      worklogsInserted: 0,
      reportsAggregated: 0,
      errors: []
    };

    try {
      // 1. Phân giải danh sách nhân viên
      onProgress("Đang tải danh sách nhân sự từ hệ thống HRM...", 10);
      const employees = await this.deptRepo.getAllEmployees();
      const uniqueEmpCodes = Array.from(new Set(worklogs.map(w => w.empCode).filter(Boolean)));

      const employeeMap = new Map<string, { email: string; spUserId: number; deptCode?: string }>();

      for (const empCode of uniqueEmpCodes) {
        const email = this.matchEmployeeEmail(empCode, employees);
        if (!email) {
          summary.errors.push(`Không thể map mã nhân viên "${empCode}" với bất kỳ email nào trong LST_Employees`);
          continue;
        }

        try {
          const spUserId = await this.listRepo.ensureUser(email);
          if (!spUserId) {
            summary.errors.push(`Không thể resolve SharePoint User ID cho email: ${email}`);
            continue;
          }

          const profile = await this.deptRepo.getEmployeeProfile(email);
          employeeMap.set(this.stripAccents(empCode).toLowerCase(), {
            email,
            spUserId,
            deptCode: profile?.deptCode
          });
        } catch (err) {
          summary.errors.push(`Lỗi khi phân giải nhân sự ${email}: ${err.message || err}`);
        }
      }

      // 2. Phân giải dự án
      onProgress("Đang đồng bộ danh mục dự án...", 25);
      const categories = await this.categoryRepo.getAll();
      const existingProjects = await this.listRepo.getAllItems<ISPProjectItem>(this.projectListTitle, {
        select: ["Id", "ProjectCode", "ProjectInternalCode", "ProjectName", "MembersId", "LeaderId", "TechnologiesId", "AM"]
      });

      const depts = await this.deptRepo.getAllDepartments();
      const buDepts = depts.filter(d => d.Code && d.Code.startsWith("BU"));

      for (const p of projects) {
        // 2a. BU: Giữ nguyên text thô từ Excel
        if (!p.bu || !p.bu.trim()) {
          summary.errors.push(`[Cảnh báo] Dự án "${p.name}" (Mã: ${p.code}): BU bị để trống.`);
          p.bu = "";
        } else {
          p.bu = p.bu.trim();
        }

        // 2b. AM: Chuẩn hóa thành định dạng email
        p.am = this.matchAMEmail(p.am);
      }

      const projectMap = new Map<string, number>(); // Excel project code (lower) -> SharePoint ID
      const projectTechnologiesMap = new Map<string, number[]>(); // Excel project code (lower) -> List of technology IDs
      const existingInternalCodes = new Set<string>();

      existingProjects.forEach(p => {
        if (p.ProjectInternalCode) {
          existingInternalCodes.add(p.ProjectInternalCode.toUpperCase());
        }
      });

      const projRequests: IBatchRequest[] = [];
      const projectEntityTypeName = await this.listRepo.ensureListItemEntityType(this.projectListTitle);
      const projectsToCreate: typeof projects = [];
      const projRequestMeta: { type: "CREATE" | "UPDATE"; projectCode: string; name: string; existingId?: number }[] = [];

      for (const p of projects) {
        // Thu thập toàn bộ thành viên tham gia từ các dòng worklog của dự án này trong file Excel
        const projWorklogs = worklogs.filter(w => w.projCode?.toLowerCase() === p.code.toLowerCase());
        const memberIdsSet = new Set<number>();
        let leaderId: number | null = null;

        for (const wl of projWorklogs) {
          const empInfo = employeeMap.get(this.stripAccents(wl.empCode).toLowerCase());
          if (empInfo) {
            memberIdsSet.add(empInfo.spUserId);
            // Kiểm tra nếu vai trò khớp là PM/Leader/Phụ trách
            if (this.isLeaderRole(wl.role) && !leaderId) {
              leaderId = empInfo.spUserId;
            }
          }
        }

        // Tìm dự án hiện tại trên SharePoint khớp Tên dự án (ProjectName)
        const matchedExisting = existingProjects.find(ep =>
          ep.ProjectName && ep.ProjectName.trim().toLowerCase() === p.name.trim().toLowerCase()
        );

        if (matchedExisting) {
          // Lưu vào projectMap để worklog khớp được
          projectMap.set(p.code.toLowerCase(), matchedExisting.Id);

          const techIds = this.extractLookupIds(matchedExisting.TechnologiesId);
          projectTechnologiesMap.set(p.code.toLowerCase(), techIds);

          // Xác định leader hiện tại hoặc leader mới
          const effectiveLeaderId = (typeof matchedExisting.LeaderId === "number" ? matchedExisting.LeaderId : matchedExisting.LeaderId?.Id) || leaderId;

          // Lấy danh sách thành viên hiện tại của dự án trên SharePoint
          const currentMemberIds: number[] = Array.isArray(matchedExisting.MembersId)
            ? matchedExisting.MembersId
            : matchedExisting.MembersId?.results || [];

          // Tìm các thành viên mới chưa có trong dự án hiện tại
          // Loại bỏ leader ra khỏi danh sách members (leader và member tách biệt)
          const newMemberIds = Array.from(memberIdsSet).filter(id =>
            !currentMemberIds.includes(id) && id !== effectiveLeaderId
          );

          // Kiểm tra xem cần cập nhật không
          const needUpdateMembers = newMemberIds.length > 0;
          const needUpdateLeader = !(typeof matchedExisting.LeaderId === "number" ? matchedExisting.LeaderId : matchedExisting.LeaderId?.Id) && leaderId;
          // Nếu leader mới được gán và đang nằm trong members cũ → cần xóa khỏi members
          const leaderInOldMembers = needUpdateLeader && leaderId && currentMemberIds.includes(leaderId);
          const needUpdateAm = p.am && (matchedExisting.AM || "").trim().toLowerCase() !== p.am.toLowerCase();

          if (needUpdateMembers || needUpdateLeader || leaderInOldMembers || needUpdateAm) {
            const updateBody: Record<string, unknown> = {
              __metadata: { type: projectEntityTypeName }
            };

            if (needUpdateMembers || leaderInOldMembers) {
              // Gộp members cũ + mới, loại bỏ leader
              const mergedMembers = [...currentMemberIds, ...newMemberIds]
                .filter(id => id !== effectiveLeaderId);
              updateBody.MembersId = { results: mergedMembers };
            }

            if (needUpdateLeader) {
              updateBody.LeaderId = leaderId;
            }

            if (needUpdateAm) {
              updateBody.AM = p.am;
            }

            projRequests.push({
              url: this.listRepo.buildListItemEndpoint(this.projectListTitle, matchedExisting.Id),
              method: "POST" as const,
              body: updateBody,
              headers: {
                "Accept": "application/json;odata=verbose",
                "Content-Type": "application/json;odata=verbose",
                "OData-Version": "3.0",
                "X-HTTP-Method": "MERGE",
                "IF-MATCH": "*"
              }
            });
            projRequestMeta.push({ type: "UPDATE", projectCode: p.code, name: p.name, existingId: matchedExisting.Id });
          }
        } else {
          // Dự án chưa tồn tại -> Thêm vào danh sách tạo mới
          projectsToCreate.push(p);

          const internalCode = this.generateInternalCode(p.bu, p.am, p.startDate, existingInternalCodes);
          const milestoneId = this.findCategoryId("Giai đoạn", p.stage, categories);
          const progressId = this.findCategoryId("Giai đoạn", p.currentProgress, categories);
          const statusId = this.findCategoryId("Kết quả dự án", p.result, categories);
          const techIds = this.findTechnologyIds(p.technologies, categories);

          projectTechnologiesMap.set(p.code.toLowerCase(), techIds);

          const body: Record<string, unknown> = {
            __metadata: { type: projectEntityTypeName },
            ProjectName: p.name,
            // Không lấy cột mã dự án bất kỳ nào ở file excel sang ProjectCode của SharePoint
            ProjectInternalCode: internalCode,
            Description: p.description || p.name,
            Customer: p.customer || "",
            BusinessUnit: p.bu || "",
            AM: p.am || "",
            StartDate: p.startDate,
            MilestoneId: milestoneId,
            ProgressId: progressId,
            StatusId: statusId,
            CurrentProgress: p.currentProgress || ""
          };

          if (techIds.length > 0) {
            body.TechnologiesId = { results: techIds };
          }
          // Leader không nằm trong danh sách Members (2 trường tách biệt)
          if (leaderId) {
            memberIdsSet.delete(leaderId);
            body.LeaderId = leaderId;
          }
          if (memberIdsSet.size > 0) {
            body.MembersId = { results: Array.from(memberIdsSet) };
          }

          projRequests.push({
            url: this.listRepo.buildListItemsEndpoint(this.projectListTitle),
            method: "POST" as const,
            body,
            headers: {
              "Accept": "application/json;odata=verbose",
              "Content-Type": "application/json;odata=verbose",
              "OData-Version": "3.0"
            }
          });
          projRequestMeta.push({ type: "CREATE", projectCode: p.code, name: p.name });
        }
      }

      summary.projectsMatched = projects.length - projectsToCreate.length;

      if (projRequests.length > 0) {
        onProgress(`Đang cập nhật danh mục dự án (${projRequests.length} yêu cầu)...`, 40);

        let globalIdx = 0;
        const projChunks = this.chunkArray(projRequests, 50);
        for (const chunk of projChunks) {
          const results = await this.executeBatchChunk(chunk);
          results.forEach((r) => {
            const meta = projRequestMeta[globalIdx++];
            if (meta.type === "CREATE") {
              if (r.success) {
                const createdId = r.data?.Id || r.data?.d?.Id;
                if (createdId) {
                  projectMap.set(meta.projectCode.toLowerCase(), createdId);
                  summary.projectsCreated++;
                }
              } else {
                summary.errors.push(`Không thể tạo dự án "${meta.name}": ${r.error}`);
              }
            } else if (meta.type === "UPDATE") {
              if (!r.success) {
                summary.errors.push(`Không thể cập nhật thành viên cho dự án "${meta.name}" (ID ${meta.existingId}): ${r.error}`);
              }
            }
          });
        }
      }

      // 3. Xoá cũ (Clear-before-write)
      onProgress("Đang dọn dẹp các worklog trùng lặp cũ...", 60);
      const uniqueCombos = this.getUniqueWorklogCombos(worklogs, employeeMap);
      if (uniqueCombos.length > 0) {
        // Query toàn bộ worklog cũ của các cặp này
        const oldWorklogIds: number[] = [];
        const queryChunks = this.chunkArray(uniqueCombos, 15);

        for (const chunk of queryChunks) {
          const filterParts = chunk.map(c =>
            `(Employee/EMail eq '${c.email}' and Week eq ${c.week} and Year eq ${c.year})`
          );
          const filter = filterParts.join(" or ");
          const oldItems = await this.listRepo.getAllItems<ISPWorklogItem>(this.worklogListTitle, {
            select: ["Id"],
            filter
          });
          oldWorklogIds.push(...oldItems.map(i => i.Id));
        }

        if (oldWorklogIds.length > 0) {
          const deleteRequests: IBatchRequest[] = oldWorklogIds.map(id => ({
            url: this.listRepo.buildListItemEndpoint(this.worklogListTitle, id),
            method: "DELETE" as const,
            headers: {
              "IF-MATCH": "*",
              "X-HTTP-Method": "DELETE"
            }
          }));

          const deleteChunks = this.chunkArray(deleteRequests, 80);
          for (const chunk of deleteChunks) {
            const results = await this.executeBatchChunk(chunk);
            results.forEach(r => {
              if (r.success) summary.worklogsDeleted++;
            });
          }
        }
      }

      // 4. Ghi mới (Batch Insert Worklogs)
      onProgress(`Đang import ${worklogs.length} worklog mới vào hệ thống...`, 75);
      const worklogEntityTypeName = await this.listRepo.ensureListItemEntityType(this.worklogListTitle);
      const worklogRequests: IBatchRequest[] = [];
      const validWorklogsToInsert: IRawWorklogSync[] = [];

      // Tìm tuần lớn nhất (gần nhất) cho từng cặp nhân sự - dự án/hoạt động để chỉ ghi NextPlan/Risk/Recommendation vào dòng đó
      const latestWorklogTimeMap = new Map<string, number>();
      for (const w of worklogs) {
        const projKey = (w.projCode || "CHUA_CO_MA").toLowerCase();
        const empKey = w.empCode ? this.stripAccents(w.empCode).toLowerCase() : "";
        const key = `${empKey}-${projKey}`;
        const timeVal = w.year * 100 + w.week;
        const currentMax = latestWorklogTimeMap.get(key) || 0;
        if (timeVal > currentMax) {
          latestWorklogTimeMap.set(key, timeVal);
        }
      }

      for (const w of worklogs) {
        const empInfo = employeeMap.get(this.stripAccents(w.empCode).toLowerCase());
        if (!empInfo) continue;

        let projectId: number | null = null;
        let projectTechIds: number[] = [];
        if (w.activityType === "PROJECT" && w.projCode) {
          projectId = projectMap.get(w.projCode.toLowerCase()) || null;
          projectTechIds = projectTechnologiesMap.get(w.projCode.toLowerCase()) || [];
        }

        const activityStr = w.activityType === "PROJECT" ? "Project" :
          w.activityType === "LEARNING" ? "Learning" :
            w.activityType === "SEMINAR" ? "Seminar" : "Other";

        const description = w.description;

        // Lookup Giai đoạn (Progress) từ danh mục cho worklog
        const phaseId = this.findCategoryId("Giai đoạn", w.stage, categories);
        // Lookup Kết quả dự án (Status) từ danh mục cho worklog
        const wlStatusId = this.findCategoryId("Kết quả dự án", w.result, categories);
        // Lookup Phạm vi công việc (WorklogScope) - multi-value
        const scopeIds = this.findScopeIds(w.scope, categories);

        const projKey = (w.projCode || "CHUA_CO_MA").toLowerCase();
        const empKey = w.empCode ? this.stripAccents(w.empCode).toLowerCase() : "";
        const key = `${empKey}-${projKey}`;
        const timeVal = w.year * 100 + w.week;
        const isLatest = timeVal === latestWorklogTimeMap.get(key);

        const body: Record<string, unknown> = {
          __metadata: { type: worklogEntityTypeName },
          Week: w.week,
          Year: w.year,
          ActivityType: activityStr,
          Effort: w.effort,
          Description: description || "(Trống)",
          CurrentProgress: w.currentProgress || "",
          NextPlan: isLatest ? (w.nextPlan || "") : "",
          Risk: isLatest ? (w.risk || "") : "",
          Recommendation: isLatest ? (w.recommendation || "") : "",
          EmployeeId: empInfo.spUserId
        };

        if (projectId) {
          body.ProjectId = projectId;
        }
        if (phaseId) {
          body.ProgressId = phaseId;
        }
        if (wlStatusId) {
          body.StatusId = wlStatusId;
        }
        if (scopeIds.length > 0) {
          body.WorklogScopeId = { results: scopeIds };
        }
        if (projectTechIds.length > 0) {
          body.CategoryId = {
            __metadata: { type: "Collection(Edm.Int32)" },
            results: projectTechIds
          };
        }

        worklogRequests.push({
          url: this.listRepo.buildListItemsEndpoint(this.worklogListTitle),
          method: "POST" as const,
          body,
          headers: {
            "Accept": "application/json;odata=verbose",
            "Content-Type": "application/json;odata=verbose",
            "OData-Version": "3.0"
          }
        });
        validWorklogsToInsert.push(w);
      }

      if (worklogRequests.length > 0) {
        const insertChunks = this.chunkArray(worklogRequests, 80);
        for (let i = 0; i < insertChunks.length; i++) {
          const chunk = insertChunks[i];
          const results = await this.executeBatchChunk(chunk);
          results.forEach((r, idx) => {
            if (r.success) {
              summary.worklogsInserted++;
            } else {
              const wl = validWorklogsToInsert[i * 80 + idx];
              summary.errors.push(`Lỗi import worklog cho ${wl.empCode} tuần ${wl.week}: ${r.error}`);
            }
          });
        }
      }

      // 5. Tính toán & tổng hợp báo cáo tuần (Aggregations)
      onProgress("Đang tính toán tổng hợp báo cáo tuần (LST_Reports)...", 90);
      const reportEntityTypeName = await this.listRepo.ensureListItemEntityType(this.reportsListTitle);

      // Tải gộp các báo cáo tuần (LST_Reports) và worklogs hiện có để tránh N+1 queries
      const existingReportsMap = new Map<string, number>(); // Key: email-week-year -> ReportId
      const worklogsByComboMap = new Map<string, { ActivityType: string; Effort: number }[]>(); // Key: email-week-year -> Worklogs

      if (uniqueCombos.length > 0) {
        const queryChunks = this.chunkArray(uniqueCombos, 15);
        for (const chunk of queryChunks) {
          const filterParts = chunk.map(c =>
            `(Employee/EMail eq '${c.email}' and Week eq ${c.week} and Year eq ${c.year})`
          );
          const filter = filterParts.join(" or ");

          // 5a. Query reports in bulk
          try {
            const reports = await this.listRepo.getAllItems<ISPReportItem>(this.reportsListTitle, {
              select: ["Id", "Week", "Year", "Employee/EMail"],
              expand: ["Employee"],
              filter
            });
            reports.forEach(r => {
              const email = (r.Employee?.EMail || "").toLowerCase();
              const key = `${email}-${r.Week}-${r.Year}`;
              existingReportsMap.set(key, r.Id);
            });
          } catch (err) {
            console.error("[SyncExecutionService] Bulk fetch reports chunk failed:", err);
          }

          // 5b. Query worklogs in bulk
          try {
            const items = await this.listRepo.getAllItems<ISPWorklogItem>(this.worklogListTitle, {
              select: ["ActivityType", "Effort", "Employee/EMail", "Week", "Year"],
              expand: ["Employee"],
              filter
            });
            items.forEach(item => {
              const email = (item.Employee?.EMail || "").toLowerCase();
              const key = `${email}-${item.Week}-${item.Year}`;
              const list = worklogsByComboMap.get(key) || [];
              list.push({
                ActivityType: item.ActivityType || "Project",
                Effort: item.Effort || 0
              });
              worklogsByComboMap.set(key, list);
            });
          } catch (err) {
            console.error("[SyncExecutionService] Bulk fetch worklogs chunk failed:", err);
          }
        }
      }

      for (const combo of uniqueCombos) {
        try {
          const key = `${combo.email.toLowerCase()}-${combo.week}-${combo.year}`;
          const mine = worklogsByComboMap.get(key) || [];

          if (mine.length === 0) continue;

          const projectCount = mine.filter(w => w.ActivityType === "Project").length;
          const learningCount = mine.filter(w => w.ActivityType === "Learning").length;
          const seminarCount = mine.filter(w => w.ActivityType === "Seminar").length;
          const otherCount = mine.filter(w => w.ActivityType === "Other").length;
          const totalWorklog = mine.length;
          const totalEffort = mine.reduce((sum, w) => sum + (w.Effort || 0), 0);

          const reportPayload: Record<string, unknown> = {
            Week: combo.week,
            Year: combo.year,
            Title: `W${combo.week}-${combo.year}-${combo.email}`,
            Department: combo.deptCode || "",
            ProjectCount: projectCount,
            LearnigCount: learningCount,
            SeminarCount: seminarCount,
            OtherCount: otherCount,
            TotalWorklog: totalWorklog,
            TotalEffort: totalEffort
          };

          const existingId = existingReportsMap.get(key);

          if (existingId !== undefined) {
            await this.listRepo.updateItem(this.reportsListTitle, existingId, reportPayload);
          } else {
            const body: Record<string, unknown> = {
              __metadata: { type: reportEntityTypeName },
              ...reportPayload,
              EmployeeId: combo.spUserId
            };
            await this.listRepo.addItem(this.reportsListTitle, body);
          }
          summary.reportsAggregated++;
        } catch (err) {
          summary.errors.push(`Lỗi khi tổng hợp báo cáo cho ${combo.email} tuần ${combo.week}: ${err.message || err}`);
        }
      }

      onProgress("Đồng bộ dữ liệu thành công!", 100);
    } catch (err) {
      console.error("[SyncExecutionService] Sync execution failed:", err);
      summary.errors.push(`Lỗi nghiêm trọng trong quá trình đồng bộ: ${err.message || err}`);
      onProgress("Quá trình đồng bộ thất bại.", 100);
    }

    return summary;
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  private stripAccents(str: string): string {
    if (!str) return "";
    return str
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D");
  }

  private normalizeString(str: string): string {
    if (!str) return "";
    return this.stripAccents(str).trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  }

  private matchEmployeeEmail(empCode: string, employees: { email: string; name: string }[]): string | null {
    if (!empCode) return null;
    const trimmed = empCode.trim().toLowerCase();

    // 0. Nếu đã là email đầy đủ, thử tìm trực tiếp trong danh sách nhân viên
    if (trimmed.includes("@")) {
      const directMatch = employees.find(e => e.email.toLowerCase() === trimmed);
      if (directMatch) return directMatch.email;
    }

    const cleanCode = this.stripAccents(empCode).trim().toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!cleanCode) return null;

    // 1. Khớp chính xác với phần tiền tố email (ví dụ: "khoith" -> "khoith@ctin.vn", loại bỏ ký tự phi chữ số như dấu chấm)
    const matchByPrefix = employees.find(e => {
      const prefix = e.email.split("@")[0].toLowerCase().replace(/[^a-z0-9]/g, "");
      return prefix === cleanCode;
    });
    if (matchByPrefix) return matchByPrefix.email;

    // 2. Khớp bằng cách loại bỏ số cuối (ví dụ: "khoith2" -> tìm "khoith")
    const codeWithoutTrailingDigits = cleanCode.replace(/\d+$/, "");
    if (codeWithoutTrailingDigits && codeWithoutTrailingDigits !== cleanCode) {
      const matchByStripped = employees.find(e => {
        const prefix = e.email.split("@")[0].toLowerCase().replace(/[^a-z0-9]/g, "");
        return prefix === codeWithoutTrailingDigits;
      });
      if (matchByStripped) return matchByStripped.email;
    }

    // 3. Khớp theo tên nhân viên (bỏ dấu) nếu mã trùng khớp với tên
    const matchByName = employees.find(e => {
      const cleanName = this.stripAccents(e.name).toLowerCase().replace(/[^a-z0-9]/g, "");
      return cleanName === cleanCode;
    });
    if (matchByName) return matchByName.email;

    return null;
  }

  private generateInternalCode(
    bu: string,
    am: string,
    startDateStr: string | null,
    existingCodes: Set<string>
  ): string {
    const cleanBu = this.stripAccents(bu || "BU");
    const cleanAm = this.stripAccents(am || "AM");
    
    let normBu = cleanBu.trim().replace(/\s+/g, "").toUpperCase();
    if (normBu === "VIETLOT") {
      normBu = "BU";
    } else {
      normBu = normBu.slice(0, 5);
    }
    
    let amPrefix = cleanAm.trim().split("@")[0].replace(/\s+/g, "").toUpperCase();
    if (amPrefix === "VIETLOT") {
      amPrefix = "VIETLOT";
    } else {
      amPrefix = amPrefix.slice(0, 10);
    }

    let yearCode = "26";
    if (startDateStr) {
      const d = new Date(startDateStr);
      if (!isNaN(d.getTime())) {
        yearCode = String(d.getFullYear()).slice(-2);
      }
    }

    const prefix = `${normBu}${amPrefix}${yearCode}`;

    for (let seq = 1; seq <= 999; seq++) {
      const code = `${prefix}${String(seq).padStart(3, "0")}`;
      if (!existingCodes.has(code)) {
        existingCodes.add(code);
        return code;
      }
    }

    return `${prefix}${String(Math.floor(Math.random() * 900) + 100)}`;
  }

  private findCategoryId(group: string, value: string, categories: ICategory[]): number | null {
    if (!value) return null;
    const match = categories.find(c =>
      c.group?.toLowerCase() === group.toLowerCase() &&
      c.title?.trim().toLowerCase() === value.trim().toLowerCase()
    );
    return match ? match.id : null;
  }

  private findTechnologyIds(value: string, categories: ICategory[]): number[] {
    if (!value) return [];
    const parts = value.split(/[,;\+]/).map(p => p.trim().toLowerCase()).filter(Boolean);
    const ids: number[] = [];
    for (const part of parts) {
      const match = categories.find(c =>
        c.group?.toLowerCase() === "công nghệ" &&
        c.title?.trim().toLowerCase() === part
      );
      if (match) ids.push(match.id);
    }
    return ids;
  }

  private findScopeIds(value: string, categories: ICategory[]): number[] {
    if (!value) return [];
    const parts = value.split(/[,;\s]+/).map(p => p.trim().toUpperCase()).filter(Boolean);
    const ids: number[] = [];
    for (const part of parts) {
      const match = categories.find(c =>
        c.group?.toLowerCase() === "phạm vi công việc" &&
        c.title?.trim().toUpperCase() === part
      );
      if (match) ids.push(match.id);
    }
    return ids;
  }
  private getUniqueWorklogCombos(
    worklogs: IRawWorklogSync[],
    employeeMap: Map<string, { email: string; spUserId: number; deptCode?: string }>
  ): { email: string; spUserId: number; week: number; year: number; deptCode?: string }[] {
    const map = new Map<string, { email: string; spUserId: number; week: number; year: number; deptCode?: string }>();

    for (const w of worklogs) {
      const empInfo = employeeMap.get(this.stripAccents(w.empCode).toLowerCase());
      if (!empInfo) continue;

      const key = `${empInfo.email.toLowerCase()}-${w.week}-${w.year}`;
      if (!map.has(key)) {
        map.set(key, {
          email: empInfo.email,
          spUserId: empInfo.spUserId,
          week: w.week,
          year: w.year,
          deptCode: empInfo.deptCode
        });
      }
    }
    return Array.from(map.values());
  }

  private chunkArray<T>(arr: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < arr.length; i += size) {
      chunks.push(arr.slice(i, i + size));
    }
    return chunks;
  }

  private async executeBatchChunk(
    requests: IBatchRequest[]
  ): Promise<IBatchResult[]> {
    if (requests.length === 0) return [];

    const results: IBatchResult[] = [];
    // Xử lý tuần tự từng nhóm nhỏ (5 request) để tránh SharePoint throttle (429/503)
    const microChunks = this.chunkArray(requests, 5);

    for (const microChunk of microChunks) {
      const promises = microChunk.map(req => {
        const headers: Record<string, string> = {
          ...req.headers
        };
        if (req.method === "DELETE") {
          headers["X-HTTP-Method"] = "DELETE";
          headers["IF-MATCH"] = "*";
        }

        return this.context.spHttpClient.post(
          req.url,
          SPHttpClient.configurations.v1,
          {
            headers,
            body: req.body ? JSON.stringify(req.body) : undefined
          }
        );
      });

      const responses = await Promise.all(promises);

      for (let i = 0; i < responses.length; i++) {
        const response = responses[i];
        if (!response.ok) {
          // Retry 1 lần nếu bị throttle (429) hoặc server busy (503)
          if (response.status === 429 || response.status === 503) {
            const retryAfter = parseInt(response.headers.get("Retry-After") || "2", 10);
            await this.delay(retryAfter * 1000);
            try {
              const retryReq = microChunk[i];
              const retryHeaders: Record<string, string> = { ...retryReq.headers };
              if (retryReq.method === "DELETE") {
                retryHeaders["X-HTTP-Method"] = "DELETE";
                retryHeaders["IF-MATCH"] = "*";
              }
              const retryResp = await this.context.spHttpClient.post(
                retryReq.url,
                SPHttpClient.configurations.v1,
                {
                  headers: retryHeaders,
                  body: retryReq.body ? JSON.stringify(retryReq.body) : undefined
                }
              );
              if (retryResp.ok) {
                const text = await retryResp.text();
                try {
                  const data = text && text.trim().length > 0 ? JSON.parse(text) : {};
                  results.push({ success: true, data });
                } catch (e) {
                  results.push({ success: true, data: {} });
                }
                continue;
              }
            } catch (retryErr) {
              // Retry thất bại, tiếp tục ghi nhận lỗi bên dưới
            }
          }
          const text = await response.text();
          results.push({ success: false, error: `Mã lỗi ${response.status}. ${text}` });
        } else {
          const text = await response.text();
          try {
            const data = text && text.trim().length > 0 ? JSON.parse(text) : {};
            results.push({ success: true, data });
          } catch (e) {
            results.push({ success: true, data: {} });
          }
        }
      }

      // Delay nhỏ giữa các micro-chunk để tránh throttle
      if (microChunks.indexOf(microChunk) < microChunks.length - 1) {
        await this.delay(200);
      }
    }

    return results;
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private extractLookupIds(field: any): number[] {
    if (!field) return [];
    if (Array.isArray(field)) {
      return field
        .map((entry: any) => (typeof entry === "object" ? entry.Id ?? entry.ID : Number(entry)))
        .filter((id: any): id is number => typeof id === "number" && !isNaN(id) && id > 0);
    }
    if (Array.isArray(field.results)) {
      return field.results
        .map((entry: any) => (typeof entry === "object" ? entry.Id ?? entry.ID : Number(entry)))
        .filter((id: any): id is number => typeof id === "number" && !isNaN(id) && id > 0);
    }
    if (typeof field === "object" && (field.Id || field.ID)) {
      const id = field.Id ?? field.ID;
      return typeof id === "number" ? [id] : [];
    }
    const num = Number(field);
    if (!isNaN(num) && num > 0) return [num];
    return [];
  }

  private isLeaderRole(role?: string): boolean {
    if (!role) return false;
    const norm = this.stripAccents(role).toLowerCase();
    return (
      norm.includes("pm") ||
      norm.includes("lead") ||
      norm.includes("quan tri") ||
      norm.includes("chu nhiem") ||
      norm.includes("chu tri") ||
      norm.includes("truong") ||
      norm.includes("phu trach")
    );
  }

  private matchAMEmail(amText: string): string {
    if (!amText) return "";
    const trimmed = amText.trim();
    if (!trimmed) return "";

    // Nếu đã là email thì chuẩn hóa về chữ thường
    if (trimmed.includes("@")) {
      return trimmed.toLowerCase();
    }

    // Nếu không chứa @, mặc định chuyển thành chữ thường, loại bỏ khoảng trắng và thêm đuôi @ctin.vn
    const cleanPrefix = trimmed.toLowerCase().replace(/\s+/g, "");
    return `${cleanPrefix}@ctin.vn`;
  }
}
