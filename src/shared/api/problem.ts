/**
 * RFC 7807 problem details — the backend's error contract
 * (GlobalExceptionHandler returns application/problem+json).
 */
export interface ProblemDetails {
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  /** Bean-validation failures: ["field: message", ...] */
  errors?: string[];
}

export class ApiError extends Error {
  readonly status: number;
  readonly title: string;
  readonly detail: string;
  readonly fieldErrors: string[];

  constructor(status: number, problem: ProblemDetails | null) {
    const detail = problem?.detail ?? `Request failed with status ${status}.`;
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.title = problem?.title ?? 'Error';
    this.detail = detail;
    this.fieldErrors = problem?.errors ?? [];
  }

  get isAuthError(): boolean {
    return this.status === 401;
  }

  /**
   * Backend quirk (verified): role-denied requests surface as 500 because the
   * catch-all exception handler swallows AccessDeniedException before the
   * AccessDeniedHandler runs. Treat 403 and generic 500 on role-gated
   * endpoints as a possible permission problem.
   */
  get maybeForbidden(): boolean {
    return this.status === 403 || (this.status === 500 && this.detail.includes('unexpected'));
  }
}

export class NetworkError extends Error {
  constructor(cause?: unknown) {
    super('Could not reach the API. Check your connection — the service may be cold-starting.');
    this.name = 'NetworkError';
    this.cause = cause;
  }
}
