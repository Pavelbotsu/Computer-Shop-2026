// Server-side error log line (Lab 10). In the cloud the function log is the only place to see why
// an operation failed, but it must never contain a password, a connection string, a cookie or an
// OAuth token. One JSON line per failure: operation name, error class, driver/ORM code and a
// short, redacted message - never the raw error object (it can carry request headers or the
// full connection config).

const MAX_MESSAGE = 300;

// Anything that looks like a URL with credentials or a secret-bearing parameter.
const URL_WITH_SCHEME = /\b[a-z][a-z0-9+.-]*:\/\/[^\s'"<>]+/gi;
const SECRET_PAIR = /\b(password|secret|token|cookie|authorization)\s*[=:]\s*[^\s,;'"]+/gi;

export interface LoggedError {
  name: string;
  code?: string;
  message: string;
}

export function redact(text: string): string {
  return text.replace(URL_WITH_SCHEME, "[redacted-url]").replace(SECRET_PAIR, "$1=[redacted]");
}

export function describeError(error: unknown): LoggedError {
  if (error instanceof Error) {
    const code = (error as { code?: unknown }).code;
    return {
      name: error.name,
      ...(typeof code === "string" || typeof code === "number" ? { code: String(code) } : {}),
      message: redact(error.message).slice(0, MAX_MESSAGE),
    };
  }
  return { name: typeof error, message: redact(String(error)).slice(0, MAX_MESSAGE) };
}

export function logServerError(operation: string, error: unknown): void {
  console.error(JSON.stringify({ level: "error", operation, ...describeError(error) }));
}
