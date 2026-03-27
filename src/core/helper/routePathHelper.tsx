export interface IRouteMetaLike {
  key: string;
  path: string;
}

export function buildRoutePath(route: IRouteMetaLike): string {
  const normalizedPath = route.path.replace(/^\//, "");
  return `${normalizedPath}/*`;
}
