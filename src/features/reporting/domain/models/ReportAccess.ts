export interface IReportAccess {
  readonly email: string;
  readonly displayName: string;
  readonly scope: { readonly all: true };
  readonly canRebuild: true;
}
