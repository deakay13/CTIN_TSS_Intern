/** @jest-environment jsdom */
import * as React from "react";
import { create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";

const useRmaAccessMock = jest.fn();

jest.mock("@features/rma", () => {
  const actual = jest.requireActual("@features/rma");
  return {
    ...actual,
    useRmaAccess: () => useRmaAccessMock(),
    RmaRoutePage: (props: { rmaCaseId?: number; deviceId?: number }) => (
      <div data-rma-route="true" data-rma-id={props.rmaCaseId} data-device-id={props.deviceId} />
    ),
  };
});

import { RmaAssetsRoute } from "../../../../../src/webparts/tss/composition/rma/RmaAssetsRoute";

const grantedAccess = {
  isLoading: false,
  access: { can: () => true },
  reload: jest.fn(),
};

const renderAt = (entry: string) => create(
  <MemoryRouter initialEntries={[entry]}>
    <RmaAssetsRoute runtime={{} as any} assetsElement={<div data-assets-route="true" />} />
  </MemoryRouter>,
);

describe("RMA assets query composition", () => {
  beforeEach(() => useRmaAccessMock.mockReturnValue(grantedAccess));

  test("keeps the existing Assets route when section is not RMA", () => {
    const renderer = renderAt("/assets");
    expect(renderer.root.findAll((node) => node.props["data-assets-route"] === "true")).toHaveLength(1);
    expect(renderer.root.findAll((node) => node.props["data-rma-route"] === "true")).toHaveLength(0);
  });

  test.each([
    ["/assets?section=rma", undefined, undefined],
    ["/assets?section=rma&rmaId=12", 12, undefined],
    ["/assets?deviceId=501&section=rma", undefined, 501],
  ])("maps %s to the canonical RMA route", (entry, expectedRmaId, expectedDeviceId) => {
    const renderer = renderAt(entry);
    const route = renderer.root.find((node) => node.props["data-rma-route"] === "true");
    expect(route.props["data-rma-id"]).toBe(expectedRmaId);
    expect(route.props["data-device-id"]).toBe(expectedDeviceId);
  });

  test("rejects an invalid detail id without rendering RMA data", () => {
    const renderer = renderAt("/assets?section=rma&rmaId=invalid");
    expect(JSON.stringify(renderer.toJSON())).toContain("Mã hồ sơ RMA trên đường dẫn không hợp lệ");
    expect(renderer.root.findAll((node) => node.props["data-rma-route"] === "true")).toHaveLength(0);
  });

  test("denies actors without rma.read", () => {
    useRmaAccessMock.mockReturnValue({
      isLoading: false,
      access: { can: () => false },
      reload: jest.fn(),
    });
    const renderer = renderAt("/assets?section=rma");
    expect(JSON.stringify(renderer.toJSON())).toContain("Bạn không có quyền truy cập vào RMA của hệ thống TSS.");
  });

  test("renders unified page loading state while checking access", () => {
    useRmaAccessMock.mockReturnValue({
      isLoading: true,
      access: undefined,
      reload: jest.fn(),
    });
    const renderer = renderAt("/assets?section=rma");
    expect(JSON.stringify(renderer.toJSON())).toContain("Đang tải dữ liệu hồ sơ RMA...");
  });

  test("renders error state when access check fails", () => {
    useRmaAccessMock.mockReturnValue({
      isLoading: false,
      error: "Không thể tải quyền RMA.",
      access: undefined,
      reload: jest.fn(),
    });
    const renderer = renderAt("/assets?section=rma");
    expect(JSON.stringify(renderer.toJSON())).toContain("Không thể tải quyền RMA.");
  });
});
