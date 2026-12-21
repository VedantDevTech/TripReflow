export class UnauthorizedOwnershipError extends Error {
  public readonly statusCode = 403;
  public readonly code = "UNAUTHORIZED_OWNERSHIP";

  constructor(
    message = "Access denied: resource does not belong to the authenticated account."
  ) {
    super(message);
    this.name = "UnauthorizedOwnershipError";
  }
}

export class DatabaseNotConfiguredError extends Error {
  public readonly statusCode = 503;
  public readonly code = "DATABASE_NOT_CONFIGURED";

  constructor(
    message = "Amazon DynamoDB is not configured in this environment. Real user data is never saved to a demonstration store."
  ) {
    super(message);
    this.name = "DatabaseNotConfiguredError";
  }
}

export class AuthNotConfiguredError extends Error {
  public readonly statusCode = 503;
  public readonly code = "AUTH_NOT_CONFIGURED";

  constructor(
    message = "Amazon Cognito authentication credentials are not configured in this environment."
  ) {
    super(message);
    this.name = "AuthNotConfiguredError";
  }
}

export class ConsentRequiredError extends Error {
  public readonly statusCode = 400;
  public readonly code = "CONSENT_REQUIRED";

  constructor(
    message = "Explicit user consent is required before saving emergency contact details."
  ) {
    super(message);
    this.name = "ConsentRequiredError";
  }
}

/**
 * Identifies unconfigured or unprovisioned DynamoDB states so login/onboarding
 * can fall back to honest session-only storage without crashing.
 */
export function isDynamoUnavailableError(err: unknown): boolean {
  if (err instanceof DatabaseNotConfiguredError) return true;
  if (typeof err !== "object" || err === null) return false;
  const name =
    "name" in err ? String((err as { name?: unknown }).name) : "";
  return (
    name === "ResourceNotFoundException" ||
    name === "CredentialsProviderError" ||
    name === "UnrecognizedClientException"
  );
}

/**
 * Validates that `callerSub` is a non-empty Cognito subject ID (and never the guest sentinel)
 * and, when reading/mutating an existing item, matches `resourceOwnerSub`.
 */
export function assertAccountOwnership(
  callerSub: string | null | undefined,
  resourceOwnerSub?: string
): string {
  const normalizedCaller = callerSub?.trim() ?? "";
  if (!normalizedCaller || normalizedCaller === "GUEST_DEMO_ISOLATED") {
    throw new UnauthorizedOwnershipError(
      "A valid authenticated Cognito subject identifier is required for private account data."
    );
  }

  if (
    typeof resourceOwnerSub === "string" &&
    resourceOwnerSub !== normalizedCaller
  ) {
    throw new UnauthorizedOwnershipError(
      "Cross-account data access or modification is strictly prohibited."
    );
  }

  return normalizedCaller;
}
