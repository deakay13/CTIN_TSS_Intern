export type TssModuleKey = "platform" | "adm" | "mdm" | "sla" | "frm";

export interface ITssRouteMeta<TKey extends string = string> {
  key: TKey;
  path: string;
  label: string;
  icon: string;
  description: string;
  navigationOrder: number;
  showInNavigation?: boolean;
  activePaths?: string[];
}

export interface ITssRouteModule<TKey extends string = string> {
  key: TssModuleKey;
  routes: readonly ITssRouteMeta<TKey>[];
}
