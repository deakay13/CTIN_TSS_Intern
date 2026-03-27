import AssignProjectCodeService from "../../../../src/features/assignProjectCode/services/AssignProjectCodeService";
import type { IProjectCode } from "../../../../src/features/assignProjectCode/models/IProjectCode";
import type { IProject } from "../../../../src/features/assignProjectCode/models/IProject";

const createMockContext = () =>
  ({
    spHttpClient: { get: jest.fn(), post: jest.fn() },
    pageContext: { web: { absoluteUrl: "https://mock.sharepoint.com" } },
  }) as any;

const createCodeItem = (overrides: Partial<IProjectCode> = {}): IProjectCode => ({
  id: 1,
  title: "PRJ-2026-001",
  code: "CTIN-001",
  status: "Draft",
  bu: "BU1",
  projectId: "PRJ-001",
  ...overrides,
});

const createProjectItem = (overrides: Partial<IProject> = {}): IProject => ({
  id: 100,
  title: "Dự án ABC",
  projectName: "Phát triển CRM",
  investor: "XYZ Corp",
  typeOfBusiness: "Phần mềm",
  description: "Mô tả",
  budget: 5000000,
  procurementMethod: "Đấu thầu",
  projectYear: 2026,
  isDeleted: false,
  projectId: "PRJ-001",
  bu: "BU1",
  ...overrides,
});

describe("AssignProjectCodeService", () => {
  let service: AssignProjectCodeService;
  let mockCodeRepo: any;
  let mockProjectRepo: any;

  beforeEach(() => {
    service = new AssignProjectCodeService(createMockContext());
    mockCodeRepo = (service as any).codeRepo;
    mockProjectRepo = (service as any).projectRepo;
  });

  describe("getMergedItemsByYear", () => {
    // Kiểm tra service ghép đúng mã dự án với thông tin project detail tương ứng.
    it("merges code items with project details correctly", async () => {
      const codes: IProjectCode[] = [
        createCodeItem({ id: 1, bu: "BU1", projectId: "PRJ-001" }),
        createCodeItem({ id: 2, bu: "BU2", projectId: "PRJ-002" }),
      ];
      const projects: IProject[] = [
        createProjectItem({ id: 100, projectId: "PRJ-001", projectName: "Dự án A" }),
        createProjectItem({ id: 200, projectId: "PRJ-002", projectName: "Dự án B", bu: "BU2" }),
      ];

      mockCodeRepo.getByYear = jest.fn().mockResolvedValue(codes);
      mockCodeRepo.extractDistinctBUs = jest.fn().mockReturnValue(["BU1", "BU2"]);
      mockProjectRepo.getAllByYear = jest.fn().mockResolvedValue(
        ["BU1", "BU2"].map((bu, i) => ({
          bu,
          status: "fulfilled",
          items: [projects[i]],
        })),
      );

      const result = await service.getMergedItemsByYear(2026);

      expect(result.items).toHaveLength(2);
      expect(result.items[0].projectName).toBe("Dự án A");
      expect(result.items[0].projectDetailId).toBe(100);
      expect(result.items[1].projectName).toBe("Dự án B");
      expect(result.items[1].projectDetailId).toBe(200);
      expect(result.failedBUs).toEqual([]);
    });

    // Xác minh item thiếu projectId vẫn được trả về nhưng không có dữ liệu detail.
    it("handles code without projectId", async () => {
      const codes: IProjectCode[] = [createCodeItem({ id: 1, projectId: "" })];

      mockCodeRepo.getByYear = jest.fn().mockResolvedValue(codes);
      mockCodeRepo.extractDistinctBUs = jest.fn().mockReturnValue(["BU1"]);
      mockProjectRepo.getAllByYear = jest.fn().mockResolvedValue([
        { bu: "BU1", status: "fulfilled", items: [] },
      ]);

      const result = await service.getMergedItemsByYear(2026);

      expect(result.items).toHaveLength(1);
      expect(result.items[0].projectName).toBeUndefined();
      expect(result.items[0].projectDetailId).toBeUndefined();
    });

    // Kiểm tra project detail không khớp sẽ không gắn nhầm dữ liệu vào code item.
    it("handles code with missing project detail", async () => {
      const codes: IProjectCode[] = [
        createCodeItem({ id: 1, projectId: "PRJ-MISSING" }),
      ];

      mockCodeRepo.getByYear = jest.fn().mockResolvedValue(codes);
      mockCodeRepo.extractDistinctBUs = jest.fn().mockReturnValue(["BU1"]);
      mockProjectRepo.getAllByYear = jest.fn().mockResolvedValue([
        {
          bu: "BU1",
          status: "fulfilled",
          items: [createProjectItem({ projectId: "PRJ-OTHER" })],
        },
      ]);

      const result = await service.getMergedItemsByYear(2026);

      expect(result.items).toHaveLength(1);
      expect(result.items[0].projectName).toBeUndefined();
      expect(result.items[0].projectDetailId).toBeUndefined();
    });

    // Xác minh service trả kết quả rỗng khi không có mã dự án nào trong năm.
    it("returns empty array when there are no codes", async () => {
      mockCodeRepo.getByYear = jest.fn().mockResolvedValue([]);
      mockCodeRepo.extractDistinctBUs = jest.fn().mockReturnValue([]);
      mockProjectRepo.getAllByYear = jest.fn().mockResolvedValue([]);

      const result = await service.getMergedItemsByYear(2026);
      expect(result.items).toEqual([]);
      expect(result.failedBUs).toEqual([]);
    });

    // Kiểm tra các BU lỗi khi fetch project detail được gom vào failedBUs.
    it("reports failedBUs when a BU fetch is rejected", async () => {
      const codes: IProjectCode[] = [
        createCodeItem({ id: 1, bu: "BU1", projectId: "PRJ-001" }),
      ];

      mockCodeRepo.getByYear = jest.fn().mockResolvedValue(codes);
      mockCodeRepo.extractDistinctBUs = jest.fn().mockReturnValue(["BU1", "BU3"]);
      mockProjectRepo.getAllByYear = jest.fn().mockResolvedValue([
        { bu: "BU1", status: "fulfilled", items: [createProjectItem()] },
        { bu: "BU3", status: "rejected", items: [] },
      ]);

      const result = await service.getMergedItemsByYear(2026);
      expect(result.failedBUs).toEqual(["BU3"]);
    });
  });

  describe("extractDistinctBUs", () => {
    // Xác minh service chỉ ủy quyền xử lý danh sách BU cho codeRepo.
    it("delegates to codeRepo", () => {
      const items: IProjectCode[] = [createCodeItem({ bu: "BU1" })];
      mockCodeRepo.extractDistinctBUs = jest.fn().mockReturnValue(["BU1"]);

      const result = service.extractDistinctBUs(items);

      expect(mockCodeRepo.extractDistinctBUs).toHaveBeenCalledWith(items);
      expect(result).toEqual(["BU1"]);
    });
  });

  describe("generateProjectCode", () => {
    // Kiểm tra mã dự án được sinh theo đúng format chuẩn của hệ thống.
    it("creates code in format {buNum}{typeAbbr}{yearSuffix}{seq}", async () => {
      mockCodeRepo.getByYear = jest.fn().mockResolvedValue([]);

      const code = await service.generateProjectCode(2026, "BU1", "Hàng hóa");

      expect(code).toBe("1HH26001");
    });

    // Xác minh sequence được tính trên toàn bộ item đã approved, không theo BU.
    it("counts global approved items, not by BU", async () => {
      mockCodeRepo.getByYear = jest.fn().mockResolvedValue([
        createCodeItem({ status: "Approved", code: "1HH26001" }),
        createCodeItem({ status: "Approved", code: "3KI26002" }),
        createCodeItem({ status: "PendingBODApproval", code: "" }),
      ]);

      const code = await service.generateProjectCode(2026, "BU3", "Kinh doanh");

      expect(code).toBe("3KI26003");
    });

    // Kiểm tra typeOfBusiness trống sẽ dùng mã viết tắt dự phòng XX.
    it("falls back to XX when typeOfBusiness is empty", async () => {
      mockCodeRepo.getByYear = jest.fn().mockResolvedValue([]);

      const code = await service.generateProjectCode(2026, "BU1", "");

      expect(code).toBe("1XX26001");
    });

    // Xác minh suffix năm trong mã được lấy đúng từ năm được duyệt.
    it("uses the correct year suffix", async () => {
      mockCodeRepo.getByYear = jest.fn().mockResolvedValue([]);

      const code = await service.generateProjectCode(2025, "BU2", "Kinh doanh");

      expect(code).toBe("2KI25001");
    });

    // Kiểm tra service tách đúng chữ số BU để đưa vào đầu mã dự án.
    it("extracts BU number from BU code correctly", async () => {
      mockCodeRepo.getByYear = jest.fn().mockResolvedValue([]);

      expect(await service.generateProjectCode(2026, "BU3", "Hàng hóa")).toBe("3HH26001");
      expect(await service.generateProjectCode(2026, "BU10", "Hàng hóa")).toBe("1HH26001");
    });

    // Xác minh các item approved nhưng chưa có code sẽ không làm tăng sequence.
    it("does not count items without code", async () => {
      mockCodeRepo.getByYear = jest.fn().mockResolvedValue([
        createCodeItem({ status: "Approved", code: "1HH26001" }),
        createCodeItem({ status: "Approved", code: "" }),
      ]);

      const code = await service.generateProjectCode(2026, "BU2", "Phần mềm");

      expect(code).toBe("2PH26002");
    });
  });

  describe("approve", () => {
    // Kiểm tra approve bỏ qua item đã có code để tránh sinh trùng mã.
    it("skips when item already has code", async () => {
      const existing = createCodeItem({
        id: 10,
        code: "1HH26009",
        status: "Approved",
      });
      mockCodeRepo.getCodeById = jest.fn().mockResolvedValue(existing);
      mockCodeRepo.approveCode = jest.fn();
      const generateSpy = jest.spyOn(service, "generateProjectCode");

      const result = await service.approve(
        2026,
        10,
        99,
        "LeaderBU",
        "PendingBODApproval",
        "BU1",
        "Hang hoa",
      );

      expect(result).toBe(existing);
      expect(mockCodeRepo.approveCode).not.toHaveBeenCalled();
      expect(generateSpy).not.toHaveBeenCalled();
    });

    // Xác minh approve dừng lại khi trạng thái hiện tại đã bị thay đổi trước đó.
    it("skips when current status has changed", async () => {
      const existing = createCodeItem({
        id: 11,
        code: "",
        status: "PendingBODApproval",
      });
      mockCodeRepo.getCodeById = jest.fn().mockResolvedValue(existing);
      mockCodeRepo.approveCode = jest.fn();
      const generateSpy = jest.spyOn(service, "generateProjectCode");

      const result = await service.approve(
        2026,
        11,
        99,
        "LeaderBU",
        "Submitted",
        "BU1",
        "Hang hoa",
      );

      expect(result).toBe(existing);
      expect(mockCodeRepo.approveCode).not.toHaveBeenCalled();
      expect(generateSpy).not.toHaveBeenCalled();
    });

    // Kiểm tra bước duyệt BU chỉ chuyển trạng thái sang chờ BOD phê duyệt.
    it("moves BU step to PendingBODApproval", async () => {
      const existing = createCodeItem({
        id: 12,
        code: "",
        status: "Submitted",
      });
      mockCodeRepo.getCodeById = jest.fn().mockResolvedValue(existing);
      mockCodeRepo.approveCode = jest.fn().mockResolvedValue({
        ...existing,
        status: "PendingBODApproval",
      });

      const result = await service.approve(
        2026,
        12,
        77,
        "LeaderBU",
        "Submitted",
        "BU1",
        "Hang hoa",
      );

      expect(mockCodeRepo.approveCode).toHaveBeenCalledWith(
        2026,
        12,
        "PendingBODApproval",
        {
          approverField: "ApprovedByBUId",
          dateField: "ApprovedByBUDate",
          approverId: 77,
        },
      );
      expect(result.status).toBe("PendingBODApproval");
    });

    // Xác minh bước duyệt BOD sẽ sinh code và đóng item ở trạng thái Approved.
    it("generates code and moves BOD step to Approved", async () => {
      const existing = createCodeItem({
        id: 13,
        code: "",
        status: "PendingBODApproval",
      });
      mockCodeRepo.getCodeById = jest.fn().mockResolvedValue(existing);
      mockCodeRepo.getByYear = jest.fn().mockResolvedValue([]);
      mockCodeRepo.approveCode = jest.fn().mockResolvedValue({
        ...existing,
        code: "1HH26001",
        status: "Approved",
      });

      const result = await service.approve(
        2026,
        13,
        88,
        "TGD",
        "PendingBODApproval",
        "BU1",
        "Hang hoa",
      );

      expect(mockCodeRepo.approveCode).toHaveBeenCalledWith(
        2026,
        13,
        "Approved",
        {
          approverField: "ApprovedByBODId",
          dateField: "ApprovedByBODDate",
          approverId: 88,
          code: "1HH26001",
        },
      );
      expect(result.code).toBe("1HH26001");
      expect(result.status).toBe("Approved");
    });
  });

  describe("createCodeWithAutoApproval", () => {
    // Kiểm tra luồng auto approval tạo item rỗng trước rồi cập nhật code đã sinh.
    it("creates blank code then updates with generated code", async () => {
      const created = createCodeItem({ id: 21, code: "", status: "Draft" });
      const updated = createCodeItem({
        id: 21,
        code: "1HH26001",
        status: "Draft",
      });

      mockCodeRepo.createCode = jest.fn().mockResolvedValue(created);
      mockCodeRepo.updateCode = jest.fn().mockResolvedValue(updated);
      const generateSpy = jest
        .spyOn(service, "generateProjectCode")
        .mockResolvedValue("1HH26001");

      const result = await service.createCodeWithAutoApproval(
        2026,
        { title: "PRJ", bu: "BU1", projectId: "PRJ-001", status: "Approved" },
        "Hang hoa",
      );

      expect(mockCodeRepo.createCode).toHaveBeenCalledWith(2026, {
        title: "PRJ",
        bu: "BU1",
        projectId: "PRJ-001",
        status: "Approved",
        code: "",
      });
      expect(generateSpy).toHaveBeenCalledWith(2026, "BU1", "Hang hoa");
      expect(mockCodeRepo.updateCode).toHaveBeenCalledWith(2026, 21, {
        code: "1HH26001",
      });
      expect(result).toBe(updated);
    });
  });

  describe("updateCodeWithAutoApproval", () => {
    // Xác minh luồng update bỏ qua item nếu code đã tồn tại sẵn.
    it("skips when item already has code", async () => {
      const existing = createCodeItem({
        id: 31,
        code: "2DV26005",
        status: "Approved",
      });
      mockCodeRepo.getCodeById = jest.fn().mockResolvedValue(existing);
      mockCodeRepo.updateCode = jest.fn();
      const generateSpy = jest.spyOn(service, "generateProjectCode");

      const result = await service.updateCodeWithAutoApproval(
        2026,
        31,
        { bu: "BU2", title: "PRJ-2" },
        "Dich vu",
      );

      expect(result).toBe(existing);
      expect(mockCodeRepo.updateCode).not.toHaveBeenCalled();
      expect(generateSpy).not.toHaveBeenCalled();
    });

    // Kiểm tra payload bu được ưu tiên dùng khi cần sinh lại mã dự án.
    it("uses payload bu when provided", async () => {
      const existing = createCodeItem({
        id: 32,
        code: "",
        status: "Draft",
        bu: "BU9",
      });
      const staged = createCodeItem({
        id: 32,
        code: "",
        status: "Draft",
        bu: "BU9",
      });
      const final = createCodeItem({
        id: 32,
        code: "2DV26001",
        status: "Draft",
        bu: "BU9",
      });

      mockCodeRepo.getCodeById = jest.fn().mockResolvedValue(existing);
      mockCodeRepo.updateCode = jest
        .fn()
        .mockResolvedValueOnce(staged)
        .mockResolvedValueOnce(final);
      const generateSpy = jest
        .spyOn(service, "generateProjectCode")
        .mockResolvedValue("2DV26001");

      const result = await service.updateCodeWithAutoApproval(
        2026,
        32,
        { bu: "BU2", title: "PRJ-2" },
        "Dich vu",
      );

      expect(mockCodeRepo.updateCode).toHaveBeenNthCalledWith(1, 2026, 32, {
        bu: "BU2",
        title: "PRJ-2",
        code: "",
      });
      expect(generateSpy).toHaveBeenCalledWith(2026, "BU2", "Dich vu");
      expect(mockCodeRepo.updateCode).toHaveBeenNthCalledWith(2, 2026, 32, {
        code: "2DV26001",
      });
      expect(result).toBe(final);
    });

    // Xác minh service fallback sang BU sau update nếu payload không truyền BU.
    it("falls back to updated bu when payload bu is missing", async () => {
      const existing = createCodeItem({
        id: 33,
        code: "",
        status: "Draft",
        bu: "BU9",
      });
      const staged = createCodeItem({
        id: 33,
        code: "",
        status: "Draft",
        bu: "BU9",
      });
      const final = createCodeItem({
        id: 33,
        code: "9HH26001",
        status: "Draft",
        bu: "BU9",
      });

      mockCodeRepo.getCodeById = jest.fn().mockResolvedValue(existing);
      mockCodeRepo.updateCode = jest
        .fn()
        .mockResolvedValueOnce(staged)
        .mockResolvedValueOnce(final);
      const generateSpy = jest
        .spyOn(service, "generateProjectCode")
        .mockResolvedValue("9HH26001");

      const result = await service.updateCodeWithAutoApproval(
        2026,
        33,
        { title: "PRJ-3" },
        "Hang hoa",
      );

      expect(generateSpy).toHaveBeenCalledWith(2026, "BU9", "Hang hoa");
      expect(result).toBe(final);
    });
  });

  describe("appendChangeLog", () => {
    // Kiểm tra changelog mới được nối thêm vào cuối log hiện có.
    it("appends a new entry to existing log array", async () => {
      const existing = createCodeItem({
        id: 41,
        changeLog: JSON.stringify([
          {
            timestamp: "2026-03-01T00:00:00Z",
            editorName: "Old Editor",
          },
        ]),
      });
      mockCodeRepo.getCodeById = jest.fn().mockResolvedValue(existing);
      mockCodeRepo.updateCode = jest.fn().mockResolvedValue(existing);

      const entry = {
        timestamp: "2026-03-24T00:00:00Z",
        editorName: "New Editor",
      } as any;

      await service.appendChangeLog(2026, 41, entry);

      expect(mockCodeRepo.updateCode).toHaveBeenCalledWith(2026, 41, {
        changeLog: JSON.stringify([
          {
            timestamp: "2026-03-01T00:00:00Z",
            editorName: "Old Editor",
          },
          entry,
        ]),
      });
    });

    // Xác minh service vẫn ghi log mới khi dữ liệu changelog cũ bị lỗi JSON.
    it("recovers when existing changeLog JSON is invalid", async () => {
      const existing = createCodeItem({
        id: 42,
        changeLog: "{not-json",
      });
      mockCodeRepo.getCodeById = jest.fn().mockResolvedValue(existing);
      mockCodeRepo.updateCode = jest.fn().mockResolvedValue(existing);
      const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});

      const entry = {
        timestamp: "2026-03-24T00:00:00Z",
        editorName: "Fallback Editor",
      } as any;

      await service.appendChangeLog(2026, 42, entry);

      expect(mockCodeRepo.updateCode).toHaveBeenCalledWith(2026, 42, {
        changeLog: JSON.stringify([entry]),
      });
      errorSpy.mockRestore();
    });
  });
});
