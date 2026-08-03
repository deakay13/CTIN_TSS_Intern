export interface SafeSuccess<T> {
  success: true;
  data: T;
  error?: undefined;
}

export interface SafeFailure {
  success: false;
  data?: undefined;
  error: string;
}

export type SafeResult<T> = SafeSuccess<T> | SafeFailure;

function isNotFoundError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return err.message.includes("404") || err.message.includes("không tồn tại");
}

export function extractSharePointErrorMessage(err: unknown): string {
  if (!err) return "Đã xảy ra lỗi không xác định.";

  const rawMessage = err instanceof Error ? err.message : String(err);

  // Parse embedded JSON error response from SharePoint OData (e.g. {"error":{"message":{"value":"..."}}})
  const jsonMatch = rawMessage.match(/\{[\s\S]*"error"[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]);
      if (parsed?.error?.message?.value) {
        return parsed.error.message.value;
      }
      if (parsed?.error?.message && typeof parsed.error.message === "string") {
        return parsed.error.message;
      }
    } catch {
      // Fallback if JSON parsing fails
    }
  }

  return rawMessage;
}

function extractMessage(err: unknown): string {
  return extractSharePointErrorMessage(err);
}

export async function safeCall<T>(
  fn: () => Promise<T>,
  fallback: T,
  label?: string,
): Promise<T> {
  try {
    return await fn();
  } catch (err: unknown) {
    if (!isNotFoundError(err) && label) {
      console.log(JSON.stringify({
        warning: label,
        error: extractMessage(err),
      }, null, 2));
    }
    return fallback;
  }
}

export async function safeAction<T>(
  fn: () => Promise<T>,
  label?: string,
): Promise<SafeResult<T>> {
  try {
    const data = await fn();
    return { success: true, data };
  } catch (err: unknown) {
    const error = extractMessage(err);
    if (label) {
      console.log(JSON.stringify({
        action_failed: label,
        error,
      }, null, 2));
    }
    return { success: false, error };
  }
}
