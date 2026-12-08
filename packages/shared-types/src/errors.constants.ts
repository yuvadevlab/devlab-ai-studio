/**
 * @file packages/shared-types/src/errors.constants.ts
 * @description Centralized error and status messages shared across Studio API and Gateway.
 * @module @devlab-ai-studio/shared-types/errors-constants
 */

export const StudioAuthError = {
  MISSING_AUTH_HEADER: "Missing Authorization header",
  INVALID_APP_OR_API_KEY: "Invalid app or API key",
  API_KEY_INVALID: "API key is invalid",
  INSUFFICIENT_SCOPE: "Insufficient API key scope",
  TOKEN_VERIFICATION_FAILED: "Token verification failed",
  M2M_ONLY: "Machine-to-machine authentication required",
  INSUFFICIENT_ROLE: "Insufficient role permissions",
} as const;

export const StudioDomainError = {
  INTERNAL_SERVER_ERROR: "Internal server error",
  VALIDATION_FAILED_PREFIX: "Validation failed: ",
  RUN_NOT_FOUND: "Run not found",
  EXECUTION_FAILED: "Execution failed",
} as const;
