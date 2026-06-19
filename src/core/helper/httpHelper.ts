import { SPHttpClient, SPHttpClientResponse, ISPHttpClientOptions } from "@microsoft/sp-http";

export interface IRetryOptions {
  maxRetries?: number;
  timeoutMs?: number;
  delayMs?: number;
}

const DEFAULT_OPTIONS: IRetryOptions = {
  maxRetries: 2,
  timeoutMs: 15000,
  delayMs: 1000,
};

async function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Wraps an `spHttpClient` call with a forced timeout and an automatic retry mechanism.
 * Retry occurs for 5xx server errors, 429 Too Many Requests, and Timeouts.
 * Pass an AbortSignal to cancel the request (e.g., when a component unmounts).
 */
export async function fetchWithRetryAndTimeout(
  spHttpClient: SPHttpClient,
  url: string,
  method: "GET" | "POST",
  options?: ISPHttpClientOptions,
  retryOpts?: IRetryOptions,
  signal?: AbortSignal,
): Promise<SPHttpClientResponse> {
  const config = { ...DEFAULT_OPTIONS, ...retryOpts };
  let attempt = 0;

  while (attempt <= config.maxRetries!) {
    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    const isLastAttempt = attempt === config.maxRetries;

    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(
        () => reject(new Error("Timeout")),
        config.timeoutMs,
      );
    });

    const fetchOptions: ISPHttpClientOptions = signal
      ? { ...options, signal } as ISPHttpClientOptions
      : (options ?? {});

    const fetchPromise =
      method === "GET"
        ? spHttpClient.get(url, SPHttpClient.configurations.v1, fetchOptions)
        : spHttpClient.post(url, SPHttpClient.configurations.v1, fetchOptions);

    try {
      const response = await Promise.race([fetchPromise, timeoutPromise]) as SPHttpClientResponse;

      // Thành công, hoặc lỗi do Client (VD: 400 Bad Request, 403 Forbidden, 404 Not Found) thì không nên Retry vì Retry cũng vô dụng.
      // Ngoại trừ 408 Request Timeout và 429 Too Many Requests thì vẫn retry.
      if (
        response.ok ||
        (response.status >= 400 &&
          response.status < 500 &&
          response.status !== 429 &&
          response.status !== 408)
      ) {
        return response;
      }

      // Nếu là lỗi 5xx hệ thống SharePoint hoặc 429, ta sẽ retry.
      if (isLastAttempt) {
        return response;
      }

      console.warn(
        `[httpHelper] Request ${method} ${url} trả về ${response.status}. Đang thử lại (Retry ${attempt + 1}/${config.maxRetries})...`,
      );
    } catch (err: any) {
      if (err.name === "AbortError") throw err; // Không retry khi bị abort

      const isTimeout = err.message === "Timeout";

      if (isLastAttempt) {
        if (isTimeout) {
          throw new Error(
            `Máy chủ phản hồi quá chậm, thao tác đã bị huỷ sau ${config.timeoutMs! / 1000} giây. Vui lòng kiểm tra kết nối mạng và thử lại.`,
          );
        }
        throw err;
      }

      console.warn(
        `[httpHelper] Lỗi mạng khi gọi ${method} ${url}: ${err.message}. Đang thử lại (Retry ${attempt + 1}/${config.maxRetries})...`,
        err,
      );
    }

    attempt++;
    if (attempt <= config.maxRetries!) {
      await delay(config.delayMs!);
    }
  }

  throw new Error("Unexpected end of fetchWithRetryAndTimeout");
}
