import {
  TssDataSourceConfigurationError,
  createTssRuntimeFactory,
} from "@features/supportRuntime";

describe("createTssRuntimeFactory", () => {
  it("returns the mock runtime factory for the mock data source", () => {
    expect(createTssRuntimeFactory("mock").dataSource).toBe("mock");
  });

  it("returns the SLA hybrid runtime without enabling all SharePoint modules", () => {
    expect(createTssRuntimeFactory("sla-hybrid").dataSource).toBe("sla-hybrid");
  });

  it("rejects SharePoint until its runtime adapters are implemented", () => {
    expect(() => createTssRuntimeFactory("sharepoint")).toThrow(
      "cross-module adapters are not available yet",
    );
  });

  it("rejects unsupported data-source values with the accepted options", () => {
    expect(() => createTssRuntimeFactory("memory")).toThrow(
      "Supported values are: mock, sla-hybrid, sharepoint",
    );
  });

  it("includes the invalid data-source value in its configuration error", () => {
    try {
      createTssRuntimeFactory("memory");
      fail("Expected a configuration error");
    } catch (error) {
      expect(error).toBeInstanceOf(TssDataSourceConfigurationError);
      expect((error as Error).message).toContain("memory");
    }
  });
});
