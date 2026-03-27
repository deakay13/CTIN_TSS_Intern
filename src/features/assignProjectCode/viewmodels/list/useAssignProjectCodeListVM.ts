import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { useSignalRefresh } from "./useSignalRefresh";
import { sendSignal } from "../../services/FirebaseSignalService";
import AssignProjectCodeService from "../../services/AssignProjectCodeService";
import DepartmentRepository from "../../repositories/DepartmentRepository";
import DepartmentService from "../../services/DepartmentService";
import AssignProjectCodeNotificationService from "../../services/AssignProjectCodeNotificationService";
import type { IAssignProjectCodeNotificationRequest } from "../../services/AssignProjectCodeNotificationService";
import type { IMergedProjectItem } from "../../models/IMergedProjectItem";
import type { ProjectCodeStatus } from "../../models/IProjectCode";
import type { IApproverInfo } from "../../services/DepartmentService";
import type { IEmployeeProfile } from "../../repositories/DepartmentRepository";
import {
  UserRole,
  classifyBodBranch,
  isViewerEmail,
} from "../../config/constants";
import { safeAction, createLogger, buildYearOptions } from "@core/helper";

const logger = createLogger("AssignProjectCodeListVM");

export const useAssignProjectCodeListVM = (
  context: WebPartContext,
  currentUserEmail: string,
) => {
  const serviceRef = React.useRef(new AssignProjectCodeService(context));
  const deptRepoRef = React.useRef(new DepartmentRepository(context));
  const deptServiceRef = React.useRef(new DepartmentService(deptRepoRef.current));
  const notificationRef = React.useRef(
    new AssignProjectCodeNotificationService(context),
  );

  const currentYear = new Date().getFullYear();
  const [year, setYear] = React.useState<number>(currentYear);
  const [mergedItems, setMergedItems] = React.useState<IMergedProjectItem[]>(
    [],
  );
  const [loading, setLoading] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string | null>(null);
  const [warning, setWarning] = React.useState<string | null>(null);

  // ── Role state ───────────────────────────────────────────────────────────────
  const [userRole, setUserRole] = React.useState<string | null>(null);
  const [roleResolved, setRoleResolved] = React.useState(false);
  const [isAlsoLeaderBU, setIsAlsoLeaderBU] = React.useState(false);
  const [userDepartmentCodes, setUserDepartmentCodes] = React.useState<
    string[]
  >([]);
  const [employeeNameMap, setEmployeeNameMap] = React.useState<
    Record<string, string>
  >({});
  const [step2Approvers, setStep2Approvers] = React.useState<IApproverInfo[]>(
    [],
  );
  const [step3Approvers, setStep3Approvers] = React.useState<IApproverInfo[]>(
    [],
  );
  const [userProfile, setUserProfile] = React.useState<IEmployeeProfile | null>(
    null,
  );
  const [viewerEmails, setViewerEmails] = React.useState<string[]>([]);

  const yearOptions = React.useMemo(
    () => buildYearOptions(currentYear),
    [currentYear],
  );

  const buOptions = React.useMemo(() => {
    const buSet = new Set<string>();
    for (const item of mergedItems) {
      if (item.bu) buSet.add(item.bu);
    }
    const bus = Array.from(buSet).sort();
    const options = [
      { value: "", label: "Tất cả BU" },
      ...bus.map((bu) => ({ value: bu, label: bu })),
    ];
    logger.table({ buOptions: options });
    return options;
  }, [mergedItems]);

  // ── Role detection on mount ──────────────────────────────────────────────────
  React.useEffect(() => {
    if (!currentUserEmail) return;
    const deptRepo = deptRepoRef.current;
    const deptService = deptServiceRef.current;
    const normalizedEmail = currentUserEmail.toLowerCase();

    void (async () => {
      const results = await Promise.allSettled([
        deptService.getUserRole(normalizedEmail),
        deptService.getUserDepartmentCodes(normalizedEmail),
        deptService.isUserAlsoLeaderBU(normalizedEmail),
        deptRepo.getAllEmployeeNames(),
        deptRepo.getEmployeeProfile(normalizedEmail),
        deptRepo.getViewerEmails(),
      ]);

      const stepLabels = [
        "getUserRole",
        "getUserDepartmentCodes",
        "isUserAlsoLeaderBU",
        "getAllEmployeeNames",
        "getEmployeeProfile",
        "getViewerEmails",
      ];

      // Log all failures
      results.forEach((r: PromiseSettledResult<unknown>, i: number) => {
        if (r.status === "rejected") {
          logger.error(`${stepLabels[i]} failed:`, r.reason);
        }
      });

      // Extract values with safe fallbacks
      const role = results[0].status === "fulfilled" ? results[0].value : null;
      const deptCodes =
        results[1].status === "fulfilled" ? results[1].value : [];
      const alsoLeader =
        results[2].status === "fulfilled" ? results[2].value : false;
      const nameMap = results[3].status === "fulfilled" ? results[3].value : {};
      const profile =
        results[4].status === "fulfilled" ? results[4].value : null;
      const vEmails =
        results[5].status === "fulfilled" ? results[5].value : [];

      // Viewer override: email nằm trong viewerEmails → ép role = Viewer
      const finalRole = isViewerEmail(normalizedEmail, vEmails)
        ? UserRole.Viewer
        : role;
      setUserRole(finalRole);
      setRoleResolved(true);
      setUserDepartmentCodes(deptCodes);
      setIsAlsoLeaderBU(alsoLeader);
      setEmployeeNameMap(nameMap);
      setUserProfile(profile);
      setViewerEmails(vEmails);

      logger.table({
        email: normalizedEmail,
        detectedRole: role,
        finalRole,
        departmentCodes: deptCodes,
        isAlsoLeaderBU: alsoLeader,
        employeeNameMapCount: Object.keys(nameMap).length,
      });

      // Show UI error only for critical failures (role detection)
      if (results[0].status === "rejected") {
        setError(
          "Không thể xác định quyền người dùng. Vui lòng tải lại trang.",
        );
      }
    })();
  }, [currentUserEmail]);

  // ── Data loading ─────────────────────────────────────────────────────────────
  const load = React.useCallback(async (selectedYear: number) => {
    setLoading(true);
    setError(null);
    setWarning(null);
    const result = await safeAction(
      () => serviceRef.current.getMergedItemsByYear(selectedYear),
      "Tải dữ liệu mã dự án",
    );
    if (!result.success) {
      setError(result.error);
    } else {
      setMergedItems(result.data.items);
      if (result.data.failedBUs.length > 0) {
        setWarning(
          `Không tải được dữ liệu BU: ${result.data.failedBUs.join(", ")}`,
        );
      }
    }
    setLoading(false);
  }, []);

  React.useEffect(() => {
    load(year);
  }, [load, year]);

  // ── Firebase real-time signal refresh ──────────────────────────────────────
  useSignalRefresh(() => load(year), {
    enabled: !!year,
    year,
  });

  const reload = React.useCallback(() => load(year), [load, year]);

  // ── Role-scoped items ────────────────────────────────────────────────────────
  const roleScopedItems = React.useMemo(() => {
    if (!userRole) return []; // Không có role hợp lệ → trả rỗng (chặn truy cập)
    const normalizedEmail = currentUserEmail.toLowerCase();

    // ── Viewer: xem tất cả non-Draft ────────────────────────────────────
    if (userRole === UserRole.Viewer) {
      return mergedItems.filter((item) => item.status !== "Draft");
    }

    // ── Tầng 1: TGĐ / PTGĐ ─────────────────────────────────────────────
    if (userRole === UserRole.TGD || userRole === UserRole.PTGD) {
      return mergedItems.filter(
        (item) =>
          item.status !== "Draft" || // Thấy tất cả non-Draft
          item.authorEmail?.toLowerCase() === normalizedEmail, // Hoặc Draft do chính mình tạo
      );
    }

    // ── Tầng 2: LeaderBU ────────────────────────────────────────────────
    if (userRole === UserRole.LeaderBU) {
      return mergedItems.filter((item) => {
        const isOwnItem = item.authorEmail?.toLowerCase() === normalizedEmail;
        const isInManagedBU = userDepartmentCodes.includes(item.bu); // BU mình quản lý
        if (!isOwnItem && !isInManagedBU) return false; // Không phải của mình & ko thuộc BU mình → loại
        if (
          item.status === "Draft" &&
          item.authorEmail?.toLowerCase() !== normalizedEmail
        )
          return false; // Không thấy Draft của người khác dù cùng BU
        return true;
      });
    }

    // ── Tầng 3: AM (mặc định) ───────────────────────────────────────────
    return mergedItems.filter(
      (item) => item.authorEmail?.toLowerCase() === normalizedEmail, // Chỉ thấy item của chính mình
    );
  }, [mergedItems, userRole, currentUserEmail, userDepartmentCodes]);

  // ── Permissions ──────────────────────────────────────────────────────────────
  const isViewer = userRole === UserRole.Viewer;

  const canEditItem = React.useCallback(
    (item: IMergedProjectItem): boolean => {
      if (!currentUserEmail || isViewer) return false;
      const isAuthor =
        item.authorEmail?.toLowerCase() === currentUserEmail.toLowerCase();

      // Draft / Approved: chỉ creator mới được edit
      if (item.status === "Draft" || item.status === "Approved") {
        return isAuthor;
      }

      // PendingBUApproval / Submitted: creator + LeaderBU cùng BU + TGĐ/PTGĐ kiêm LĐBU cùng BU
      if (
        item.status === "PendingBUApproval" ||
        item.status === "Submitted"
      ) {
        const isLeaderBUInSameBU =
          userRole === UserRole.LeaderBU &&
          userDepartmentCodes.includes(item.bu);
        const isBodActingAsBU =
          (userRole === UserRole.TGD || userRole === UserRole.PTGD) &&
          isAlsoLeaderBU &&
          userDepartmentCodes.includes(item.bu);
        return isAuthor || isLeaderBUInSameBU || isBodActingAsBU;
      }

      return false;
    },
    [currentUserEmail, isViewer, userRole, userDepartmentCodes, isAlsoLeaderBU],
  );

  const canDeleteItem = React.useCallback(
    (item: IMergedProjectItem): boolean => {
      if (!currentUserEmail || isViewer) return false;
      const isAuthor =
        item.authorEmail?.toLowerCase() === currentUserEmail.toLowerCase();
      return isAuthor && (item.status === "Draft" || !item.status);
    },
    [currentUserEmail, isViewer],
  );

  // ── Pending items for approvers ──────────────────────────────────────────────
  const pendingBodItems = React.useMemo(() => {
    // Lớp 1: Chỉ TGĐ/PTGĐ mới có pending items
    if (userRole !== UserRole.TGD && userRole !== UserRole.PTGD) return [];

    // Lớp 2: Lấy items đang chờ BOD duyệt
    let items = roleScopedItems.filter(
      (item) => item.status === "PendingBODApproval",
    );

    // Lớp 3a: PTGĐ → chỉ thấy items thuộc nhánh mình phụ trách
    if (userRole === UserRole.PTGD) {
      items = items.filter((item) => classifyBodBranch(item.budget) === "ptgd");
    }

    // Lớp 3b: TGĐ/PTGĐ kiêm LĐBU → thêm cả items chờ BU duyệt thuộc BU mình
    if (isAlsoLeaderBU) {
      const buPending = roleScopedItems.filter(
        (item) =>
          (item.status === "PendingBUApproval" ||
            item.status === "Submitted") &&
          userDepartmentCodes.includes(item.bu),
      );
      items = [...buPending, ...items]; // BU pending xuất hiện trước BOD pending
    }

    return items;
  }, [roleScopedItems, userRole, isAlsoLeaderBU, userDepartmentCodes]);

  const canApproveBod = React.useMemo(() => {
    if (userRole !== UserRole.TGD && userRole !== UserRole.PTGD) return true;
    if (userRole === UserRole.TGD) return true;
    return false; // PTGD needs per-item check via classifyBodBranch
  }, [userRole]);

  // ── Stat cards ───────────────────────────────────────────────────────────────
  const statCards = React.useMemo(() => {
    if (isViewer) return [];

    // Single-pass counting
    let submitted = 0;
    let approved = 0;
    let rejected = 0;
    let pendingBU = 0;
    let pendingBOD = 0;
    for (const i of roleScopedItems) {
      switch (i.status) {
        case "Submitted":
          submitted++;
          pendingBU++;
          break;
        case "PendingBUApproval":
          pendingBU++;
          submitted++;
          break;
        case "PendingBODApproval":
          submitted++;
          pendingBOD++;
          break;
        case "Approved":
          approved++;
          break;
        case "Rejected":
          rejected++;
          break;
      }
    }

    if (userRole === UserRole.AM) {
      return [
        { key: "submitted" as const, label: "Đã gửi", count: submitted },
        { key: "approved" as const, label: "Đã duyệt", count: approved },
        { key: "rejected" as const, label: "Từ chối", count: rejected },
      ];
    }
    if (userRole === UserRole.LeaderBU) {
      return [
        { key: "submitted" as const, label: "Chờ LĐBU", count: pendingBU },
        { key: "approved" as const, label: "Đã duyệt qua LĐBU", count: pendingBOD + approved },
        { key: "rejected" as const, label: "Từ chối", count: rejected },
      ];
    }
    // TGĐ/PTGĐ
    return [
      { key: "submitted" as const, label: "Chờ TGĐ/PTGĐ", count: pendingBodItems.length },
      { key: "approved" as const, label: "Đã duyệt", count: approved },
      { key: "rejected" as const, label: "Từ chối", count: rejected },
    ];
  }, [roleScopedItems, userRole, isViewer, pendingBodItems]);

  // ── Notification helper ──────────────────────────────────────────────────────
  const sendNotificationSafe = React.useCallback(
    (request: IAssignProjectCodeNotificationRequest) => {
      void notificationRef.current
        .sendNotification(request)
        .catch((err) => logger.error("Notification failed:", err));
    },
    [],
  );

  // ── Approve / Reject handlers ────────────────────────────────────────────────
  const handleApprove = React.useCallback(
    async (item: IMergedProjectItem) => {
      if (!userRole) return;

      // ── Resolve correct userId on TARGET site (cross-site safe) ──
      let currentUserId: number;
      try {
        currentUserId = await serviceRef.current.resolveUserId(currentUserEmail);
      } catch (err) {
        logger.error("[handleApprove] ensureUser failed — không thể xác định người duyệt:", err);
        setError("Không thể xác định người phê duyệt. Vui lòng thử lại.");
        return;
      }

      // PTGĐ permission check for BOD step
      if (item.status === "PendingBODApproval" && userRole === UserRole.PTGD) {
        const hasPermission = await deptServiceRef.current.isUserInBodGroup(
          currentUserEmail,
          item.budget,
        );
        if (!hasPermission) {
          setError(
            "Không có quyền phê duyệt đơn này (ngân sách vượt hạn mức PTGĐ).",
          );
          return;
        }
      }

      // ── Guard: Kiểm tra đơn đã có code hoặc status đã đổi (chống double-approve) ──
      const freshCheck = await safeAction(
        () => serviceRef.current.getCodeById(year, item.id),
        "Kiểm tra trạng thái mã dự án",
      );
      if (freshCheck.success && freshCheck.data) {
        if (freshCheck.data.code) {
          logger.warn(`[handleApprove] Item #${item.id} đã có code "${freshCheck.data.code}", bỏ qua approve.`);
          await reload();
          return;
        }
        if (freshCheck.data.status !== item.status) {
          logger.warn(`[handleApprove] Item #${item.id} status đã đổi: expected="${item.status}", actual="${freshCheck.data.status}", bỏ qua.`);
          await reload();
          return;
        }
      }

      const result = await safeAction(
        () =>
          serviceRef.current.approve(
            year,
            item.id,
            currentUserId,
            userRole,
            item.status as ProjectCodeStatus,
            item.bu,
            item.typeOfBusiness || "",
          ),
        "Phê duyệt",
      );
      if (!result.success) {
        setError(result.error);
        return;
      }

      // ── Send notifications after approval ──
      const approverName =
        userProfile?.name ||
        employeeNameMap[currentUserEmail.toLowerCase()] ||
        currentUserEmail;
      const isBUStep =
        item.status === "PendingBUApproval" || item.status === "Submitted";

      if (isBUStep) {
        // BU approved → notify BOD approvers
        const approverResult = await safeAction(
          () => deptServiceRef.current.getBodApprovers(item.budget),
          "Lấy danh sách người phê duyệt BOD",
        );
        if (!approverResult.success) {
          setWarning(
            "Đã duyệt thành công nhưng không thể lấy danh sách người phê duyệt BOD để gửi thông báo. Vui lòng liên hệ admin.",
          );
        } else if (approverResult.data.length === 0) {
          setWarning(
            "Đã duyệt thành công nhưng không tìm thấy người phê duyệt BOD để gửi thông báo. Vui lòng liên hệ admin.",
          );
        } else {
          sendNotificationSafe({
            id: item.id,
            projectYear: year,
            projectName: item.projectName || item.title,
            customerName: item.investor || "",
            otherCustomer: item.otherCustomer || "",
            requesterName: item.authorName || item.authorEmail || "",
            requesterEmail: item.authorEmail || "",
            bu: item.bu,
            typeOfBusiness: item.typeOfBusiness,
            budget: item.budget,
            procurementMethod: item.procurementMethod,
            description: item.description,
            approvers: approverResult.data,
            status: "PendingBODApproval",
            approvedByName: approverName,
            deptLevel2: userProfile?.deptLevel2,
          });
        }
      } else {
        // BOD approved → notify author & AM
        const notifyRecipients: IApproverInfo[] = [];
        if (item.authorEmail) {
          notifyRecipients.push({
            email: item.authorEmail,
            name: item.authorName || item.authorEmail,
          });
        }

        // Add viewerEmails as notification recipients
        for (const viewerEmail of viewerEmails) {
          const normalizedViewer = viewerEmail.toLowerCase();
          const alreadyAdded = notifyRecipients.some(
            (r) => r.email.toLowerCase() === normalizedViewer,
          );
          if (!alreadyAdded) {
            const viewerName =
              employeeNameMap[normalizedViewer] ||
              normalizedViewer.split("@")[0];
            notifyRecipients.push({
              email: viewerEmail,
              name: viewerName,
            });
          }
        }

        if (notifyRecipients.length > 0) {
          const updatedCode = result.data;
          sendNotificationSafe({
            id: item.id,
            projectYear: year,
            projectName: item.projectName || item.title,
            customerName: item.investor || "",
            otherCustomer: item.otherCustomer || "",
            requesterName: item.authorName || item.authorEmail || "",
            requesterEmail: item.authorEmail || "",
            bu: item.bu,
            typeOfBusiness: item.typeOfBusiness,
            budget: item.budget,
            procurementMethod: item.procurementMethod,
            description: item.description,
            projectCode: updatedCode?.code,
            approvers: notifyRecipients,
            status: "Approved",
            approvedByName: approverName,
            deptLevel2: userProfile?.deptLevel2,
          });

          // LeadershipPeer notification (TGĐ duyệt thì PTGĐ nhận và ngược lại)
          if (userRole === UserRole.TGD || userRole === UserRole.PTGD) {
            void deptServiceRef.current
              .getLeadershipPeerRecipients(userRole, currentUserEmail)
              .then((peers) => {
                if (peers.length > 0) {
                  sendNotificationSafe({
                    id: item.id,
                    projectYear: year,
                    projectName: item.projectName || item.title,
                    customerName: item.investor || "",
                    otherCustomer: item.otherCustomer || "",
                    requesterName: item.authorName || item.authorEmail || "",
                    requesterEmail: item.authorEmail || "",
                    bu: item.bu,
                    typeOfBusiness: item.typeOfBusiness,
                    budget: item.budget,
                    procurementMethod: item.procurementMethod,
                    description: item.description,
                    projectCode: updatedCode?.code,
                    approvers: peers,
                    status: "Approved",
                    approvedByName: approverName,
                    deptLevel2: userProfile?.deptLevel2,
                    notificationVariant: "leadershipPeer",
                  });
                }
              })
              .catch((err) =>
                logger.error("LeadershipPeer notification failed:", err),
              );
          }
        }
      }

      await reload();
      void sendSignal(year, "updated", item.id, currentUserEmail);
    },
    [
      userRole,
      currentUserEmail,
      year,
      context,
      reload,
      userProfile,
      employeeNameMap,
      sendNotificationSafe,
    ],
  );

  const handleReject = React.useCallback(
    async (item: IMergedProjectItem, reason: string) => {
      // ── Resolve correct userId on TARGET site (cross-site safe) ──
      let currentUserId: number;
      try {
        currentUserId = await serviceRef.current.resolveUserId(currentUserEmail);
      } catch (err) {
        logger.error("[handleReject] ensureUser failed — không thể xác định người từ chối:", err);
        setError("Không thể xác định người từ chối. Vui lòng thử lại.");
        return;
      }

      // ── Guard: Kiểm tra đơn đã có code hoặc status đã đổi (chống race condition reject sau approve) ──
      const freshCheck = await safeAction(
        () => serviceRef.current.getCodeById(year, item.id),
        "Kiểm tra trạng thái mã dự án",
      );
      if (freshCheck.success && freshCheck.data) {
        if (freshCheck.data.code) {
          logger.warn(`[handleReject] Item #${item.id} đã có code "${freshCheck.data.code}", bỏ qua reject.`);
          await reload();
          return;
        }
        if (freshCheck.data.status !== item.status) {
          logger.warn(`[handleReject] Item #${item.id} status đã đổi: expected="${item.status}", actual="${freshCheck.data.status}", bỏ qua.`);
          await reload();
          return;
        }
      }

      const result = await safeAction(
        () => serviceRef.current.reject(year, item.id, currentUserId, reason),
        "Từ chối",
      );
      if (!result.success) {
        setError(result.error);
        return;
      }

      // ── Send rejection notification to author ──
      const rejecterName =
        userProfile?.name ||
        employeeNameMap[currentUserEmail.toLowerCase()] ||
        currentUserEmail;
      if (item.authorEmail) {
        sendNotificationSafe({
          id: item.id,
          projectYear: year,
          projectName: item.projectName || item.title,
          customerName: item.investor || "",
          otherCustomer: item.otherCustomer || "",
          requesterName: item.authorName || item.authorEmail || "",
          requesterEmail: item.authorEmail || "",
          bu: item.bu,
          rejectionReason: reason,
          approvers: [
            {
              email: item.authorEmail,
              name: item.authorName || item.authorEmail,
            },
          ],
          status: "Rejected",
          approvedByName: rejecterName,
          deptLevel2: userProfile?.deptLevel2,
        });
      }

      await reload();
      void sendSignal(year, "updated", item.id, currentUserEmail);
    },
    [
      year,
      context,
      reload,
      currentUserEmail,
      userProfile,
      employeeNameMap,
      sendNotificationSafe,
    ],
  );

  // ── Submit status routing ────────────────────────────────────────────────────
  const getSubmitStatus = React.useCallback(
    (budget?: number): ProjectCodeStatus => {
      if (!userRole || userRole === UserRole.AM) return "PendingBUApproval";
      if (userRole === UserRole.LeaderBU) return "PendingBODApproval";
      if (userRole === UserRole.TGD) return "Approved";
      // PTGD
      if (classifyBodBranch(budget) === "ptgd") return "Approved";
      return "PendingBODApproval";
    },
    [userRole],
  );

  return {
    mergedItems: roleScopedItems,
    allItems: mergedItems,
    year,
    setYear,
    yearOptions,
    buOptions,
    loading,
    error,
    warning,
    reload,
    service: serviceRef.current,
    departmentRepo: deptRepoRef.current,
    departmentService: deptServiceRef.current,
    notificationService: notificationRef.current,

    // Role
    userRole,
    roleResolved,
    isAlsoLeaderBU,
    userDepartmentCodes,
    employeeNameMap,
    step2Approvers,
    step3Approvers,
    setStep2Approvers,
    setStep3Approvers,

    // Permissions
    canEditItem,
    canDeleteItem,
    isViewer,
    canApproveBod,
    pendingBodItems,
    statCards,
    getSubmitStatus,

    // Actions
    handleApprove,
    handleReject,
    userProfile,
    sendNotificationSafe,
  };
};

export type UseAssignProjectCodeListVMReturn = ReturnType<
  typeof useAssignProjectCodeListVM
>;
