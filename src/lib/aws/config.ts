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
  const appUrl = (
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3001"
  ).replace(/\/+$/, "");

  const redirectUri =
    process.env.COGNITO_REDIRECT_URI?.trim() ||
    `${appUrl}/api/auth/callback/cognito`;
  const logoutUri =
    process.env.COGNITO_LOGOUT_URI?.trim() || `${appUrl}/login`;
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
    Boolean(process.env.AWS_EXECUTION_ENV) ||
    Boolean(process.env.AWS_CONTAINER_CREDENTIALS_RELATIVE_URI) ||
    Boolean(process.env.AWS_WEB_IDENTITY_TOKEN_FILE) ||
    isConfiguredValue(process.env.AWS_ACCESS_KEY_ID) ||
    Boolean(endpoint);

  const isReady = isConfiguredValue(mainTableName) && hasIamExecutionContext;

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
