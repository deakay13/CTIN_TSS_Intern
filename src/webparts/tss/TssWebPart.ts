import * as React from "react";
import * as ReactDom from "react-dom";
import { Version } from "@microsoft/sp-core-library";
import { BaseClientSideWebPart } from "@microsoft/sp-webpart-base";
import { type IPropertyPaneConfiguration } from "@microsoft/sp-property-pane";

import Tss from "./Tss";
import type { ITssProps } from "./Tss";
import type { ICurrentUser } from "@core/models";
import { initializeIcons } from "@fluentui/react/lib/Icons";
import { activityLogger } from "@core/services/ActivityLogger";
import { ENV_TSS_ALLOW_MOCK_USER } from "../../config/EnvConfig";
import { MOCK_USER_SESSION_KEY } from "@features/mockUser/constants";
import { registerTssOAuthTest } from "./diagnostics/registerTssOAuthTest";

export interface ITssWebPartProps {
  description?: string;
}

export default class TssWebPart extends BaseClientSideWebPart<ITssWebPartProps> {
  private _currentUser: ICurrentUser | undefined;
  private _disposeOAuthTest: (() => void) | undefined;

  public async onInit(): Promise<void> {
    initializeIcons(undefined, { disableWarnings: true });

    // SPFx doesn't control the HTML host — SharePoint may not include viewport-fit=cover.
    // Without it, env(safe-area-inset-*) returns 0 on iPhone X/11/12/13/14/15 and newer.
    // This must run before React renders so safe-area values are immediately available.
    this._ensureViewportMeta();

    await super.onInit();
    if (typeof window !== "undefined") {
      this._disposeOAuthTest = registerTssOAuthTest(this.context);
    }
  }

  private _ensureViewportMeta(): void {
    if (typeof document === "undefined") return;

    const existing = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    if (!existing) {
      const meta = document.createElement("meta");
      meta.name = "viewport";
      meta.content = "width=device-width, initial-scale=1, viewport-fit=cover";
      document.head.appendChild(meta);
    } else {
      const content = existing.getAttribute("content") ?? "";
      if (!content.includes("viewport-fit")) {
        existing.setAttribute("content", `${content}, viewport-fit=cover`);
      }
    }
  }


  public render(): void {
    if (!this._currentUser) {
      this._currentUser = this.resolveCurrentUser();
    }

    const element: React.ReactElement<ITssProps> = React.createElement(Tss, {
      context: this.context,
      currentUser: this._currentUser,
      realUserEmail: this._currentUser.email,
      requestedMockEmail: this.resolveRequestedMockEmail(),
    });

    ReactDom.render(element, this.domElement);
  }

  protected onDispose(): void {
    this._disposeOAuthTest?.();
    activityLogger.uninstall();
    ReactDom.unmountComponentAtNode(this.domElement);
  }

  protected get dataVersion(): Version {
    return Version.parse("1.0");
  }

  protected getPropertyPaneConfiguration(): IPropertyPaneConfiguration {
    return { pages: [] };
  }

  private resolveCurrentUser(): ICurrentUser {
    const pageUser = this.context.pageContext.user;
    return {
      id: this.context.pageContext.legacyPageContext?.userId as
        | number
        | undefined,
      displayName: pageUser?.displayName ?? "",
      email: pageUser?.email ?? "",
      loginName: pageUser?.loginName ?? "",
    };
  }

  /**
   * Đọc mockUser từ URL (query hoặc hash) và lưu vào sessionStorage để giữ trạng thái
   * giả lập khi điều hướng trong SPA. Việc quyết định có ÁP DỤNG mock hay không (dựa trên
   * quyền admin của người dùng thật) được thực hiện bất đồng bộ ở tầng React (xem Tss.tsx),
   * vì đây là nơi duy nhất có thể gọi được AdmAccessService.
   */
  private resolveRequestedMockEmail(): string | undefined {
    const queryEmail = this.getMockUserEmail();
    if (queryEmail) {
      const normalized = queryEmail.trim().toLowerCase();
      try {
        if (typeof sessionStorage !== "undefined") {
          sessionStorage.setItem(MOCK_USER_SESSION_KEY, normalized);
        }
      } catch (e) {
        console.warn("[TSS] Failed to save mockUser to sessionStorage:", e);
      }
      return normalized;
    }

    if (String(ENV_TSS_ALLOW_MOCK_USER) !== "true") return undefined;

    try {
      if (typeof sessionStorage !== "undefined") {
        const stored = sessionStorage.getItem(MOCK_USER_SESSION_KEY);
        if (stored) return stored.trim().toLowerCase();
      }
    } catch (e) {
      console.warn("[TSS] Failed to read mockUser from sessionStorage:", e);
    }

    return undefined;
  }

  private getMockUserEmail(): string | null {
    if (String(ENV_TSS_ALLOW_MOCK_USER) !== "true") return null;

    const { hostname, pathname, search, hash } = window.location;
    const isAllowedHost =
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      pathname.indexOf("workbench.aspx") > -1;

    if (!isAllowedHost) return null;

    const email = new URLSearchParams(search).get("mockUser");
    if (email) return email;

    if (hash.indexOf("?") > -1) {
      return new URLSearchParams(hash.substring(hash.indexOf("?"))).get(
        "mockUser",
      );
    }

    return null;
  }
}

