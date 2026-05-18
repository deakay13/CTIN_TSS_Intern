/**
 * Scroll to the first validation error field in a form.
 * Looks for elements with data-field attribute matching the error key,
 * or falls back to label text matching.
 *
 * @param errors - Record of field key → error message
 */
export function scrollToFirstError(errors: Record<string, string>): void {
  const firstKey = Object.keys(errors).find((k) => !!errors[k]);
  if (!firstKey) return;

  // Strategy 1: Find by data-field attribute
  let el = document.querySelector(`[data-field="${firstKey}"]`);

  // Strategy 2: Find by aria-invalid input inside a fieldGroup
  if (!el) {
    el = document.querySelector(`.fieldError, [class*="fieldError"]`);
  }

  // Strategy 3: Find error message text that's visible
  if (!el) {
    const errorMessages = document.querySelectorAll(
      '[class*="fieldError"], [class*="Error"]',
    );
    for (const msg of Array.from(errorMessages)) {
      if (msg.textContent?.includes(errors[firstKey])) {
        el = msg.closest('[class*="fieldGroup"]') || msg;
        break;
      }
    }
  }

  if (el) {
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    // Focus the input inside if possible
    const input = el.querySelector(
      "input, textarea, select, button",
    ) as HTMLElement;
    if (input?.focus) {
      setTimeout(() => input.focus(), 400);
    }
  }
}
