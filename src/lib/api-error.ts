/**
 * Utility functions for parsing API error responses
 */

interface ValidationErrorDetail {
  type?: string;
  loc?: (string | number)[];
  msg?: string;
  input?: unknown;
  url?: string;
}

/**
 * Parse API error response and return a human-readable string
 * Handles both string errors and FastAPI validation error arrays
 */
export function parseApiError(error: unknown): string {
  if (!error) return 'An unknown error occurred';

  // Handle Axios error structure
  const axiosError = error as {
    response?: {
      data?: {
        detail?: string | ValidationErrorDetail[] | { message?: string };
        message?: string;
      };
      status?: number;
      statusText?: string;
    };
    message?: string;
  };

  const detail = axiosError?.response?.data?.detail;

  // If detail is a string, return it directly
  if (typeof detail === 'string') {
    return detail;
  }

  // If detail is an array (FastAPI validation errors), parse it
  if (Array.isArray(detail)) {
    const messages = detail
      .map((err: ValidationErrorDetail) => {
        if (typeof err === 'string') return err;
        if (err.msg) {
          // Include field location if available
          const field = err.loc?.slice(1).join('.') || '';
          return field ? `${field}: ${err.msg}` : err.msg;
        }
        return JSON.stringify(err);
      })
      .filter(Boolean);

    return messages.length > 0
      ? messages.join('; ')
      : 'Validation error occurred';
  }

  // If detail is an object with message property
  if (detail && typeof detail === 'object' && 'message' in detail) {
    return (detail as { message: string }).message;
  }

  // Check for top-level message
  if (axiosError?.response?.data?.message) {
    return axiosError.response.data.message;
  }

  // Fallback to error message or status text
  if (axiosError?.message) {
    return axiosError.message;
  }

  if (axiosError?.response?.statusText) {
    return axiosError.response.statusText;
  }

  return 'An error occurred while processing your request';
}

/**
 * Get HTTP status code from error
 */
export function getErrorStatus(error: unknown): number | undefined {
  const axiosError = error as {
    response?: { status?: number };
  };
  return axiosError?.response?.status;
}
