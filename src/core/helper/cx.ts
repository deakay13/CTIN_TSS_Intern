export function cx(
  styles: any,
  ...classes: Array<string | null | undefined | false>
) {
  return classes
    .filter(Boolean)
    .map((className) => styles[className as string] || className)
    .join(" ");
}
