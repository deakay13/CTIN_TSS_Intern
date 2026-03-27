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

function extractMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return "Đã xảy ra lỗi không xác định.";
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
