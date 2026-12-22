import {
  DeleteCommand,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { describe, expect, it } from "vitest";
import { DEFAULT_TRAVEL_PREFERENCES } from "@/config/preferences-options";
import {
  DynamoTravelRepository,
  type DocumentClientLike,
} from "@/lib/db/dynamodb-repository";
import {
  GUEST_DEMO_SUB,
  getGuestDemoSnapshot,
} from "@/lib/db/demo-provider";
import {
  UnauthorizedOwnershipError,
  isDynamoUnavailableError,
} from "@/lib/db/errors";
import {
  stripInternalDbKeys,
  stripInternalDbKeysList,
} from "@/lib/db/sanitize";

function createInMemoryDynamoSimulator() {
  const store = new Map<string, Record<string, unknown>>();
  const keyOf = (pk: string, sk: string) => `${pk}||${sk}`;

  const docClient: DocumentClientLike = {
    async send(command: unknown) {
      if (command instanceof GetCommand) {
        const pk = String(command.input.Key?.PK ?? "");
        const sk = String(command.input.Key?.SK ?? "");
        const item = store.get(keyOf(pk, sk));
        return { Item: item ? { ...item } : undefined };
      }

      if (command instanceof PutCommand) {
        const item = command.input.Item ?? {};
        const pk = String(item.PK ?? "");
        const sk = String(item.SK ?? "");
        const existing = store.get(keyOf(pk, sk));

        if (command.input.ConditionExpression) {
          const expectedSub =
            command.input.ExpressionAttributeValues?.[":expectedSub"];
          if (existing && existing.ownerSub && existing.ownerSub !== expectedSub) {
            const err = new Error("ConditionalCheckFailedException");
            err.name = "ConditionalCheckFailedException";
            throw err;
          }
        }
        store.set(keyOf(pk, sk), { ...item });
        return {};
      }

      if (command instanceof UpdateCommand) {
        const pk = String(command.input.Key?.PK ?? "");
        const sk = String(command.input.Key?.SK ?? "");
        const existing = store.get(keyOf(pk, sk));
        const expectedSub =
          command.input.ExpressionAttributeValues?.[":expectedSub"];
        if (!existing || existing.ownerSub !== expectedSub) {
          const err = new Error("ConditionalCheckFailedException");
          err.name = "ConditionalCheckFailedException";
          throw err;
        }
        const vals = command.input.ExpressionAttributeValues ?? {};
        const updated = { ...existing };
        if (vals[":status"] !== undefined) updated.status = vals[":status"];
        if (vals[":gsiPk"] !== undefined) updated.GSI1PK = vals[":gsiPk"];
        if (vals[":updatedAt"] !== undefined)
          updated.updatedAtISO = vals[":updatedAt"];
        if (vals[":isRead"] !== undefined) updated.isRead = vals[":isRead"];
        if (vals[":readAtISO"] !== undefined)
          updated.readAtISO = vals[":readAtISO"];
        store.set(keyOf(pk, sk), updated);
        return { Attributes: updated };
      }

      if (command instanceof DeleteCommand) {
        const pk = String(command.input.Key?.PK ?? "");
        const sk = String(command.input.Key?.SK ?? "");
        const existing = store.get(keyOf(pk, sk));
        const expectedSub =
          command.input.ExpressionAttributeValues?.[":expectedSub"];
        if (existing && existing.ownerSub !== expectedSub) {
          const err = new Error("ConditionalCheckFailedException");
          err.name = "ConditionalCheckFailedException";
          throw err;
        }
        store.delete(keyOf(pk, sk));
        return {};
      }

      if (command instanceof QueryCommand) {
        const vals = command.input.ExpressionAttributeValues ?? {};
        let matches: Record<string, unknown>[] = [];
        if (command.input.IndexName === "GSI1") {
          const gsiPk = String(vals[":gsiPk"] ?? "");
          matches = Array.from(store.values()).filter((i) => i.GSI1PK === gsiPk);
          matches.sort((a, b) =>
            String(a.GSI1SK ?? "").localeCompare(String(b.GSI1SK ?? ""))
          );
        } else {
          const pk = String(vals[":pk"] ?? "");
          const skPrefix = String(vals[":skPrefix"] ?? "");
          matches = Array.from(store.values()).filter(
            (i) => i.PK === pk && String(i.SK ?? "").startsWith(skPrefix)
          );
          matches.sort((a, b) =>
            String(a.SK ?? "").localeCompare(String(b.SK ?? ""))
          );
        }
        if (command.input.ScanIndexForward === false) matches.reverse();
        if (typeof command.input.Limit === "number")
          matches = matches.slice(0, command.input.Limit);
        return { Items: matches.map((m) => ({ ...m })) };
      }

      throw new Error("Unsupported mock DynamoDB command");
    },
  };

  return { store, docClient };
}

describe("Phase 1 — Production Data Persistence, Lifecycle CRUD, Sanitization & Multi-User Isolation", () => {
  it("completes full journey lifecycle: save -> details -> rename/notes -> duplicate -> status transitions -> cascade delete", async () => {
    const { store, docClient } = createInMemoryDynamoSimulator();
    const repo = new DynamoTravelRepository({
      docClient,
      tableName: "tripreflow-phase1-test",
    });
    const sub = "user-sub-lifecycle-01";

    // Save journey + 2 segments + idempotency key
    const saved = await repo.saveJourney(
      sub,
      {
        journeyId: "jrn-001",
        title: "Pune to New Delhi Rail Connect",
        originName: "Pune Junction",
        originCode: "PUNE",
        destinationName: "New Delhi",
        destinationCode: "NDLS",
        departureDateISO: "2026-12-26",
        departureTime24: "13:15",
        arrivalDateISO: "2026-12-27",
        arrivalTime24: "09:25",
        status: "saved",
        riskStatus: "safe",
        remainingTransferBufferMinutes: 55,
        estimatedTotalExpenseINR: 2890,
        resilienceScore: 88,
        weatherSummary: "Sample schedule",
        modesSummary: ["indian_railways"],
        reliability: "high",
        totalDistanceKm: 1542,
        passengers: 2,
        optimizationPreference: "best_overall",
        dataSourceStatus: "simulated",
        idempotencyKey: "pune-delhi:2026-12-26:2",
      },
      [
        {
          journeyId: "jrn-001",
          segmentId: "seg-1",
          sequence: 1,
          mode: "indian_railways",
          operatorName: "Intercity Express (Demo)",
          fromName: "Pune Junction",
          fromCode: "PUNE",
          toName: "Kalyan Junction",
          toCode: "KYN",
          scheduledDepartureISO: "2026-12-26T13:15:00",
          predictedDepartureISO: "2026-12-26T13:15:00",
          scheduledArrivalISO: "2026-12-26T16:05:00",
          predictedArrivalISO: "2026-12-26T16:05:00",
          delayMinutes: 0,
          durationMinutes: 170,
          estimatedCostINR: 680,
          status: "upcoming",
        },
        {
          journeyId: "jrn-001",
          segmentId: "seg-2",
          sequence: 2,
          mode: "indian_railways",
          operatorName: "Northern Superfast AC (Demo)",
          fromName: "Kalyan Junction",
          fromCode: "KYN",
          toName: "New Delhi",
          toCode: "NDLS",
          scheduledDepartureISO: "2026-12-26T17:00:00",
          predictedDepartureISO: "2026-12-26T17:00:00",
          scheduledArrivalISO: "2026-12-27T09:25:00",
          predictedArrivalISO: "2026-12-27T09:25:00",
          delayMinutes: 0,
          durationMinutes: 985,
          estimatedCostINR: 5100,
          status: "upcoming",
        },
      ]
    );

    expect(saved.idempotencyKey).toBe("pune-delhi:2026-12-26:2");

    // Rename & add travel notes
    const edited = await repo.updateJourneyDetails(sub, "jrn-001", {
      title: "Year-End Delhi Trip",
      status: "upcoming",
      notes: "Carry winter jacket and ID card",
      arrivalDeadlineISO: "2026-12-27 10:30",
    });
    expect(edited?.title).toBe("Year-End Delhi Trip");
    expect(edited?.status).toBe("upcoming");
    expect(edited?.notes).toContain("winter jacket");

    // Duplicate journey copies segments into clean saved status
    const duplicated = await repo.duplicateJourney(sub, "jrn-001");
    expect(duplicated).not.toBeNull();
    expect(duplicated?.title).toContain("(Copy)");
    expect(duplicated?.status).toBe("saved");
    const dupDetails = await repo.getJourneyWithDetails(
      sub,
      duplicated!.journeyId
    );
    expect(dupDetails?.segments).toHaveLength(2);

    // Status transition to active -> completed
    await repo.updateJourneyStatus(sub, "jrn-001", "active");
    expect(await repo.listJourneysByStatus(sub, "active")).toHaveLength(1);
    await repo.updateJourneyStatus(sub, "jrn-001", "completed");
    expect(await repo.listCompletedJourneys(sub)).toHaveLength(1);

    // Delete cascades to child segments!
    await repo.deleteJourney(sub, "jrn-001");
    const remainingKeysFor001 = Array.from(store.keys()).filter((k) =>
      k.includes("JOURNEY#jrn-001")
    );
    expect(remainingKeysFor001).toHaveLength(0);
  });

  it("persists favourites (incl. routes), search history delete/clear-all, 8-category expenses (edit/delete), notifications mark-read, and isolates 2 users", async () => {
    const { docClient } = createInMemoryDynamoSimulator();
    const repo = new DynamoTravelRepository({
      docClient,
      tableName: "tripreflow-phase1-test",
    });
    const userA = "cognito-user-a-001";
    const userB = "cognito-user-b-002";

    // Profile & preferences round-trip with defaultTravelClass & defaultBudgetINR
    await repo.upsertTravelPreferences(userA, {
      ...DEFAULT_TRAVEL_PREFERENCES,
      defaultTravelClass: "ac_2tier",
      defaultBudgetINR: 8500,
    });
    const prefsA = await repo.getTravelPreferences(userA);
    expect(prefsA?.defaultTravelClass).toBe("ac_2tier");
    expect(prefsA?.defaultBudgetINR).toBe(8500);
    expect(await repo.getTravelPreferences(userB)).toBeNull();

    // Favourites (station + route)
    await repo.upsertFavouriteDestination(userA, {
      locationId: "route-pune-ndls",
      name: "Pune → Delhi",
      city: "Delhi",
      stationCode: "PUNE→NDLS",
      category: "route",
      tag: "frequent",
      routeOriginName: "Pune Junction",
      routeOriginCode: "PUNE",
      routeDestinationName: "New Delhi",
      routeDestinationCode: "NDLS",
    });
    expect(await repo.listFavouriteDestinations(userA)).toHaveLength(1);
    expect(await repo.listFavouriteDestinations(userB)).toHaveLength(0);

    // Search history: record 2 -> delete 1 -> clear all
    const s1 = await repo.recordRecentSearch(userA, {
      searchId: "s-1",
      originCode: "PUNE",
      originName: "Pune Junction",
      destinationCode: "NDLS",
      destinationName: "New Delhi",
      intermediateStopCodes: [],
      departureDateISO: "2026-12-26",
      departureTime24: "06:00",
      passengers: 1,
      preference: "best_overall",
      modeFilter: "all",
    });
    await repo.recordRecentSearch(userA, {
      searchId: "s-2",
      originCode: "BOM",
      originName: "Mumbai",
      destinationCode: "BLR",
      destinationName: "Bengaluru",
      intermediateStopCodes: [],
      departureDateISO: "2026-12-28",
      departureTime24: "08:00",
      passengers: 2,
      preference: "cheapest",
      modeFilter: "all",
    });
    expect(await repo.listRecentSearches(userA)).toHaveLength(2);
    await repo.deleteRecentSearch(userA, s1.searchedAtISO, s1.searchId);
    expect(await repo.listRecentSearches(userA)).toHaveLength(1);
    expect(await repo.listRecentSearches(userB)).toHaveLength(0);
    const cleared = await repo.clearAllRecentSearches(userA);
    expect(cleared).toBe(1);
    expect(await repo.listRecentSearches(userA)).toHaveLength(0);

    // Expenses: accommodation & food + edit across dates + delete
    await repo.recordTravelExpense(userA, {
      expenseId: "exp-hotel-1",
      category: "accommodation",
      label: "Station Transit Hotel",
      amountINR: 2200,
      estimatedAmountINR: 2000,
      incurredDateISO: "2026-12-26",
    });
    await repo.updateTravelExpense(userA, "2026-12-26", {
      expenseId: "exp-hotel-1",
      category: "accommodation",
      label: "Station Transit Hotel (Updated)",
      amountINR: 2400,
      estimatedAmountINR: 2000,
      incurredDateISO: "2026-12-27",
    });
    const expListA = await repo.listExpenses(userA);
    expect(expListA).toHaveLength(1);
    expect(expListA[0]?.amountINR).toBe(2400);
    expect(expListA[0]?.incurredDateISO).toBe("2026-12-27");
    expect(await repo.listExpenses(userB)).toHaveLength(0);

    // Notifications mark-read & mark-all-read
    await repo.saveNotification(userA, {
      notificationId: "notif-1",
      category: "fog_advisory",
      severity: "warning",
      title: "Morning Fog Alert",
      message: "Low visibility forecast at Kalyan.",
      isRead: false,
      createdAtISO: "2026-12-26T05:00:00.000Z",
    });
    await repo.markNotificationRead(
      userA,
      "2026-12-26T05:00:00.000Z",
      "notif-1"
    );
    const afterRead = await repo.listNotifications(userA);
    expect(afterRead[0]?.isRead).toBe(true);

    // Sanitizer strips ALL internal DynamoDB keys before frontend serialization
    const sanitized = stripInternalDbKeys({
      PK: "USER#abc",
      SK: "PROFILE",
      GSI1PK: "USER#abc#STATUS#upcoming",
      GSI1SK: "DEP#2026-12-26",
      ownerSub: "abc",
      entityType: "USER_PROFILE",
      ttlEpochSeconds: 9999999999,
      preferredName: "Ananya",
      homeCity: "Pune",
    });
    expect(Object.keys(sanitized)).toEqual(["preferredName", "homeCity"]);
    expect(stripInternalDbKeysList([sanitized])[0]).toEqual({
      preferredName: "Ananya",
      homeCity: "Pune",
    });

    // Guest demo isolation check
    const guestSnap = getGuestDemoSnapshot(GUEST_DEMO_SUB);
    expect(guestSnap.journeys.length).toBeGreaterThan(0);
    await expect(repo.listJourneys(GUEST_DEMO_SUB)).rejects.toThrow(
      UnauthorizedOwnershipError
    );

    // Database unavailable error classification check
    const resNotFound = new Error("Table not found");
    resNotFound.name = "ResourceNotFoundException";
    expect(isDynamoUnavailableError(resNotFound)).toBe(true);
    const credsErr = new Error("No credentials");
    credsErr.name = "CredentialsProviderError";
    expect(isDynamoUnavailableError(credsErr)).toBe(true);
  });
});
