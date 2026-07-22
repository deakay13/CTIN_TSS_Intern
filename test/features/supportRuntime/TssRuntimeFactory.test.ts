import {
  TssDataSourceConfigurationError,
  createTssRuntimeFactory,
} from "@features/supportRuntime";

describe("createTssRuntimeFactory", () => {
  it("returns the mock runtime factory for the mock data source", () => {
    expect(createTssRuntimeFactory("mock").dataSource).toBe("mock");
  });

  it("rejects SharePoint until its runtime adapters are implemented", () => {
    expect(() => createTssRuntimeFactory("sharepoint")).toThrow(
      "SharePoint runtime adapters are not available yet",
    );
  });

  it("rejects unsupported data-source values with the accepted options", () => {
    expect(() => createTssRuntimeFactory("memory")).toThrow(
      "Supported values are: mock, sharepoint",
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
