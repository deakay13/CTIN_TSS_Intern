import {
  TssDataSourceConfigurationError,
  createTssRuntimeFactory,
} from "@features/supportRuntime";

describe("createTssRuntimeFactory", () => {
  it("returns the mock runtime factory for the mock data source", () => {
    expect(createTssRuntimeFactory("mock", { hostname: "localhost" }).dataSource).toBe("mock");
  });

  it("rejects the mock runtime outside local development", () => {
    expect(() => createTssRuntimeFactory("mock", { hostname: "ctinhn.sharepoint.com" }))
      .toThrow("chỉ được phép");
  });

  it("returns the composed SharePoint runtime factory for the SharePoint data source", () => {
    expect(createTssRuntimeFactory("sharepoint").dataSource).toBe("sharepoint");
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
