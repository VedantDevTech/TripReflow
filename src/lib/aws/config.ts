/**
 * Server-safe AWS & external integration readiness detector.
 * Never exposes secret values; reports boolean readiness so authentication
 * and provider screens can inform users transparently in Phase 1.
 */

export interface IntegrationReadiness {
  cognitoEmailAuth: boolean;
  cognitoGoogleOAuth: boolean;
  dynamoDbPersistence: boolean;
  bedrockMissionPlanner: boolean;
  openMeteoLiveWeather: boolean;
  authorizedTransitFeeds: boolean;
}

export function getServerIntegrationReadiness(): IntegrationReadiness {
  const hasCognitoPool =
    Boolean(process.env.COGNITO_USER_POOL_ID) &&
    !process.env.COGNITO_USER_POOL_ID?.includes("XXXXXXXXX") &&
    Boolean(process.env.COGNITO_CLIENT_ID) &&
    !process.env.COGNITO_CLIENT_ID?.includes("placeholder");

  const hasGoogleOAuth =
    hasCognitoPool &&
    Boolean(process.env.GOOGLE_OAUTH_CLIENT_ID) &&
    !process.env.GOOGLE_OAUTH_CLIENT_ID?.includes("placeholder");

  const hasDynamo =
    Boolean(process.env.AWS_REGION) &&
    Boolean(process.env.DYNAMODB_JOURNEYS_TABLE) &&
    Boolean(process.env.AWS_ACCESS_KEY_ID) &&
    !process.env.AWS_ACCESS_KEY_ID?.includes("placeholder");

  const hasBedrock =
    Boolean(process.env.BEDROCK_MISSION_MODEL_ID) &&
    Boolean(process.env.AWS_ACCESS_KEY_ID) &&
    !process.env.AWS_ACCESS_KEY_ID?.includes("placeholder");

  const hasTransitProvider =
    Boolean(process.env.RAIL_PROVIDER_API_KEY) &&
    !process.env.RAIL_PROVIDER_API_KEY?.includes("placeholder");

  return {
    cognitoEmailAuth: hasCognitoPool,
    cognitoGoogleOAuth: hasGoogleOAuth,
    dynamoDbPersistence: hasDynamo,
    bedrockMissionPlanner: hasBedrock,
    openMeteoLiveWeather: Boolean(process.env.OPEN_METEO_BASE_URL),
    authorizedTransitFeeds: hasTransitProvider,
  };
}
