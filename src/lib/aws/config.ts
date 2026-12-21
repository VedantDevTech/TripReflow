/**
 * Server-only AWS & external integration configuration and readiness checks.
 * Never import confidential getters into client components.
 */

export interface IntegrationReadiness {
  cognitoEmailAuth: boolean;
  cognitoGoogleOAuth: boolean;
  dynamoDbPersistence: boolean;
  bedrockMissionPlanner: boolean;
  openMeteoLiveWeather: boolean;
  authorizedTransitFeeds: boolean;
}

function isConfiguredValue(val: string | undefined): val is string {
  if (!val) return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  return (
    !lower.includes("placeholder") &&
    !lower.includes("xxxxxxxxx") &&
    !lower.includes("replace_with_") &&
    !lower.includes("000000000000")
  );
}

import { isLoopbackOrInternalHost } from "@/lib/auth/redirect";

const PRODUCTION_CANONICAL_APP_URL = "https://tripreflow.vedantai.me";

function resolveSafeConfiguredAppUrl(): string {
  const isProd = process.env.NODE_ENV === "production";
  const raw = (
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    (isProd ? PRODUCTION_CANONICAL_APP_URL : "http://localhost:3001")
  ).replace(/\/+$/, "");

  if (!isProd) {
    return raw;
  }

  try {
    const parsed = new URL(raw);
    if (
      isLoopbackOrInternalHost(parsed.host, { treatPort3001AsInternal: true })
    ) {
      return PRODUCTION_CANONICAL_APP_URL;
    }
    return `https://${parsed.host}`;
  } catch {
    return PRODUCTION_CANONICAL_APP_URL;
  }
}

function resolveSafeProdEndpointUrl(
  explicitEnvValue: string | undefined,
  fallbackUrl: string
): string {
  const trimmed = explicitEnvValue?.trim();
  if (!trimmed) return fallbackUrl;
  if (process.env.NODE_ENV !== "production") return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (
      isLoopbackOrInternalHost(parsed.host, { treatPort3001AsInternal: true })
    ) {
      return fallbackUrl;
    }
    return trimmed;
  } catch {
    return fallbackUrl;
  }
}

export function getServerAuthConfig() {
  const region =
    process.env.COGNITO_REGION?.trim() ||
    process.env.AWS_REGION?.trim() ||
    "ap-south-1";
  const userPoolId = process.env.COGNITO_USER_POOL_ID?.trim() || "";
  const clientId = process.env.COGNITO_CLIENT_ID?.trim() || "";
  const clientSecret = isConfiguredValue(process.env.COGNITO_CLIENT_SECRET)
    ? process.env.COGNITO_CLIENT_SECRET.trim()
    : undefined;
  const cognitoDomain = isConfiguredValue(process.env.COGNITO_DOMAIN)
    ? process.env.COGNITO_DOMAIN.trim().replace(/\/+$/, "")
    : "";
  const appUrl = resolveSafeConfiguredAppUrl();

  const redirectUri = resolveSafeProdEndpointUrl(
    process.env.COGNITO_REDIRECT_URI,
    `${appUrl}/api/auth/callback/cognito`
  );
  const logoutUri = resolveSafeProdEndpointUrl(
    process.env.COGNITO_LOGOUT_URI,
    `${appUrl}/login`
  );
  const sessionSecret = process.env.AUTH_SESSION_SECRET?.trim() || "";

  const issuer = userPoolId
    ? `https://cognito-idp.${region}.amazonaws.com/${userPoolId}`
    : "";

  const isEmailAuthReady =
    isConfiguredValue(userPoolId) &&
    isConfiguredValue(clientId) &&
    isConfiguredValue(sessionSecret) &&
    sessionSecret.length >= 32;

  const isGoogleOAuthReady =
    isEmailAuthReady && isConfiguredValue(cognitoDomain);

  return {
    region,
    userPoolId,
    clientId,
    clientSecret,
    cognitoDomain,
    appUrl,
    redirectUri,
    logoutUri,
    sessionSecret,
    issuer,
    isEmailAuthReady,
    isGoogleOAuthReady,
  };
}

export function getServerDynamoConfig() {
  const region = process.env.AWS_REGION?.trim() || "ap-south-1";
  const mainTableName =
    process.env.DYNAMODB_MAIN_TABLE?.trim() ||
    process.env.DYNAMODB_JOURNEYS_TABLE?.trim() ||
    "";
  const endpoint = isConfiguredValue(process.env.DYNAMODB_ENDPOINT)
    ? process.env.DYNAMODB_ENDPOINT.trim()
    : undefined;

  const hasIamExecutionContext =
    process.env.AWS_USE_IAM_ROLE === "true" ||
    Boolean(process.env.AWS_EXECUTION_ENV) ||
    Boolean(process.env.AWS_CONTAINER_CREDENTIALS_RELATIVE_URI) ||
    Boolean(process.env.AWS_WEB_IDENTITY_TOKEN_FILE) ||
    isConfiguredValue(process.env.AWS_ACCESS_KEY_ID) ||
    isConfiguredValue(process.env.AWS_PROFILE) ||
    Boolean(endpoint);

  const isReady =
    process.env.DYNAMODB_DISABLED !== "true" &&
    isConfiguredValue(mainTableName) &&
    hasIamExecutionContext;

  return {
    region,
    mainTableName,
    endpoint,
    isReady,
  };
}

export function getServerIntegrationReadiness(): IntegrationReadiness {
  const auth = getServerAuthConfig();
  const dynamo = getServerDynamoConfig();

  const hasBedrock =
    isConfiguredValue(process.env.BEDROCK_MISSION_MODEL_ID) &&
    (Boolean(process.env.AWS_EXECUTION_ENV) ||
      isConfiguredValue(process.env.AWS_ACCESS_KEY_ID));

  const hasTransitProvider = isConfiguredValue(
    process.env.RAIL_PROVIDER_API_KEY
  );

  const openMeteoUrl = (
    process.env.OPEN_METEO_FORECAST_URL?.trim() ||
    process.env.OPEN_METEO_BASE_URL?.trim() ||
    "https://api.open-meteo.com/v1/forecast"
  ).toLowerCase();

  return {
    cognitoEmailAuth: auth.isEmailAuthReady,
    cognitoGoogleOAuth: auth.isGoogleOAuthReady,
    dynamoDbPersistence: dynamo.isReady,
    bedrockMissionPlanner: hasBedrock,
    openMeteoLiveWeather:
      openMeteoUrl.startsWith("https://") &&
      openMeteoUrl !== "disabled" &&
      openMeteoUrl !== "false",
    authorizedTransitFeeds: hasTransitProvider,
  };
}
