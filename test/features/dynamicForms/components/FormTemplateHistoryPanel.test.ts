import * as React from "react";
import { create } from "react-test-renderer";
import { FormTemplateHistoryPanel } from "@features/dynamicForms/components/FormTemplateHistoryPanel/FormTemplateHistoryPanel";

const template = {
  id: 6,
  templateCode: "TMP01",
  name: "Biểu mẫu TMP01",
  action: "Close" as const,
  scope: { type: "Default" as const },
  priority: 100,
  version: 6,
  revisionLabel: "6.0",
  status: "Published" as const,
};

describe("FormTemplateHistoryPanel", () => {
  it("renders revision, status, author, time, and current marker", () => {
    const renderer = create(React.createElement(FormTemplateHistoryPanel, {
      template,
      revisions: [{
        versionId: 3072,
        revisionLabel: "6.0",
        created: "2026-08-10T02:00:00.000Z",
        createdBy: "Nguyễn Văn A",
        isCurrentVersion: true,
        template,
      }],
      isLoading: false,
      onDismiss: jest.fn(),
      onRetry: jest.fn(),
    }));
    const output = JSON.stringify(renderer.toJSON());
    expect(output).toContain("6.0");
    expect(output).toContain("Nguyễn Văn A");
    expect(output).toContain("Hiện tại");
    renderer.unmount();
  });

  it.each([
    { isLoading: true, error: undefined, text: "Đang tải" },
    { isLoading: false, error: "Không có quyền đọc lịch sử", text: "Không có quyền" },
  ])("renders loading and error states", ({ isLoading, error, text }) => {
    const renderer = create(React.createElement(FormTemplateHistoryPanel, {
      template,
      revisions: [],
      isLoading,
      error,
      onDismiss: jest.fn(),
      onRetry: jest.fn(),
    }));
    expect(JSON.stringify(renderer.toJSON())).toContain(text);
    renderer.unmount();
  });
});
