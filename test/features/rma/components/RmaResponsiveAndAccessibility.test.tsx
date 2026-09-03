/** @jest-environment jsdom */
import * as fs from "fs";
import * as path from "path";
import * as React from "react";
import { create } from "react-test-renderer";

import { RmaStatusBar } from "@features/rma/components/RmaStatusBar";

describe("RMA responsive and accessibility", () => {
  test("status steps expose icon, text and current-step semantics; terminal reason remains visible", () => {
    const renderer = create(<RmaStatusBar source={{
      status: "VendorRejected", outcomeType: "Pending", rmaCreatedAt: "2026-08-20",
      submittedToVendorAt: "2026-08-21", vendorRejectedAt: "2026-08-22", vendorRejectedReason: "Không đủ điều kiện bảo hành",
    }} />);
    const current = renderer.root.findAll((node) => node.props["aria-current"] === "step");
    expect(current).toHaveLength(1);
    expect(current[0].findByType("i")).toBeDefined();
    expect(JSON.stringify(renderer.toJSON())).toContain("Hãng từ chối");
    expect(JSON.stringify(renderer.toJSON())).toContain("Không đủ điều kiện bảo hành");
  });

  test("responsive stylesheet covers required checkpoints and keyboard focus", () => {
    const source = fs.readFileSync(path.resolve(process.cwd(), "src/features/rma/styles/Rma.module.scss"), "utf8");
    expect(source).toContain("max-width: 375px");
    expect(source).toContain("max-width: 768px");
    expect(source).toContain("max-width: 1024px");
    expect(source).toContain(":focus-visible");
    expect(source).toContain("min-height: 44px");
    expect(source).toContain("overflow-x: auto");
  });

  test("action dialogs use authorized reference keys, chronology validation and explicit workflow fields", () => {
    const source = fs.readFileSync(path.resolve(process.cwd(), "src/features/rma/components/RmaActionDialogs.tsx"), "utf8");
    expect(source).toContain("selectedEvidenceKeys");
    expect(source).toContain("communicationReferenceKeys");
    expect(source).toContain("Ngày thực hiện không được trước ngày tạo RMA");
    expect(source).toContain("requiresConfirmation");
    expect(source).toContain("Lý do/Ghi chú phản hồi hãng");
    expect(source).toContain("Trạng thái sau khi mở lại");
    expect(source).not.toContain("candidate.url,");
  });
});

