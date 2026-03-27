import ProjectCodeRepository from "../../../../src/features/assignProjectCode/repositories/ProjectCodeRepository";
import type { IProjectCode } from "../../../../src/features/assignProjectCode/models/IProjectCode";

const createMockContext = () =>
  ({
    spHttpClient: { get: jest.fn(), post: jest.fn() },
    pageContext: { web: { absoluteUrl: "https://mock.sharepoint.com" } },
  }) as any;

const createMockCodeItem = (overrides: Record<string, any> = {}): Record<string, any> => ({
  Id: 1,
  Title: "PRJ-2026-001",
  Code: "CTIN-001",
  Status: "Draft",
  BU: "BU1",
  ProjectId: "PRJ-001",
  ApprovedByBU: null,
  ApprovedByBUDate: null,
  ApprovedByBOD: null,
  ApprovedByBODDate: null,
  RejectedBy: null,
  RejectionReason: null,
  Created: "2026-03-01T00:00:00Z",
  Modified: "2026-03-01T00:00:00Z",
  ...overrides,
});

describe("ProjectCodeRepository", () => {
  let repo: ProjectCodeRepository;

  beforeEach(() => {
    repo = new ProjectCodeRepository(createMockContext());
  });

  describe("extractDistinctBUs", () => {
    // Kiểm tra repository chỉ trả về các BU duy nhất và đã được sắp xếp.
    it("nên trích xuất BU duy nhất và sắp xếp", () => {
      const items: IProjectCode[] = [
        { id: 1, title: "A", code: "", status: "Draft", bu: "BU3", projectId: "" },
        { id: 2, title: "B", code: "", status: "Draft", bu: "BU1", projectId: "" },
        { id: 3, title: "C", code: "", status: "Draft", bu: "BU3", projectId: "" },
        { id: 4, title: "D", code: "", status: "Draft", bu: "BU1", projectId: "" },
        { id: 5, title: "E", code: "", status: "Draft", bu: "BU2", projectId: "" },
      ];

      const result = repo.extractDistinctBUs(items);
      expect(result).toEqual(["BU1", "BU2", "BU3"]);
    });

    // Xác minh hàm trả về mảng rỗng khi không có item đầu vào.
    it("nên trả mảng rỗng khi không có items", () => {
      expect(repo.extractDistinctBUs([])).toEqual([]);
    });

    // Kiểm tra các item không có BU sẽ bị bỏ qua khỏi kết quả.
    it("nên bỏ qua items không có BU", () => {
      const items: IProjectCode[] = [
        { id: 1, title: "A", code: "", status: "Draft", bu: "", projectId: "" },
        { id: 2, title: "B", code: "", status: "Draft", bu: "BU1", projectId: "" },
      ];

      expect(repo.extractDistinctBUs(items)).toEqual(["BU1"]);
    });
  });

  describe("mapProjectCode (via private access)", () => {
    // Kiểm tra mapper chuyển đúng dữ liệu SharePoint sang model domain.
    it("nên map đúng SP fields sang domain model", () => {
      const mapper = (repo as any).mapProjectCode;
      const result = mapper(createMockCodeItem());

      expect(result).toEqual({
        id: 1,
        title: "PRJ-2026-001",
        code: "CTIN-001",
        status: "Draft",
        bu: "BU1",
        projectId: "PRJ-001",
        approvedByBU: undefined,
        approvedByBUDate: undefined,
        approvedByBOD: undefined,
        approvedByBODDate: undefined,
        rejectedBy: undefined,
        rejectionReason: undefined,
        created: "2026-03-01T00:00:00Z",
        modified: "2026-03-01T00:00:00Z",
      });
    });

    // Xác minh mapper fallback sang trạng thái mặc định khi Status trống.
    it("nên dùng default status khi Status rỗng", () => {
      const mapper = (repo as any).mapProjectCode;
      const result = mapper(createMockCodeItem({ Status: "" }));
      expect(result.status).toBe("Draft");
    });

    // Kiểm tra mapper dựng đúng thông tin người duyệt BU khi field tồn tại.
    it("nên map user khi có ApprovedByBU", () => {
      const mapper = (repo as any).mapProjectCode;
      const result = mapper(
        createMockCodeItem({
          ApprovedByBU: { Id: 10, Title: "Leader BU1", EMail: "leader@ctin.vn" },
          ApprovedByBUDate: "2026-03-05T10:00:00Z",
        })
      );

      expect(result.approvedByBU).toEqual({
        id: 10,
        title: "Leader BU1",
        displayName: "Leader BU1",
        email: "leader@ctin.vn",
      });
      expect(result.approvedByBUDate).toBe("2026-03-05T10:00:00Z");
    });

    // Xác minh id được chuẩn hóa về 0 khi SharePoint không trả dữ liệu.
    it("nên handle ID = 0 hoặc missing", () => {
      const mapper = (repo as any).mapProjectCode;
      const result = mapper(createMockCodeItem({ Id: undefined, ID: undefined }));
      expect(result.id).toBe(0);
    });

    // Kiểm tra Title rỗng được normalize thành chuỗi rỗng an toàn.
    it("nên handle Title rỗng", () => {
      const mapper = (repo as any).mapProjectCode;
      const result = mapper(createMockCodeItem({ Title: null }));
      expect(result.title).toBe("");
    });
  });
});
