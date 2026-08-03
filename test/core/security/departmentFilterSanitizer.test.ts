import { sanitizeDepartmentFilterForRole } from "@core/security/departmentFilterSanitizer";

describe("departmentFilterSanitizer", () => {
  it("allows department filter when user role is Manager", () => {
    expect(sanitizeDepartmentFilterForRole("Manager", "KTDN")).toBe("KTDN");
  });

  it("resets department filter to undefined when user role is UnitManager", () => {
    expect(sanitizeDepartmentFilterForRole("UnitManager", "KTDN")).toBe(undefined);
  });

  it("resets department filter to undefined when user role is Employee", () => {
    expect(sanitizeDepartmentFilterForRole("Employee", "KTDN")).toBe(undefined);
  });

  it("resets department filter to undefined when role is undefined", () => {
    expect(sanitizeDepartmentFilterForRole(undefined, "KTDN")).toBe(undefined);
  });

  it("handles undefined departmentFilter when role is Manager", () => {
    expect(sanitizeDepartmentFilterForRole("Manager", undefined)).toBe(undefined);
  });
});
