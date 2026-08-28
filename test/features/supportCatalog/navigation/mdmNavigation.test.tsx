import * as React from "react";
import { initializeIcons } from "@fluentui/react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { MemoryRouter, useLocation } from "react-router-dom";

import {
  buildAssetsByProjectPath,
  buildCustomerPath,
  buildProjectPath,
  buildProjectsByCustomerPath,
  buildProjectsByDevicePath,
  parseMdmContextQuery,
  removeMdmContextParams,
} from "../../../../src/features/supportCatalog/navigation/mdmNavigation";
import { useMdmContextQuery } from "../../../../src/features/supportCatalog/viewmodels/useMdmContextQuery";

initializeIcons(undefined, { disableWarnings: true });

describe("MDM navigation URL contracts", () => {
  it("builds encoded Customer and Project drill-down paths from existing routes", () => {
    expect(buildProjectsByCustomerPath(" KH A/B ")).toBe(
      "/support-projects?customerCode=KH+A%2FB",
    );
    expect(buildCustomerPath("KH-001")).toBe(
      "/support-categories?customerCode=KH-001",
    );
    expect(buildAssetsByProjectPath(42)).toBe("/assets?projectId=42");
    expect(buildProjectPath(42)).toBe("/support-projects?projectId=42");
    expect(buildProjectsByDevicePath(21)).toBe("/support-projects?deviceId=21");
  });

  it("falls back to the target screen instead of creating an invalid link", () => {
    expect(buildProjectsByCustomerPath("   ")).toBe("/support-projects");
    expect(buildCustomerPath("   ")).toBe("/support-categories");
    expect(buildAssetsByProjectPath(0)).toBe("/assets");
    expect(buildProjectPath(-1)).toBe("/support-projects");
    expect(buildProjectsByDevicePath(0)).toBe("/support-projects");
  });

  it("parses normalized values and marks malformed owned parameters", () => {
    expect(
      parseMdmContextQuery("?customerCode=%20KH-001%20&projectId=42&deviceId=21"),
    ).toEqual({
      customerCode: "KH-001",
      projectId: 42,
      deviceId: 21,
      invalidCustomerCode: false,
      invalidProjectId: false,
      invalidDeviceId: false,
    });

    expect(
      parseMdmContextQuery("?customerCode=%20&projectId=abc&deviceId=-1"),
    ).toEqual({
      customerCode: undefined,
      projectId: undefined,
      deviceId: undefined,
      invalidCustomerCode: true,
      invalidProjectId: true,
      invalidDeviceId: true,
    });
  });

  it("removes only requested owned parameters and preserves unrelated keys", () => {
    expect(
      removeMdmContextParams(
        "?customerCode=KH-001&projectId=42&view=compact",
        ["projectId"],
      ),
    ).toBe("?customerCode=KH-001&view=compact");
    expect(
      removeMdmContextParams(
        "?customerCode=KH-001&projectId=42&deviceId=21&view=compact",
        ["customerCode", "projectId", "deviceId"],
      ),
    ).toBe("?view=compact");
  });
});

const QueryProbe: React.FC = () => {
  const query = useMdmContextQuery();
  const location = useLocation();

  return (
    <button
      type="button"
      data-search={location.search}
      data-customer={query.customerCode}
      onClick={() => query.clear("customerCode", "projectId")}
    >
      Xóa khách hàng
    </button>
  );
};

describe("useMdmContextQuery", () => {
  it("reads the current query and clears with replace semantics while preserving unknown keys", () => {
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <MemoryRouter
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
          initialEntries={[
            "/support-projects?customerCode=KH-001&projectId=42&view=compact",
          ]}
        >
          <QueryProbe />
        </MemoryRouter>,
      );
    });

    const button = renderer.root.findByType("button");
    expect(button.props["data-customer"]).toBe("KH-001");
    expect(button.props["data-search"]).toBe(
      "?customerCode=KH-001&projectId=42&view=compact",
    );

    act(() => {
      button.props.onClick();
    });

    expect(renderer.root.findByType("button").props["data-search"]).toBe(
      "?view=compact",
    );
  });
});
