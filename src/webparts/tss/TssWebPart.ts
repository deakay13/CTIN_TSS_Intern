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

export interface ITssWebPartProps {
  description?: string;
}

export default class TssWebPart extends BaseClientSideWebPart<ITssWebPartProps> {
  private _currentUser: ICurrentUser | undefined;

  public async onInit(): Promise<void> {
    initializeIcons(undefined, { disableWarnings: true });

    // SPFx doesn't control the HTML host — SharePoint may not include viewport-fit=cover.
    // Without it, env(safe-area-inset-*) returns 0 on iPhone X/11/12/13/14/15 and newer.
    // This must run before React renders so safe-area values are immediately available.
    this._ensureViewportMeta();

    return super.onInit();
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
    });

    ReactDom.render(element, this.domElement);
  }

  protected onDispose(): void {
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
    const mockEmail = this.getMockUserEmail();
    if (mockEmail) {
      console.log(`[TSS] Mock mode active. Impersonating: ${mockEmail}`);
      return {
        id: undefined,
        displayName: `Mock User (${mockEmail})`,
        email: mockEmail,
        loginName: `i:0#.f|membership|${mockEmail}`,
      };
    }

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

