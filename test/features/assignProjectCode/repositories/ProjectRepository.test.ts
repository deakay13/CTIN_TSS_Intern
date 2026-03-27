import ProjectRepository from "../../../../src/features/assignProjectCode/repositories/ProjectRepository";

const createMockContext = () =>
  ({
    spHttpClient: { get: jest.fn(), post: jest.fn() },
    pageContext: { web: { absoluteUrl: "https://mock.sharepoint.com" } },
  }) as any;

const createMockProjectItem = (
  bu: string,
  overrides: Record<string, any> = {},
) => ({
  Id: 1,
  Title: "Du an ABC",
  ProjectName: "Phat trien he thong CRM",
  Investor: "Cong ty XYZ",
  OtherCustomer: "",
  TypeOfBusiness: "Phan mem",
  Description: "Mo ta du an",
  Budget: 5000000,
  ProcurementMethod: "Dau thau",
  ProjectYear: 2026,
  IsDeleted: false,
  AM: { Id: 5, Title: "Nguyen Van A", EMail: "a@ctin.vn" },
  ProjectId: "PRJ-001",
  SCCCode: "SCC-001",
  Created: "2026-03-01T00:00:00Z",
  Modified: "2026-03-01T00:00:00Z",
  ...overrides,
});

describe("ProjectRepository", () => {
  let repo: ProjectRepository;

  beforeEach(() => {
    repo = new ProjectRepository(createMockContext());
  });

  describe("mapProject (via private access)", () => {
    // Kiểm tra mapper chuyển đúng dữ liệu SharePoint sang project domain hiện tại.
    it("maps SP fields sang domain model hien tai", () => {
      const mapper = (repo as any).mapProject;
      const result = mapper(createMockProjectItem("BU1"), "BU1");

      expect(result).toEqual({
        id: 1,
        title: "Du an ABC",
        projectName: "Phat trien he thong CRM",
        investor: "Cong ty XYZ",
        otherCustomer: "",
        typeOfBusiness: "Phan mem",
        description: "Mo ta du an",
        budget: 5000000,
        procurementMethod: "Dau thau",
        projectYear: 2026,
        isDeleted: false,
        am: {
          id: 5,
          title: "Nguyen Van A",
          displayName: "Nguyen Van A",
          email: "a@ctin.vn",
        },
        projectId: "PRJ-001",
        sccCode: "SCC-001",
        bu: "BU1",
        created: "2026-03-01T00:00:00Z",
        modified: "2026-03-01T00:00:00Z",
      });
    });

    // Xác minh otherCustomer được giữ nguyên khi nguồn có giá trị.
    it("maps otherCustomer khi co gia tri", () => {
      const mapper = (repo as any).mapProject;
      const result = mapper(
        createMockProjectItem("BU1", { OtherCustomer: "Khach hang A" }),
        "BU1",
      );

      expect(result.otherCustomer).toBe("Khach hang A");
    });

    // Kiểm tra otherCustomer fallback về chuỗi rỗng khi nguồn là null.
    it("returns empty otherCustomer khi field null", () => {
      const mapper = (repo as any).mapProject;
      const result = mapper(
        createMockProjectItem("BU1", { OtherCustomer: null }),
        "BU1",
      );

      expect(result.otherCustomer).toBe("");
    });

    // Xác minh Budget dạng chuỗi vẫn được chuyển thành number.
    it("converts Budget sang number", () => {
      const mapper = (repo as any).mapProject;
      const result = mapper(
        createMockProjectItem("BU1", { Budget: "3000000" }),
        "BU1",
      );

      expect(result.budget).toBe(3000000);
      expect(typeof result.budget).toBe("number");
    });

    // Kiểm tra Budget không hợp lệ sẽ được đưa về 0 an toàn.
    it("returns budget = 0 khi Budget khong phai so", () => {
      const mapper = (repo as any).mapProject;
      const result = mapper(
        createMockProjectItem("BU1", { Budget: null }),
        "BU1",
      );

      expect(result.budget).toBe(0);
    });

    // Xác minh mapper normalize các biến thể IsDeleted về boolean đúng.
    it("normalizes IsDeleted dung", () => {
      const mapper = (repo as any).mapProject;

      expect(mapper(createMockProjectItem("BU1", { IsDeleted: true }), "BU1").isDeleted).toBe(true);
      expect(mapper(createMockProjectItem("BU1", { IsDeleted: false }), "BU1").isDeleted).toBe(false);
      expect(mapper(createMockProjectItem("BU1", { IsDeleted: 1 }), "BU1").isDeleted).toBe(true);
      expect(mapper(createMockProjectItem("BU1", { IsDeleted: 0 }), "BU1").isDeleted).toBe(false);
      expect(mapper(createMockProjectItem("BU1", { IsDeleted: "true" }), "BU1").isDeleted).toBe(true);
      expect(mapper(createMockProjectItem("BU1", { IsDeleted: "1" }), "BU1").isDeleted).toBe(true);
    });

    // Kiểm tra mapper không tạo thông tin AM khi field AM là null.
    it("handles AM = null", () => {
      const mapper = (repo as any).mapProject;
      const result = mapper(
        createMockProjectItem("BU1", { AM: null }),
        "BU1",
      );

      expect(result.am).toBeUndefined();
    });

    // Xác minh BU trên domain model luôn lấy từ tham số truyền vào.
    it("gan dung BU parameter", () => {
      const mapper = (repo as any).mapProject;
      const result = mapper(createMockProjectItem("BU5"), "BU5");

      expect(result.bu).toBe("BU5");
    });

    // Kiểm tra mapper cấp default an toàn khi dữ liệu nguồn thiếu field.
    it("handles missing fields voi defaults", () => {
      const mapper = (repo as any).mapProject;
      const result = mapper({ Id: 99 }, "BU1");

      expect(result.id).toBe(99);
      expect(result.title).toBe("");
      expect(result.projectName).toBe("");
      expect(result.investor).toBe("");
      expect(result.otherCustomer).toBe("");
      expect(result.budget).toBe(0);
      expect(result.sccCode).toBe("");
      expect(result.projectId).toBe("");
    });
  });
});
