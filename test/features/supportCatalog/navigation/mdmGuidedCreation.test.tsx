import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { MemoryRouter, useLocation } from "react-router-dom";

import {
  buildCreateDeviceForCustomerNavigation,
  buildCreateProjectForDeviceNavigation,
  buildCreateProjectForCustomerNavigation,
  buildCreateProjectForCustomerAndDeviceNavigation,
  parseMdmGuidedCreationIntent,
  removeMdmGuidedCreationState,
} from "../../../../src/features/supportCatalog/navigation/mdmGuidedCreation";
import { useMdmGuidedCreationIntent } from "../../../../src/features/supportCatalog/viewmodels/useMdmGuidedCreationIntent";

const IntentProbe: React.FC = () => {
  const location = useLocation();
  const { pendingIntent, clearPendingIntent } = useMdmGuidedCreationIntent();
  const state = (location.state || {}) as Record<string, unknown>;
  return (
    <button
      data-kind={pendingIntent ? pendingIntent.kind : "none"}
      data-router-intent={state.mdmGuidedCreationIntent ? "present" : "cleared"}
      data-breadcrumb={state.breadcrumbLabel || ""}
      onClick={clearPendingIntent}
    />
  );
};

describe("MDM guided creation navigation", () => {
  it("builds only valid guided targets in the Customer-to-Device-to-Project order", () => {
    expect(buildCreateDeviceForCustomerNavigation(" KH A/B ")).toEqual({
      path: "/assets",
      state: {
        mdmGuidedCreationIntent: {
          kind: "createDeviceForCustomer",
          customerCode: "KH A/B",
        },
      },
    });
    expect(buildCreateProjectForCustomerAndDeviceNavigation(" KH A/B ", 42)).toEqual({
      path: "/support-projects?customerCode=KH+A%2FB",
      state: {
        mdmGuidedCreationIntent: {
          kind: "createProjectForCustomerAndDevice",
          customerCode: "KH A/B",
          deviceId: 42,
        },
      },
    });
    expect(buildCreateProjectForCustomerNavigation(" KH A/B ")).toEqual({
      path: "/support-projects?customerCode=KH+A%2FB",
      state: {
        mdmGuidedCreationIntent: {
          kind: "createProjectForCustomer",
          customerCode: "KH A/B",
        },
      },
    });
    expect(buildCreateProjectForDeviceNavigation(42)).toEqual({
      path: "/support-projects",
      state: {
        mdmGuidedCreationIntent: {
          kind: "createProjectForDevice",
          deviceId: 42,
        },
      },
    });
    expect(buildCreateDeviceForCustomerNavigation("   ")).toBeUndefined();
    expect(buildCreateProjectForCustomerNavigation("   ")).toBeUndefined();
    expect(buildCreateProjectForCustomerAndDeviceNavigation("KH-001", 0)).toBeUndefined();
    expect(buildCreateProjectForDeviceNavigation(0)).toBeUndefined();
  });

  it("parses only typed intents and removes only the guided state", () => {
    expect(
      parseMdmGuidedCreationIntent({
        mdmGuidedCreationIntent: { kind: "createProjectForCustomerAndDevice", customerCode: "KH-001", deviceId: "42" },
      }),
    ).toBeUndefined();
    expect(
      parseMdmGuidedCreationIntent({
        mdmGuidedCreationIntent: { kind: "createProjectForDevice", deviceId: 42 },
      }),
    ).toEqual({ kind: "createProjectForDevice", deviceId: 42 });
    expect(
      parseMdmGuidedCreationIntent({
        mdmGuidedCreationIntent: { kind: "createProjectForCustomer", customerCode: " KH-001 " },
      }),
    ).toEqual({ kind: "createProjectForCustomer", customerCode: "KH-001" });
    expect(
      removeMdmGuidedCreationState({
        mdmGuidedCreationIntent: { kind: "createProjectForCustomerAndDevice", customerCode: "KH-001", deviceId: 42 },
        breadcrumbLabel: "Giữ lại",
      }),
    ).toEqual({ breadcrumbLabel: "Giữ lại" });
  });

  it("consumes router state once while keeping unrelated state", async () => {
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(
        <MemoryRouter
          initialEntries={[{
            pathname: "/support-projects",
            search: "?customerCode=KH-001",
            state: {
              mdmGuidedCreationIntent: {
                kind: "createProjectForCustomerAndDevice",
                customerCode: "KH-001",
                deviceId: 42,
              },
              breadcrumbLabel: "Giữ lại",
            },
          }]}
        >
          <IntentProbe />
        </MemoryRouter>,
      );
      await Promise.resolve();
    });
    const probe = renderer.root.findByType("button");
    expect(probe.props["data-kind"]).toBe("createProjectForCustomerAndDevice");
    expect(probe.props["data-router-intent"]).toBe("cleared");
    expect(probe.props["data-breadcrumb"]).toBe("Giữ lại");
    act(() => probe.props.onClick());
    expect(renderer.root.findByType("button").props["data-kind"]).toBe("none");
    renderer.unmount();
  });
});
