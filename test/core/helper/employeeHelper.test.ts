import { getEmployeeDisplayName, getHrmEmployeeDisplayName } from "@core/helper/employeeHelper";

describe("getEmployeeDisplayName", () => {
  it("ưu tiên FullName đồng bộ của TSS_Employees", () => {
    expect(getEmployeeDisplayName({
      Title: "Tên cũ",
      FullName: "Nguyễn Văn Minh",
      Account: { Title: "nguyen van minh" },
    })).toBe("Nguyễn Văn Minh");
  });

  it("ưu tiên giá trị có dấu khi FullName chưa được đồng bộ dấu", () => {
    expect(getEmployeeDisplayName({
      Title: "Nguyễn Tiến Đạt",
      FullName: "Nguyen Tien Dat HRM",
    })).toBe("Nguyễn Tiến Đạt");
  });

  it("dùng lần lượt Title, tên tài khoản và fallback khi thiếu FullName", () => {
    expect(getEmployeeDisplayName({ Title: "Lê Văn Vụ" })).toBe("Lê Văn Vụ");
    expect(getEmployeeDisplayName({ Account: { Title: "Le Van Vu" } })).toBe("Le Van Vu");
    expect(getEmployeeDisplayName(undefined, " user@ctin.vn ")).toBe("user@ctin.vn");
  });

  it("ưu tiên Title có dấu của LST_Employees trước tên tài khoản", () => {
    expect(getHrmEmployeeDisplayName({
      Title: "Nguyễn Bá Đức",
      Account: { Title: "Nguyen Ba Duc" },
    })).toBe("Nguyễn Bá Đức");
  });
});
