import {
  CognitoIdentityProviderClient,
  ConfirmForgotPasswordCommand,
  ConfirmSignUpCommand,
  ForgotPasswordCommand,
  GlobalSignOutCommand,
  InitiateAuthCommand,
  ResendConfirmationCodeCommand,
  SignUpCommand,
} from "@aws-sdk/client-cognito-identity-provider";
import { getServerAuthConfig } from "@/lib/aws/config";
import { computeCognitoSecretHash } from "@/lib/auth/security";
import { AuthNotConfiguredError } from "@/lib/db/errors";

let cachedCognitoClient: CognitoIdentityProviderClient | null = null;

function getCognitoClient() {
  const config = getServerAuthConfig();
  if (!config.isEmailAuthReady) {
    throw new AuthNotConfiguredError();
  }

  if (!cachedCognitoClient) {
    cachedCognitoClient = new CognitoIdentityProviderClient({
      region: config.region,
    });
  }

  return { client: cachedCognitoClient, config };
}

export interface CognitoAuthTokens {
  idToken: string;
  accessToken: string;
  refreshToken?: string;
  expiresInSeconds: number;
}

/**
 * Registers a new user in Amazon Cognito User Pool (`SignUpCommand`).
 * Passwords are sent strictly over TLS to Cognito and never logged.
 */
export async function registerUserInCognito(params: {
  email: string;
  password: string;
  fullName: string;
}): Promise<{
  userSub: string;
  userConfirmed: boolean;
  codeDeliveryDestination?: string;
}> {
  const { client, config } = getCognitoClient();
  const normalizedEmail = params.email.trim().toLowerCase();
  const secretHash = computeCognitoSecretHash(
    normalizedEmail,
    config.clientId,
    config.clientSecret
  );

  const response = await client.send(
    new SignUpCommand({
      ClientId: config.clientId,
      ...(secretHash ? { SecretHash: secretHash } : {}),
      Username: normalizedEmail,
      Password: params.password,
      UserAttributes: [
        { Name: "email", Value: normalizedEmail },
        { Name: "name", Value: params.fullName.trim() },
      ],
    })
  );

  return {
    userSub: response.UserSub ?? "",
    userConfirmed: Boolean(response.UserConfirmed),
    codeDeliveryDestination: response.CodeDeliveryDetails?.Destination,
  };
}

/**
 * Confirms email verification code (`ConfirmSignUpCommand`).
 */
export async function confirmCognitoEmailCode(params: {
  email: string;
  code: string;
}): Promise<void> {
  const { client, config } = getCognitoClient();
  const normalizedEmail = params.email.trim().toLowerCase();
  const secretHash = computeCognitoSecretHash(
    normalizedEmail,
    config.clientId,
    config.clientSecret
  );

  await client.send(
    new ConfirmSignUpCommand({
      ClientId: config.clientId,
      ...(secretHash ? { SecretHash: secretHash } : {}),
      Username: normalizedEmail,
      ConfirmationCode: params.code.trim(),
    })
  );
}

/**
 * Resends verification code (`ResendConfirmationCodeCommand`).
 */
export async function resendCognitoVerificationCode(params: {
  email: string;
}): Promise<{ destination?: string }> {
  const { client, config } = getCognitoClient();
  const normalizedEmail = params.email.trim().toLowerCase();
  const secretHash = computeCognitoSecretHash(
    normalizedEmail,
    config.clientId,
    config.clientSecret
  );

  const res = await client.send(
    new ResendConfirmationCodeCommand({
      ClientId: config.clientId,
      ...(secretHash ? { SecretHash: secretHash } : {}),
      Username: normalizedEmail,
    })
  );

  return { destination: res.CodeDeliveryDetails?.Destination };
}

/**
 * Authenticates email + password via `USER_PASSWORD_AUTH`.
 */
export async function authenticateWithCognitoPassword(params: {
  email: string;
  password: string;
}): Promise<CognitoAuthTokens> {
  const { client, config } = getCognitoClient();
  const normalizedEmail = params.email.trim().toLowerCase();
  const secretHash = computeCognitoSecretHash(
    normalizedEmail,
    config.clientId,
    config.clientSecret
  );

  const response = await client.send(
    new InitiateAuthCommand({
      AuthFlow: "USER_PASSWORD_AUTH",
      ClientId: config.clientId,
      AuthParameters: {
        USERNAME: normalizedEmail,
        PASSWORD: params.password,
        ...(secretHash ? { SECRET_HASH: secretHash } : {}),
      },
    })
  );

  const result = response.AuthenticationResult;
  if (!result?.IdToken || !result.AccessToken) {
    throw new Error(
      response.ChallengeName
        ? `Additional authentication challenge required: ${response.ChallengeName}`
        : "Cognito did not return session tokens."
    );
  }

  return {
    idToken: result.IdToken,
    accessToken: result.AccessToken,
    refreshToken: result.RefreshToken,
    expiresInSeconds: result.ExpiresIn ?? 3600,
  };
}

/**
 * Initiates Cognito ForgotPassword flow.
 */
export async function startCognitoForgotPassword(params: {
  email: string;
}): Promise<{ destination?: string }> {
  const { client, config } = getCognitoClient();
  const normalizedEmail = params.email.trim().toLowerCase();
  const secretHash = computeCognitoSecretHash(
    normalizedEmail,
    config.clientId,
    config.clientSecret
  );

  const res = await client.send(
    new ForgotPasswordCommand({
      ClientId: config.clientId,
      ...(secretHash ? { SecretHash: secretHash } : {}),
      Username: normalizedEmail,
    })
  );

  return { destination: res.CodeDeliveryDetails?.Destination };
}

/**
 * Completes Cognito password reset with verification code + new password.
 */
export async function completeCognitoPasswordReset(params: {
  email: string;
  code: string;
  newPassword: string;
}): Promise<void> {
  const { client, config } = getCognitoClient();
  const normalizedEmail = params.email.trim().toLowerCase();
  const secretHash = computeCognitoSecretHash(
    normalizedEmail,
    config.clientId,
    config.clientSecret
  );

  await client.send(
    new ConfirmForgotPasswordCommand({
      ClientId: config.clientId,
      ...(secretHash ? { SecretHash: secretHash } : {}),
      Username: normalizedEmail,
      ConfirmationCode: params.code.trim(),
      Password: params.newPassword,
    })
  );
}

/**
 * Refreshes an existing Cognito session using a stored refresh token (`REFRESH_TOKEN_AUTH`).
 */
export async function refreshCognitoTokens(params: {
  refreshToken: string;
  usernameForSecretHash: string;
}): Promise<{ idToken: string; accessToken: string; expiresInSeconds: number }> {
  const { client, config } = getCognitoClient();
  const secretHash = computeCognitoSecretHash(
    params.usernameForSecretHash,
    config.clientId,
    config.clientSecret
  );

  const response = await client.send(
    new InitiateAuthCommand({
      AuthFlow: "REFRESH_TOKEN_AUTH",
      ClientId: config.clientId,
      AuthParameters: {
        REFRESH_TOKEN: params.refreshToken,
        ...(secretHash ? { SECRET_HASH: secretHash } : {}),
      },
    })
  );

  const result = response.AuthenticationResult;
  if (!result?.IdToken || !result.AccessToken) {
    throw new Error("Unable to refresh Cognito session tokens.");
  }

  return {
    idToken: result.IdToken,
    accessToken: result.AccessToken,
    expiresInSeconds: result.ExpiresIn ?? 3600,
  };
}

/**
 * Signs out user globally in Cognito (`GlobalSignOutCommand`) if an access token is present.
 */
export async function revokeCognitoAccessToken(
  accessToken?: string
): Promise<void> {
  if (!accessToken) return;
  try {
    const { client } = getCognitoClient();
    await client.send(new GlobalSignOutCommand({ AccessToken: accessToken }));
  } catch {
    // Even if token already expired upstream, local HTTP-only cookie will still be cleared.
  }
}

/**
 * Exchanges an OAuth 2.0 Authorization Code + PKCE `code_verifier` at Cognito's `/oauth2/token` endpoint.
 * Used by `/api/auth/callback/cognito` for federated Google Sign-In.
 */
export async function exchangeCognitoOAuthCode(params: {
  code: string;
  codeVerifier: string;
}): Promise<CognitoAuthTokens> {
  const config = getServerAuthConfig();
  if (!config.isGoogleOAuthReady || !config.cognitoDomain) {
    throw new AuthNotConfiguredError(
      "Google Sign-In via Amazon Cognito Hosted UI is not configured."
    );
  }

  const tokenEndpoint = `${config.cognitoDomain}/oauth2/token`;
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: config.clientId,
    code: params.code,
    redirect_uri: config.redirectUri,
    code_verifier: params.codeVerifier,
  });

  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
  };

  if (config.clientSecret) {
    const basicCredentials = Buffer.from(
      `${config.clientId}:${config.clientSecret}`,
      "utf8"
    ).toString("base64");
    headers.Authorization = `Basic ${basicCredentials}`;
  }

  const res = await fetch(tokenEndpoint, {
    method: "POST",
    headers,
    body: body.toString(),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error("Failed to exchange authorization code with Cognito.");
  }

  const json = (await res.json()) as {
    id_token?: string;
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  };

  if (!json.id_token || !json.access_token) {
    throw new Error("Cognito OAuth token response did not include required tokens.");
  }

  return {
    idToken: json.id_token,
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    expiresInSeconds: json.expires_in ?? 3600,
  };
}

/**
 * Maps AWS SDK Cognito error names to user-friendly, safe messages without leaking sensitive details.
 */
export function mapCognitoErrorToSafeMessage(err: unknown): {
  status: number;
  code: string;
  message: string;
} {
  if (err instanceof AuthNotConfiguredError) {
    return {
      status: 503,
      code: err.code,
      message: "Account sign-in is not configured in this environment yet.",
    };
  }

  const name =
    typeof err === "object" && err !== null && "name" in err
      ? String((err as { name?: unknown }).name)
      : "";

  switch (name) {
    case "UsernameExistsException":
      return {
        status: 409,
        code: "EMAIL_ALREADY_REGISTERED",
        message: "An account with this email address already exists.",
      };
    case "UserNotConfirmedException":
      return {
        status: 403,
        code: "EMAIL_NOT_VERIFIED",
        message: "Please enter the verification code sent to your email first.",
      };
    case "CodeMismatchException":
      return {
        status: 400,
        code: "INVALID_VERIFICATION_CODE",
        message: "That verification code didn't match. Please check and try again.",
      };
    case "ExpiredCodeException":
      return {
        status: 400,
        code: "EXPIRED_VERIFICATION_CODE",
        message: "That verification code has expired. Request a fresh code below.",
      };
    case "NotAuthorizedException":
    case "UserNotFoundException":
      return {
        status: 401,
        code: "INVALID_CREDENTIALS",
        message: "Incorrect email address or password.",
      };
    case "InvalidPasswordException":
      return {
        status: 400,
        code: "WEAK_PASSWORD",
        message:
          "Password must be at least 8 characters and include uppercase, lowercase, and numbers.",
      };
    case "LimitExceededException":
    case "TooManyRequestsException":
      return {
        status: 429,
        code: "RATE_LIMITED",
        message: "Too many attempts right now. Please wait a minute before trying again.",
      };
    default:
      return {
        status: 500,
        code: "AUTH_ERROR",
        message: "Unable to complete your request right now. Please try again shortly.",
      };
  }
}
