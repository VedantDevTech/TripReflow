import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { getServerDynamoConfig } from "@/lib/aws/config";
import {
  ConsentRequiredError,
  DatabaseNotConfiguredError,
  assertAccountOwnership,
} from "@/lib/db/errors";
import { stripInternalDbKeys } from "@/lib/db/sanitize";
import type {
  EmergencyContactRecord,
  FavouriteDestinationRecord,
  JourneyHistoryEventRecord,
  JourneySegmentRecord,
  NotificationPreferencesRecord,
  RecentSearchRecord,
  SavedJourneyLifecycleStatus,
  SavedJourneyRecord,
  SavedRecoveryAlternativeRecord,
  TravelDataRepository,
  TravelExpenseRecord,
  TravelPreferencesRecord,
  TravellerNotificationRecord,
  UserProfileRecord,
} from "@/types/account";

export interface DocumentClientLike {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  send(command: any): Promise<any>;
}

let cachedDocClient: DynamoDBDocumentClient | null = null;

function getDefaultDocumentClient(): {
  docClient: DocumentClientLike;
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

const NINETY_DAYS_SECONDS = 90 * 24 * 60 * 60;

/**
 * Production AWS DynamoDB single-table repository enforcing Cognito `sub` ownership
 * on every read, upsert, query, and delete operation.
 *
 * Never falls back to an in-memory or demonstration store for real user accounts.
 */
export class DynamoTravelRepository implements TravelDataRepository {
  private readonly injectedClient?: DocumentClientLike;
  private readonly injectedTableName?: string;

  constructor(options?: {
    docClient?: DocumentClientLike;
    tableName?: string;
  }) {
    this.injectedClient = options?.docClient;
    this.injectedTableName = options?.tableName;
  }

  public get isConfigured(): boolean {
    if (this.injectedClient && this.injectedTableName) {
      return true;
    }
    return getServerDynamoConfig().isReady;
  }

  private resolveClient(): { docClient: DocumentClientLike; tableName: string } {
    if (this.injectedClient && this.injectedTableName) {
      return {
        docClient: this.injectedClient,
        tableName: this.injectedTableName,
      };
    }
    return getDefaultDocumentClient();
  }

  // ---------------------------------------------------------------------------
  // 1. USER PROFILES (`PK = USER#<sub>`, `SK = PROFILE`)
  // ---------------------------------------------------------------------------
  public async getUserProfile(
    callerSub: string
  ): Promise<UserProfileRecord | null> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();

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
    const { docClient, tableName } = this.resolveClient();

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
          ...record,
          PK: userPartitionKey(validSub),
          SK: "PROFILE",
          entityType: "USER_PROFILE",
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

  // ---------------------------------------------------------------------------
  // 2. TRAVEL PREFERENCES (`PK = USER#<sub>`, `SK = PREFERENCES`)
  // ---------------------------------------------------------------------------
  public async getTravelPreferences(
    callerSub: string
  ): Promise<TravelPreferencesRecord | null> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();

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
    const { docClient, tableName } = this.resolveClient();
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
          ...record,
          PK: userPartitionKey(validSub),
          SK: "PREFERENCES",
          entityType: "TRAVEL_PREFERENCES",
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

  // ---------------------------------------------------------------------------
  // 3. SAVED, UPCOMING & COMPLETED JOURNEYS (`PK = USER#<sub>`, `SK = JOURNEY#<id>`)
  // ---------------------------------------------------------------------------
  public async listJourneys(callerSub: string): Promise<SavedJourneyRecord[]> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();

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
      (item: Record<string, unknown>) => item.entityType === "JOURNEY"
    ) as SavedJourneyRecord[];

    for (const j of items) {
      assertAccountOwnership(validSub, j.ownerSub);
    }

    return items.sort((a, b) =>
      a.departureDateISO.localeCompare(b.departureDateISO)
    );
  }

  public async listJourneysByStatus(
    callerSub: string,
    status: SavedJourneyLifecycleStatus
  ): Promise<SavedJourneyRecord[]> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();

    const response = await docClient.send(
      new QueryCommand({
        TableName: tableName,
        IndexName: "GSI1",
        KeyConditionExpression: "GSI1PK = :gsiPk",
        ExpressionAttributeValues: {
          ":gsiPk": `${userPartitionKey(validSub)}#STATUS#${status}`,
        },
      })
    );

    const items = (response.Items ?? []).filter(
      (item: Record<string, unknown>) => item.entityType === "JOURNEY"
    ) as SavedJourneyRecord[];

    for (const j of items) {
      assertAccountOwnership(validSub, j.ownerSub);
    }

    return items.sort((a, b) =>
      `${a.departureDateISO}T${a.departureTime24}`.localeCompare(
        `${b.departureDateISO}T${b.departureTime24}`
      )
    );
  }

  public async listUpcomingJourneys(
    callerSub: string
  ): Promise<SavedJourneyRecord[]> {
    return this.listJourneysByStatus(callerSub, "upcoming");
  }

  public async listCompletedJourneys(
    callerSub: string
  ): Promise<SavedJourneyRecord[]> {
    return this.listJourneysByStatus(callerSub, "completed");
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
    const { docClient, tableName } = this.resolveClient();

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

    const items = (response.Items ?? []) as Record<string, unknown>[];
    const journey = items.find(
      (i) =>
        i.entityType === "JOURNEY" &&
        (i as unknown as SavedJourneyRecord).journeyId === journeyId
    ) as unknown as SavedJourneyRecord | undefined;

    if (!journey) return null;
    assertAccountOwnership(validSub, journey.ownerSub);

    const segments = items
      .filter((i) => i.entityType === "JOURNEY_SEGMENT")
      .map((i) => {
        const seg = i as unknown as JourneySegmentRecord;
        assertAccountOwnership(validSub, seg.ownerSub);
        return seg;
      })
      .sort((a, b) => a.sequence - b.sequence);

    const recoveryAlternatives = items
      .filter((i) => i.entityType === "RECOVERY_ALTERNATIVE")
      .map((i) => {
        const rec = i as unknown as SavedRecoveryAlternativeRecord;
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
    const { docClient, tableName } = this.resolveClient();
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
          ...record,
          PK: userPartitionKey(validSub),
          SK: `JOURNEY#${journey.journeyId}`,
          GSI1PK: `${userPartitionKey(validSub)}#STATUS#${journey.status}`,
          GSI1SK: `DEP#${journey.departureDateISO}#${journey.departureTime24}#${journey.journeyId}`,
          entityType: "JOURNEY",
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
            ...seg,
            PK: userPartitionKey(validSub),
            SK: `JOURNEY#${journey.journeyId}#SEG#${paddedSeq}`,
            entityType: "JOURNEY_SEGMENT",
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

  public async updateJourneyStatus(
    callerSub: string,
    journeyId: string,
    status: SavedJourneyLifecycleStatus
  ): Promise<SavedJourneyRecord | null> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();

    const existing = await this.getJourneyWithDetails(validSub, journeyId);
    if (!existing) return null;

    const nowISO = new Date().toISOString();
    const updated: SavedJourneyRecord = {
      ...existing.journey,
      status,
      updatedAtISO: nowISO,
    };

    await docClient.send(
      new UpdateCommand({
        TableName: tableName,
        Key: {
          PK: userPartitionKey(validSub),
          SK: `JOURNEY#${journeyId}`,
        },
        UpdateExpression:
          "SET #status = :status, GSI1PK = :gsiPk, updatedAtISO = :updatedAt",
        ConditionExpression: "ownerSub = :expectedSub",
        ExpressionAttributeNames: {
          "#status": "status",
        },
        ExpressionAttributeValues: {
          ":status": status,
          ":gsiPk": `${userPartitionKey(validSub)}#STATUS#${status}`,
          ":updatedAt": nowISO,
          ":expectedSub": validSub,
        },
      })
    );

    return updated;
  }

  public async updateJourneyDetails(
    callerSub: string,
    journeyId: string,
    updates: Partial<
      Pick<
        SavedJourneyRecord,
        "title" | "status" | "notes" | "estimatedTotalExpenseINR" | "arrivalDeadlineISO"
      >
    >
  ): Promise<SavedJourneyRecord | null> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();

    const existing = await this.getJourneyWithDetails(validSub, journeyId);
    if (!existing) return null;

    const nowISO = new Date().toISOString();
    const nextStatus = updates.status ?? existing.journey.status;
    const updated: SavedJourneyRecord = {
      ...existing.journey,
      title: updates.title?.trim() || existing.journey.title,
      status: nextStatus,
      notes: updates.notes !== undefined ? updates.notes : existing.journey.notes,
      estimatedTotalExpenseINR:
        typeof updates.estimatedTotalExpenseINR === "number"
          ? updates.estimatedTotalExpenseINR
          : existing.journey.estimatedTotalExpenseINR,
      arrivalDeadlineISO:
        updates.arrivalDeadlineISO !== undefined
          ? updates.arrivalDeadlineISO
          : existing.journey.arrivalDeadlineISO,
      updatedAtISO: nowISO,
    };

    await docClient.send(
      new PutCommand({
        TableName: tableName,
        Item: {
          ...updated,
          PK: userPartitionKey(validSub),
          SK: `JOURNEY#${journeyId}`,
          GSI1PK: `${userPartitionKey(validSub)}#STATUS#${nextStatus}`,
          GSI1SK: `DEP#${updated.departureDateISO}#${updated.departureTime24}#${journeyId}`,
          entityType: "JOURNEY",
        },
        ConditionExpression: "ownerSub = :expectedSub",
        ExpressionAttributeValues: {
          ":expectedSub": validSub,
        },
      })
    );

    return updated;
  }

  public async duplicateJourney(
    callerSub: string,
    journeyId: string
  ): Promise<SavedJourneyRecord | null> {
    const validSub = assertAccountOwnership(callerSub);
    const existing = await this.getJourneyWithDetails(validSub, journeyId);
    if (!existing) return null;

    const newJourneyId = `jrn-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 6)}`;

    const cleanJourney = stripInternalDbKeys(
      existing.journey as unknown as Record<string, unknown>
    ) as unknown as SavedJourneyRecord;

    const duplicated = await this.saveJourney(
      validSub,
      {
        ...cleanJourney,
        journeyId: newJourneyId,
        title: `${cleanJourney.title} (Copy)`.slice(0, 160),
        status: "saved",
        idempotencyKey: undefined,
      },
      existing.segments.map((seg) => {
        const cleanSeg = stripInternalDbKeys(
          seg as unknown as Record<string, unknown>
        ) as unknown as JourneySegmentRecord;
        return {
          ...cleanSeg,
          journeyId: newJourneyId,
        };
      })
    );

    return duplicated;
  }

  public async deleteJourney(
    callerSub: string,
    journeyId: string
  ): Promise<void> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();

    // Cascade-delete child segments & saved recovery alternatives belonging to this journey
    const children = await docClient.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :skPrefix)",
        ExpressionAttributeValues: {
          ":pk": userPartitionKey(validSub),
          ":skPrefix": `JOURNEY#${journeyId}#`,
        },
      })
    );

    for (const child of (children.Items ?? []) as {
      SK?: string;
      ownerSub?: string;
    }[]) {
      if (child.SK && (!child.ownerSub || child.ownerSub === validSub)) {
        await docClient.send(
          new DeleteCommand({
            TableName: tableName,
            Key: { PK: userPartitionKey(validSub), SK: child.SK },
            ConditionExpression: "ownerSub = :expectedSub",
            ExpressionAttributeValues: { ":expectedSub": validSub },
          })
        );
      }
    }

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

  // ---------------------------------------------------------------------------
  // 4. RECENT SEARCHES (`PK = USER#<sub>`, `SK = SEARCH#<ts>#<id>`)
  // ---------------------------------------------------------------------------
  public async recordRecentSearch(
    callerSub: string,
    search: Omit<
      RecentSearchRecord,
      "ownerSub" | "searchedAtISO" | "ttlEpochSeconds"
    >
  ): Promise<RecentSearchRecord> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();
    const now = new Date();
    const searchedAtISO = now.toISOString();
    const ttlEpochSeconds =
      Math.floor(now.getTime() / 1000) + NINETY_DAYS_SECONDS;

    const record: RecentSearchRecord = {
      ...search,
      ownerSub: validSub,
      searchedAtISO,
      ttlEpochSeconds,
    };

    await docClient.send(
      new PutCommand({
        TableName: tableName,
        Item: {
          ...record,
          PK: userPartitionKey(validSub),
          SK: `SEARCH#${searchedAtISO}#${search.searchId}`,
          entityType: "RECENT_SEARCH",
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

  public async listRecentSearches(
    callerSub: string,
    limit = 15
  ): Promise<RecentSearchRecord[]> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();
    const safeLimit = Math.max(1, Math.min(50, limit));

    const response = await docClient.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :skPrefix)",
        ScanIndexForward: false,
        Limit: safeLimit,
        ExpressionAttributeValues: {
          ":pk": userPartitionKey(validSub),
          ":skPrefix": "SEARCH#",
        },
      })
    );

    const items = (response.Items ?? []) as RecentSearchRecord[];
    for (const s of items) {
      assertAccountOwnership(validSub, s.ownerSub);
    }
    return items.slice(0, safeLimit);
  }

  public async deleteRecentSearch(
    callerSub: string,
    searchedAtISO: string,
    searchId: string
  ): Promise<void> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();

    await docClient.send(
      new DeleteCommand({
        TableName: tableName,
        Key: {
          PK: userPartitionKey(validSub),
          SK: `SEARCH#${searchedAtISO}#${searchId}`,
        },
        ConditionExpression: "ownerSub = :expectedSub",
        ExpressionAttributeValues: {
          ":expectedSub": validSub,
        },
      })
    );
  }

  public async clearAllRecentSearches(callerSub: string): Promise<number> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();

    const response = await docClient.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :skPrefix)",
        ExpressionAttributeValues: {
          ":pk": userPartitionKey(validSub),
          ":skPrefix": "SEARCH#",
        },
      })
    );

    const items = (response.Items ?? []) as { SK?: string; ownerSub?: string }[];
    let deleted = 0;
    for (const item of items) {
      if (item.SK && item.ownerSub === validSub) {
        await docClient.send(
          new DeleteCommand({
            TableName: tableName,
            Key: { PK: userPartitionKey(validSub), SK: item.SK },
            ConditionExpression: "ownerSub = :expectedSub",
            ExpressionAttributeValues: { ":expectedSub": validSub },
          })
        );
        deleted += 1;
      }
    }
    return deleted;
  }

  // ---------------------------------------------------------------------------
  // 5. FAVOURITE DESTINATIONS (`PK = USER#<sub>`, `SK = FAVDEST#<locationId>`)
  // ---------------------------------------------------------------------------
  public async upsertFavouriteDestination(
    callerSub: string,
    favourite: Omit<
      FavouriteDestinationRecord,
      "ownerSub" | "createdAtISO" | "updatedAtISO"
    >
  ): Promise<FavouriteDestinationRecord> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();
    const nowISO = new Date().toISOString();

    const existingRes = await docClient.send(
      new GetCommand({
        TableName: tableName,
        Key: {
          PK: userPartitionKey(validSub),
          SK: `FAVDEST#${favourite.locationId}`,
        },
      })
    );

    const existingItem = existingRes.Item as
      | FavouriteDestinationRecord
      | undefined;
    if (existingItem) {
      assertAccountOwnership(validSub, existingItem.ownerSub);
    }

    const record: FavouriteDestinationRecord = {
      ...favourite,
      ownerSub: validSub,
      createdAtISO: existingItem?.createdAtISO ?? nowISO,
      updatedAtISO: nowISO,
    };

    await docClient.send(
      new PutCommand({
        TableName: tableName,
        Item: {
          ...record,
          PK: userPartitionKey(validSub),
          SK: `FAVDEST#${favourite.locationId}`,
          entityType: "FAVOURITE_DESTINATION",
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

  public async listFavouriteDestinations(
    callerSub: string
  ): Promise<FavouriteDestinationRecord[]> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();

    const response = await docClient.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :skPrefix)",
        ExpressionAttributeValues: {
          ":pk": userPartitionKey(validSub),
          ":skPrefix": "FAVDEST#",
        },
      })
    );

    const items = (response.Items ?? []) as FavouriteDestinationRecord[];
    for (const fav of items) {
      assertAccountOwnership(validSub, fav.ownerSub);
    }
    return items;
  }

  public async removeFavouriteDestination(
    callerSub: string,
    locationId: string
  ): Promise<void> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();

    await docClient.send(
      new DeleteCommand({
        TableName: tableName,
        Key: {
          PK: userPartitionKey(validSub),
          SK: `FAVDEST#${locationId}`,
        },
        ConditionExpression: "ownerSub = :expectedSub",
        ExpressionAttributeValues: {
          ":expectedSub": validSub,
        },
      })
    );
  }

  // ---------------------------------------------------------------------------
  // 6. SAVED RECOVERY ALTERNATIVES (`PK = USER#<sub>`, `SK = JOURNEY#<jId>#REC#<altId>`)
  // ---------------------------------------------------------------------------
  public async saveRecoveryAlternative(
    callerSub: string,
    alternative: Omit<SavedRecoveryAlternativeRecord, "ownerSub" | "savedAtISO">
  ): Promise<SavedRecoveryAlternativeRecord> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();
    const savedAtISO = new Date().toISOString();

    const record: SavedRecoveryAlternativeRecord = {
      ...alternative,
      ownerSub: validSub,
      savedAtISO,
    };

    await docClient.send(
      new PutCommand({
        TableName: tableName,
        Item: {
          ...record,
          PK: userPartitionKey(validSub),
          SK: `JOURNEY#${alternative.journeyId}#REC#${alternative.alternativeId}`,
          GSI1PK: `${userPartitionKey(validSub)}#ENTITY#RECOVERY`,
          GSI1SK: `${savedAtISO}#${alternative.journeyId}#${alternative.alternativeId}`,
          entityType: "RECOVERY_ALTERNATIVE",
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

  public async listSavedRecoveryAlternatives(
    callerSub: string,
    journeyId?: string
  ): Promise<SavedRecoveryAlternativeRecord[]> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();

    if (journeyId) {
      const response = await docClient.send(
        new QueryCommand({
          TableName: tableName,
          KeyConditionExpression: "PK = :pk AND begins_with(SK, :skPrefix)",
          ExpressionAttributeValues: {
            ":pk": userPartitionKey(validSub),
            ":skPrefix": `JOURNEY#${journeyId}#REC#`,
          },
        })
      );

      const items = (response.Items ?? []) as SavedRecoveryAlternativeRecord[];
      for (const rec of items) {
        assertAccountOwnership(validSub, rec.ownerSub);
      }
      return items;
    }

    const response = await docClient.send(
      new QueryCommand({
        TableName: tableName,
        IndexName: "GSI1",
        KeyConditionExpression: "GSI1PK = :gsiPk",
        ScanIndexForward: false,
        ExpressionAttributeValues: {
          ":gsiPk": `${userPartitionKey(validSub)}#ENTITY#RECOVERY`,
        },
      })
    );

    const items = (response.Items ?? []) as SavedRecoveryAlternativeRecord[];
    for (const rec of items) {
      assertAccountOwnership(validSub, rec.ownerSub);
    }
    return items;
  }

  public async deleteRecoveryAlternative(
    callerSub: string,
    journeyId: string,
    alternativeId: string
  ): Promise<void> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();

    await docClient.send(
      new DeleteCommand({
        TableName: tableName,
        Key: {
          PK: userPartitionKey(validSub),
          SK: `JOURNEY#${journeyId}#REC#${alternativeId}`,
        },
        ConditionExpression: "ownerSub = :expectedSub",
        ExpressionAttributeValues: {
          ":expectedSub": validSub,
        },
      })
    );
  }

  // ---------------------------------------------------------------------------
  // 7. NOTIFICATION PREFERENCES & NOTIFICATIONS
  // ---------------------------------------------------------------------------
  public async getNotificationPreferences(
    callerSub: string
  ): Promise<NotificationPreferencesRecord | null> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();

    const response = await docClient.send(
      new GetCommand({
        TableName: tableName,
        Key: {
          PK: userPartitionKey(validSub),
          SK: "NOTIF_PREFS",
        },
      })
    );

    if (!response.Item) return null;
    const item = response.Item as NotificationPreferencesRecord;
    assertAccountOwnership(validSub, item.ownerSub);
    return item;
  }

  public async upsertNotificationPreferences(
    callerSub: string,
    prefs: Omit<NotificationPreferencesRecord, "ownerSub" | "updatedAtISO">
  ): Promise<NotificationPreferencesRecord> {
    const validSub = assertAccountOwnership(callerSub);
    if (prefs.settings.channels.sms && !prefs.smsConsentGranted) {
      throw new ConsentRequiredError(
        "Explicit SMS opt-in consent is required before enabling SMS travel alerts."
      );
    }

    const { docClient, tableName } = this.resolveClient();
    const nowISO = new Date().toISOString();

    const record: NotificationPreferencesRecord = {
      ...prefs,
      ownerSub: validSub,
      smsConsentTimestampISO: prefs.smsConsentGranted
        ? prefs.smsConsentTimestampISO ?? nowISO
        : undefined,
      updatedAtISO: nowISO,
    };

    await docClient.send(
      new PutCommand({
        TableName: tableName,
        Item: {
          ...record,
          PK: userPartitionKey(validSub),
          SK: "NOTIF_PREFS",
          entityType: "NOTIFICATION_PREFERENCES",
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

  public async saveNotification(
    callerSub: string,
    notification: Omit<TravellerNotificationRecord, "ownerSub">
  ): Promise<TravellerNotificationRecord> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();

    const record: TravellerNotificationRecord = {
      ...notification,
      ownerSub: validSub,
    };

    await docClient.send(
      new PutCommand({
        TableName: tableName,
        Item: {
          ...record,
          PK: userPartitionKey(validSub),
          SK: `NOTIF#${notification.createdAtISO}#${notification.notificationId}`,
          entityType: "NOTIFICATION",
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

  public async listNotifications(
    callerSub: string
  ): Promise<TravellerNotificationRecord[]> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();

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

  public async markNotificationRead(
    callerSub: string,
    createdAtISO: string,
    notificationId: string
  ): Promise<void> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();

    await docClient.send(
      new UpdateCommand({
        TableName: tableName,
        Key: {
          PK: userPartitionKey(validSub),
          SK: `NOTIF#${createdAtISO}#${notificationId}`,
        },
        UpdateExpression: "SET isRead = :isRead, readAtISO = :readAtISO",
        ConditionExpression: "ownerSub = :expectedSub",
        ExpressionAttributeValues: {
          ":isRead": true,
          ":readAtISO": new Date().toISOString(),
          ":expectedSub": validSub,
        },
      })
    );
  }

  public async markAllNotificationsRead(callerSub: string): Promise<number> {
    const validSub = assertAccountOwnership(callerSub);
    const unread = (await this.listNotifications(validSub)).filter(
      (n) => !n.isRead
    );
    for (const n of unread) {
      await this.markNotificationRead(validSub, n.createdAtISO, n.notificationId);
    }
    return unread.length;
  }

  // ---------------------------------------------------------------------------
  // 8. TRAVEL EXPENSES (`PK = USER#<sub>`, `SK = EXPENSE#<date>#<id>`)
  // ---------------------------------------------------------------------------
  public async recordTravelExpense(
    callerSub: string,
    expense: Omit<TravelExpenseRecord, "ownerSub" | "createdAtISO">
  ): Promise<TravelExpenseRecord> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();
    const createdAtISO = new Date().toISOString();

    const record: TravelExpenseRecord = {
      ...expense,
      ownerSub: validSub,
      createdAtISO,
    };

    await docClient.send(
      new PutCommand({
        TableName: tableName,
        Item: {
          ...record,
          PK: userPartitionKey(validSub),
          SK: `EXPENSE#${expense.incurredDateISO}#${expense.expenseId}`,
          entityType: "TRAVEL_EXPENSE",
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

  public async updateTravelExpense(
    callerSub: string,
    previousDateISO: string,
    expense: Omit<TravelExpenseRecord, "ownerSub" | "createdAtISO">
  ): Promise<TravelExpenseRecord> {
    const validSub = assertAccountOwnership(callerSub);
    if (previousDateISO !== expense.incurredDateISO) {
      await this.deleteTravelExpense(validSub, previousDateISO, expense.expenseId);
    }
    return this.recordTravelExpense(validSub, expense);
  }

  public async listExpenses(
    callerSub: string
  ): Promise<TravelExpenseRecord[]> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();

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

  public async deleteTravelExpense(
    callerSub: string,
    incurredDateISO: string,
    expenseId: string
  ): Promise<void> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();

    await docClient.send(
      new DeleteCommand({
        TableName: tableName,
        Key: {
          PK: userPartitionKey(validSub),
          SK: `EXPENSE#${incurredDateISO}#${expenseId}`,
        },
        ConditionExpression: "ownerSub = :expectedSub",
        ExpressionAttributeValues: {
          ":expectedSub": validSub,
        },
      })
    );
  }

  // ---------------------------------------------------------------------------
  // 9. EMERGENCY CONTACTS WITH MANDATORY USER CONSENT (`SK = EMERGENCY_CONTACT#<id>`)
  // ---------------------------------------------------------------------------
  public async upsertEmergencyContact(
    callerSub: string,
    contact: Omit<
      EmergencyContactRecord,
      "ownerSub" | "createdAtISO" | "updatedAtISO"
    >
  ): Promise<EmergencyContactRecord> {
    const validSub = assertAccountOwnership(callerSub);
    if (
      contact.consentGranted !== true ||
      !contact.consentStatement.trim() ||
      !contact.consentTimestampISO.trim()
    ) {
      throw new ConsentRequiredError(
        "Explicit user consent and timestamp are required before storing an emergency contact."
      );
    }

    const { docClient, tableName } = this.resolveClient();
    const nowISO = new Date().toISOString();

    const existingRes = await docClient.send(
      new GetCommand({
        TableName: tableName,
        Key: {
          PK: userPartitionKey(validSub),
          SK: `EMERGENCY_CONTACT#${contact.contactId}`,
        },
      })
    );
    const existingItem = existingRes.Item as
      | EmergencyContactRecord
      | undefined;
    if (existingItem) {
      assertAccountOwnership(validSub, existingItem.ownerSub);
    }

    const record: EmergencyContactRecord = {
      ...contact,
      ownerSub: validSub,
      createdAtISO: existingItem?.createdAtISO ?? nowISO,
      updatedAtISO: nowISO,
    };

    await docClient.send(
      new PutCommand({
        TableName: tableName,
        Item: {
          ...record,
          PK: userPartitionKey(validSub),
          SK: `EMERGENCY_CONTACT#${contact.contactId}`,
          entityType: "EMERGENCY_CONTACT",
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

  public async listEmergencyContacts(
    callerSub: string
  ): Promise<EmergencyContactRecord[]> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();

    const response = await docClient.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :skPrefix)",
        ExpressionAttributeValues: {
          ":pk": userPartitionKey(validSub),
          ":skPrefix": "EMERGENCY_CONTACT#",
        },
      })
    );

    const items = (response.Items ?? []) as EmergencyContactRecord[];
    for (const c of items) {
      assertAccountOwnership(validSub, c.ownerSub);
    }
    return items;
  }

  public async deleteEmergencyContact(
    callerSub: string,
    contactId: string
  ): Promise<void> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();

    await docClient.send(
      new DeleteCommand({
        TableName: tableName,
        Key: {
          PK: userPartitionKey(validSub),
          SK: `EMERGENCY_CONTACT#${contactId}`,
        },
        ConditionExpression: "ownerSub = :expectedSub",
        ExpressionAttributeValues: {
          ":expectedSub": validSub,
        },
      })
    );
  }

  // ---------------------------------------------------------------------------
  // 10. JOURNEY HISTORY (`PK = USER#<sub>`, `SK = HISTORY#<ts>#<id>`)
  // ---------------------------------------------------------------------------
  public async recordJourneyHistoryEvent(
    callerSub: string,
    event: Omit<JourneyHistoryEventRecord, "ownerSub">
  ): Promise<JourneyHistoryEventRecord> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();

    const record: JourneyHistoryEventRecord = {
      ...event,
      ownerSub: validSub,
    };

    await docClient.send(
      new PutCommand({
        TableName: tableName,
        Item: {
          ...record,
          PK: userPartitionKey(validSub),
          SK: `HISTORY#${event.occurredAtISO}#${event.eventId}`,
          entityType: "JOURNEY_HISTORY",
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

  public async listJourneyHistory(
    callerSub: string
  ): Promise<JourneyHistoryEventRecord[]> {
    const validSub = assertAccountOwnership(callerSub);
    const { docClient, tableName } = this.resolveClient();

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
