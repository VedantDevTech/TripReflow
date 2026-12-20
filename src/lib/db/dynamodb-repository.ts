import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
} from "@aws-sdk/lib-dynamodb";
import { getServerDynamoConfig } from "@/lib/aws/config";
import {
  DatabaseNotConfiguredError,
  assertAccountOwnership,
} from "@/lib/db/errors";
import type {
  JourneyHistoryEventRecord,
  JourneySegmentRecord,
  SavedJourneyRecord,
  SavedRecoveryAlternativeRecord,
  TravelDataRepository,
  TravelExpenseRecord,
  TravelPreferencesRecord,
  TravellerNotificationRecord,
  UserProfileRecord,
} from "@/types/account";

let cachedDocClient: DynamoDBDocumentClient | null = null;

function getDocumentClient(): {
  docClient: DynamoDBDocumentClient;
  tableName: string;
} {
  const config = getServerDynamoConfig();
  if (!config.isReady || !config.mainTableName) {
    throw new DatabaseNotConfiguredError();
  }

  if (!cachedDocClient) {
    const rawClient = new DynamoDBClient({
      region: config.region,
      ...(config.endpoint ? { endpoint: config.endpoint } : {}),
    });
    cachedDocClient = DynamoDBDocumentClient.from(rawClient, {
      marshallOptions: {
        removeUndefinedValues: true,
      },
    });
  }

  return { docClient: cachedDocClient, tableName: config.mainTableName };
}

function userPartitionKey(sub: string): string {
  return `USER#${sub}`;
}

/**
 * Production AWS DynamoDB single-table repository enforcing Cognito `sub` ownership
 * on every read, upsert, query, and delete operation.
 *
 * Never falls back to an in-memory or demonstration store for real user accounts.
 */
export class DynamoTravelRepository implements TravelDataRepository {
  public get isConfigured(): boolean {
    return getServerDynamoConfig().isReady;
  }

  public async getUserProfile(
    callerSub: string
  ): Promise<UserProfileRecord | null> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = getDocumentClient();

    const response = await docClient.send(
      new GetCommand({
        TableName: tableName,
        Key: {
          PK: userPartitionKey(validSub),
          SK: "PROFILE",
        },
      })
    );

    if (!response.Item) return null;
    const item = response.Item as UserProfileRecord;
    assertAccountOwnership(validSub, item.ownerSub);
    return item;
  }

  public async upsertUserProfile(
    callerSub: string,
    profile: Omit<
      UserProfileRecord,
      "ownerSub" | "createdAtISO" | "updatedAtISO"
    >
  ): Promise<UserProfileRecord> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = getDocumentClient();

    const existing = await this.getUserProfile(validSub);
    const nowISO = new Date().toISOString();

    const record: UserProfileRecord = {
      ...profile,
      ownerSub: validSub,
      createdAtISO: existing?.createdAtISO ?? nowISO,
      updatedAtISO: nowISO,
    };

    await docClient.send(
      new PutCommand({
        TableName: tableName,
        Item: {
          PK: userPartitionKey(validSub),
          SK: "PROFILE",
          entityType: "USER_PROFILE",
          ...record,
        },
        ConditionExpression:
          "attribute_not_exists(ownerSub) OR ownerSub = :expectedSub",
        ExpressionAttributeValues: {
          ":expectedSub": validSub,
        },
      })
    );

    return record;
  }

  public async getTravelPreferences(
    callerSub: string
  ): Promise<TravelPreferencesRecord | null> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = getDocumentClient();

    const response = await docClient.send(
      new GetCommand({
        TableName: tableName,
        Key: {
          PK: userPartitionKey(validSub),
          SK: "PREFERENCES",
        },
      })
    );

    if (!response.Item) return null;
    const item = response.Item as TravelPreferencesRecord;
    assertAccountOwnership(validSub, item.ownerSub);
    return item;
  }

  public async upsertTravelPreferences(
    callerSub: string,
    prefs: Omit<TravelPreferencesRecord, "ownerSub" | "updatedAtISO">
  ): Promise<TravelPreferencesRecord> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = getDocumentClient();
    const nowISO = new Date().toISOString();

    const record: TravelPreferencesRecord = {
      ...prefs,
      ownerSub: validSub,
      updatedAtISO: nowISO,
    };

    await docClient.send(
      new PutCommand({
        TableName: tableName,
        Item: {
          PK: userPartitionKey(validSub),
          SK: "PREFERENCES",
          entityType: "TRAVEL_PREFERENCES",
          ...record,
        },
        ConditionExpression:
          "attribute_not_exists(ownerSub) OR ownerSub = :expectedSub",
        ExpressionAttributeValues: {
          ":expectedSub": validSub,
        },
      })
    );

    return record;
  }

  public async listJourneys(callerSub: string): Promise<SavedJourneyRecord[]> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = getDocumentClient();

    const response = await docClient.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :skPrefix)",
        ExpressionAttributeValues: {
          ":pk": userPartitionKey(validSub),
          ":skPrefix": "JOURNEY#",
        },
      })
    );

    const items = (response.Items ?? []).filter(
      (item) => item.entityType === "JOURNEY"
    ) as SavedJourneyRecord[];

    for (const j of items) {
      assertAccountOwnership(validSub, j.ownerSub);
    }

    return items.sort((a, b) =>
      a.departureDateISO.localeCompare(b.departureDateISO)
    );
  }

  public async getJourneyWithDetails(
    callerSub: string,
    journeyId: string
  ): Promise<{
    journey: SavedJourneyRecord;
    segments: JourneySegmentRecord[];
    recoveryAlternatives: SavedRecoveryAlternativeRecord[];
  } | null> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = getDocumentClient();

    const response = await docClient.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :skPrefix)",
        ExpressionAttributeValues: {
          ":pk": userPartitionKey(validSub),
          ":skPrefix": `JOURNEY#${journeyId}`,
        },
      })
    );

    const items = response.Items ?? [];
    const journey = items.find((i) => i.entityType === "JOURNEY") as
      | SavedJourneyRecord
      | undefined;

    if (!journey) return null;
    assertAccountOwnership(validSub, journey.ownerSub);

    const segments = items
      .filter((i) => i.entityType === "JOURNEY_SEGMENT")
      .map((i) => {
        const seg = i as JourneySegmentRecord;
        assertAccountOwnership(validSub, seg.ownerSub);
        return seg;
      })
      .sort((a, b) => a.sequence - b.sequence);

    const recoveryAlternatives = items
      .filter((i) => i.entityType === "RECOVERY_ALTERNATIVE")
      .map((i) => {
        const rec = i as SavedRecoveryAlternativeRecord;
        assertAccountOwnership(validSub, rec.ownerSub);
        return rec;
      });

    return { journey, segments, recoveryAlternatives };
  }

  public async saveJourney(
    callerSub: string,
    journey: Omit<
      SavedJourneyRecord,
      "ownerSub" | "createdAtISO" | "updatedAtISO"
    >,
    segments: Omit<JourneySegmentRecord, "ownerSub">[]
  ): Promise<SavedJourneyRecord> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = getDocumentClient();
    const nowISO = new Date().toISOString();

    const record: SavedJourneyRecord = {
      ...journey,
      ownerSub: validSub,
      createdAtISO: nowISO,
      updatedAtISO: nowISO,
    };

    await docClient.send(
      new PutCommand({
        TableName: tableName,
        Item: {
          PK: userPartitionKey(validSub),
          SK: `JOURNEY#${journey.journeyId}`,
          GSI1PK: `${userPartitionKey(validSub)}#STATUS#${journey.status}`,
          GSI1SK: `DEP#${journey.departureDateISO}#${journey.departureTime24}`,
          entityType: "JOURNEY",
          ...record,
        },
        ConditionExpression:
          "attribute_not_exists(ownerSub) OR ownerSub = :expectedSub",
        ExpressionAttributeValues: {
          ":expectedSub": validSub,
        },
      })
    );

    for (const seg of segments) {
      const paddedSeq = String(seg.sequence).padStart(3, "0");
      await docClient.send(
        new PutCommand({
          TableName: tableName,
          Item: {
            PK: userPartitionKey(validSub),
            SK: `JOURNEY#${journey.journeyId}#SEG#${paddedSeq}`,
            entityType: "JOURNEY_SEGMENT",
            ...seg,
            ownerSub: validSub,
          },
          ConditionExpression:
            "attribute_not_exists(ownerSub) OR ownerSub = :expectedSub",
          ExpressionAttributeValues: {
            ":expectedSub": validSub,
          },
        })
      );
    }

    return record;
  }

  public async deleteJourney(
    callerSub: string,
    journeyId: string
  ): Promise<void> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = getDocumentClient();

    await docClient.send(
      new DeleteCommand({
        TableName: tableName,
        Key: {
          PK: userPartitionKey(validSub),
          SK: `JOURNEY#${journeyId}`,
        },
        ConditionExpression: "ownerSub = :expectedSub",
        ExpressionAttributeValues: {
          ":expectedSub": validSub,
        },
      })
    );
  }

  public async listNotifications(
    callerSub: string
  ): Promise<TravellerNotificationRecord[]> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = getDocumentClient();

    const response = await docClient.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :skPrefix)",
        ScanIndexForward: false,
        ExpressionAttributeValues: {
          ":pk": userPartitionKey(validSub),
          ":skPrefix": "NOTIF#",
        },
      })
    );

    const items = (response.Items ?? []) as TravellerNotificationRecord[];
    for (const n of items) {
      assertAccountOwnership(validSub, n.ownerSub);
    }
    return items;
  }

  public async listExpenses(
    callerSub: string
  ): Promise<TravelExpenseRecord[]> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = getDocumentClient();

    const response = await docClient.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :skPrefix)",
        ScanIndexForward: false,
        ExpressionAttributeValues: {
          ":pk": userPartitionKey(validSub),
          ":skPrefix": "EXPENSE#",
        },
      })
    );

    const items = (response.Items ?? []) as TravelExpenseRecord[];
    for (const exp of items) {
      assertAccountOwnership(validSub, exp.ownerSub);
    }
    return items;
  }

  public async listJourneyHistory(
    callerSub: string
  ): Promise<JourneyHistoryEventRecord[]> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = getDocumentClient();

    const response = await docClient.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :skPrefix)",
        ScanIndexForward: false,
        ExpressionAttributeValues: {
          ":pk": userPartitionKey(validSub),
          ":skPrefix": "HISTORY#",
        },
      })
    );

    const items = (response.Items ?? []) as JourneyHistoryEventRecord[];
    for (const h of items) {
      assertAccountOwnership(validSub, h.ownerSub);
    }
    return items;
  }
}

export const dynamoTravelRepository = new DynamoTravelRepository();
