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
  ConsentRequiredError,
  UnauthorizedOwnershipError,
} from "@/lib/db/errors";
import { GUEST_DEMO_SUB } from "@/lib/db/demo-provider";

/**
 * Deterministic in-memory DynamoDB single-table simulator supporting PK/SK, GSI1,
 * begins_with, ScanIndexForward, Limit, and ownerSub ConditionExpressions.
 */
function createMockDynamoDocClient() {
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
        const updated = {
          ...existing,
          status: command.input.ExpressionAttributeValues?.[":status"],
          GSI1PK: command.input.ExpressionAttributeValues?.[":gsiPk"],
          updatedAtISO: command.input.ExpressionAttributeValues?.[":updatedAt"],
        };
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
        const values = command.input.ExpressionAttributeValues ?? {};
        let matches: Record<string, unknown>[] = [];

        if (command.input.IndexName === "GSI1") {
          const gsiPk = String(values[":gsiPk"] ?? "");
          matches = Array.from(store.values()).filter(
            (item) => item.GSI1PK === gsiPk
          );
          matches.sort((a, b) =>
            String(a.GSI1SK ?? "").localeCompare(String(b.GSI1SK ?? ""))
          );
        } else {
          const pk = String(values[":pk"] ?? "");
          const skPrefix = String(values[":skPrefix"] ?? "");
          matches = Array.from(store.values()).filter(
            (item) =>
              item.PK === pk && String(item.SK ?? "").startsWith(skPrefix)
          );
          matches.sort((a, b) =>
            String(a.SK ?? "").localeCompare(String(b.SK ?? ""))
          );
        }

        if (command.input.ScanIndexForward === false) {
          matches.reverse();
        }
        if (typeof command.input.Limit === "number") {
          matches = matches.slice(0, command.input.Limit);
        }

        return { Items: matches.map((m) => ({ ...m })) };
      }

      throw new Error("Unsupported DynamoDB command in test simulator");
    },
  };

  return { store, docClient };
}

describe("P0 Amazon DynamoDB Single-Table Repository, Consent Rules & User Isolation", () => {
  it("persists all 11 account domains and enforces strict cross-user sub isolation", async () => {
    const { store, docClient } = createMockDynamoDocClient();
    const repo = new DynamoTravelRepository({
      docClient,
      tableName: "tripreflow-main-test",
    });

    expect(repo.isConfigured).toBe(true);

    const userA = "cognito-sub-user-alpha";
    const userB = "cognito-sub-user-bravo";

    // 1. User Profile & Travel Preferences
    const profileA = await repo.upsertUserProfile(userA, {
      email: "alpha@example.com",
      fullName: "Ananya Deshmukh",
      preferredName: "Ananya",
      homeCity: "Pune",
      preferredLanguage: "en-IN",
      timeZone: "Asia/Kolkata",
      theme: "light",
      onboardingCompleted: true,
    });
    expect(profileA.ownerSub).toBe(userA);
    expect((await repo.getUserProfile(userA))?.preferredName).toBe("Ananya");
    expect(await repo.getUserProfile(userB)).toBeNull();

    await repo.upsertTravelPreferences(userA, DEFAULT_TRAVEL_PREFERENCES);
    expect(
      (await repo.getTravelPreferences(userA))?.preferredTransferBufferMinutes
    ).toBe(DEFAULT_TRAVEL_PREFERENCES.preferredTransferBufferMinutes);
    expect(await repo.getTravelPreferences(userB)).toBeNull();

    // 2, 3, 4. Saved, Upcoming & Completed Journeys + GSI1 lifecycle transitions
    await repo.saveJourney(
      userA,
      {
        journeyId: "jrn-upcoming-001",
        title: "Pune to New Delhi Connected Rail",
        originName: "Pune Junction",
        originCode: "PUNE",
        destinationName: "New Delhi",
        destinationCode: "NDLS",
        departureDateISO: "2026-12-24",
        departureTime24: "06:10",
        arrivalDateISO: "2026-12-25",
        arrivalTime24: "08:35",
        status: "upcoming",
        riskStatus: "safe",
        remainingTransferBufferMinutes: 45,
        estimatedTotalExpenseINR: 2450,
        resilienceScore: 86,
        weatherSummary: "Light morning mist",
        modesSummary: ["indian_railways"],
        reliability: "high",
      },
      [
        {
          journeyId: "jrn-upcoming-001",
          segmentId: "seg-1",
          sequence: 1,
          mode: "indian_railways",
          operatorName: "Central Railway",
          serviceCode: "12124",
          fromName: "Pune Junction",
          fromCode: "PUNE",
          toName: "Mumbai CSMT",
          toCode: "CSMT",
          scheduledDepartureISO: "2026-12-24T06:10:00",
          predictedDepartureISO: "2026-12-24T06:10:00",
          scheduledArrivalISO: "2026-12-24T09:25:00",
          predictedArrivalISO: "2026-12-24T09:25:00",
          delayMinutes: 0,
          durationMinutes: 195,
          estimatedCostINR: 450,
          status: "upcoming",
        },
      ]
    );

    await repo.saveJourney(
      userA,
      {
        journeyId: "jrn-saved-002",
        title: "Pune to Bengaluru Multimodal",
        originName: "Pune Junction",
        originCode: "PUNE",
        destinationName: "Bengaluru",
        destinationCode: "SBC",
        departureDateISO: "2026-12-28",
        departureTime24: "20:00",
        arrivalDateISO: "2026-12-29",
        arrivalTime24: "09:15",
        status: "saved",
        riskStatus: "safe",
        remainingTransferBufferMinutes: 60,
        estimatedTotalExpenseINR: 1650,
        resilienceScore: 82,
        weatherSummary: "Clear",
        modesSummary: ["bus_private"],
        reliability: "moderate",
      },
      []
    );

    expect(await repo.listUpcomingJourneys(userA)).toHaveLength(1);
    expect(await repo.listJourneysByStatus(userA, "saved")).toHaveLength(1);
    expect(await repo.listCompletedJourneys(userA)).toHaveLength(0);

    // Transition jrn-upcoming-001 -> completed and verify GSI1 index update
    await repo.updateJourneyStatus(userA, "jrn-upcoming-001", "completed");
    expect(await repo.listUpcomingJourneys(userA)).toHaveLength(0);
    expect(await repo.listCompletedJourneys(userA)).toHaveLength(1);

    // User B sees zero journeys from User A
    expect(await repo.listJourneys(userB)).toHaveLength(0);
    expect(await repo.listCompletedJourneys(userB)).toHaveLength(0);

    // 5. Recent Searches (with 90-day TTL)
    const searchRec = await repo.recordRecentSearch(userA, {
      searchId: "srch-001",
      originCode: "PUNE",
      originName: "Pune Junction",
      destinationCode: "NDLS",
      destinationName: "New Delhi",
      intermediateStopCodes: ["MMCT"],
      departureDateISO: "2026-12-24",
      departureTime24: "06:00",
      passengers: 2,
      preference: "best_overall",
      modeFilter: "all",
    });
    expect(searchRec.ttlEpochSeconds).toBeGreaterThan(
      Math.floor(Date.now() / 1000)
    );
    expect(await repo.listRecentSearches(userA)).toHaveLength(1);
    expect(await repo.listRecentSearches(userB)).toHaveLength(0);

    // 6. Favourite Destinations
    await repo.upsertFavouriteDestination(userA, {
      locationId: "pune-jn",
      name: "Pune Junction",
      city: "Pune",
      stationCode: "PUNE",
      category: "railway_station",
      tag: "frequent",
    });
    expect(await repo.listFavouriteDestinations(userA)).toHaveLength(1);
    expect(await repo.listFavouriteDestinations(userB)).toHaveLength(0);

    // 7. Saved Recovery Alternatives
    await repo.saveRecoveryAlternative(userA, {
      journeyId: "jrn-upcoming-001",
      alternativeId: "rec-kalyan-switch",
      title: "Switch at Kalyan Junction to Rajdhani Feeder",
      switchingStationName: "Kalyan Junction",
      switchingStationCode: "KYN",
      departureTimeLabel: "09:50",
      arrivalTimeLabel: "08:35 (+1d)",
      additionalCostINR: 320,
      decisionDeadlineLabel: "08:55",
      modes: ["mumbai_local", "indian_railways"],
      isSelected: true,
      summary: "Bypasses CSMT terminal transfer bottleneck.",
    });
    expect(await repo.listSavedRecoveryAlternatives(userA)).toHaveLength(1);
    expect(
      await repo.listSavedRecoveryAlternatives(userA, "jrn-upcoming-001")
    ).toHaveLength(1);
    expect(await repo.listSavedRecoveryAlternatives(userB)).toHaveLength(0);

    // 8. Notification Preferences (SMS opt-in consent check)
    await expect(
      repo.upsertNotificationPreferences(userA, {
        settings: {
          ...DEFAULT_TRAVEL_PREFERENCES.notifications,
          channels: { inApp: true, email: true, sms: true },
        },
        alertPhoneE164: "+919876543210",
        smsConsentGranted: false,
        quietHoursStart24: "23:00",
        quietHoursEnd24: "06:00",
      })
    ).rejects.toThrow(ConsentRequiredError);

    const notifPrefs = await repo.upsertNotificationPreferences(userA, {
      settings: {
        ...DEFAULT_TRAVEL_PREFERENCES.notifications,
        channels: { inApp: true, email: true, sms: true },
      },
      alertPhoneE164: "+919876543210",
      smsConsentGranted: true,
      quietHoursStart24: "23:00",
      quietHoursEnd24: "06:00",
    });
    expect(notifPrefs.smsConsentTimestampISO).toBeTruthy();

    // 9. Travel Expenses
    await repo.recordTravelExpense(userA, {
      expenseId: "exp-101",
      journeyId: "jrn-upcoming-001",
      category: "rail",
      label: "Pune–Mumbai Express Fare",
      amountINR: 450,
      incurredDateISO: "2026-12-24",
    });
    expect(await repo.listExpenses(userA)).toHaveLength(1);
    expect(await repo.listExpenses(userB)).toHaveLength(0);

    // 10. Emergency Contacts with Mandatory User Consent
    await expect(
      repo.upsertEmergencyContact(userA, {
        contactId: "ec-1",
        contactName: "Vikram Deshmukh",
        relationship: "Parent",
        phoneE164: "+919812345678",
        notifyOnSevereDisruption: true,
        notifyOnMissedLastConnection: true,
        consentGranted: false,
        consentStatement: "I consent to share disruption alerts.",
        consentTimestampISO: "2026-12-21T08:00:00.000Z",
      })
    ).rejects.toThrow(ConsentRequiredError);

    await repo.upsertEmergencyContact(userA, {
      contactId: "ec-1",
      contactName: "Vikram Deshmukh",
      relationship: "Parent",
      phoneE164: "+919812345678",
      notifyOnSevereDisruption: true,
      notifyOnMissedLastConnection: true,
      consentGranted: true,
      consentStatement:
        "I confirm I have permission from Vikram Deshmukh to send severe disruption alerts.",
      consentTimestampISO: "2026-12-21T08:00:00.000Z",
    });
    expect(await repo.listEmergencyContacts(userA)).toHaveLength(1);
    expect(await repo.listEmergencyContacts(userB)).toHaveLength(0);

    // 11. Tampered cross-account item under User B's partition is caught on read
    store.set("USER#cognito-sub-user-bravo||PROFILE", {
      PK: "USER#cognito-sub-user-bravo",
      SK: "PROFILE",
      ownerSub: userA,
      email: "spoofed@example.com",
    });
    await expect(repo.getUserProfile(userB)).rejects.toThrow(
      UnauthorizedOwnershipError
    );

    // Guest demo sentinel is rejected on all private repository calls
    await expect(repo.listJourneys(GUEST_DEMO_SUB)).rejects.toThrow(
      UnauthorizedOwnershipError
    );
  });
});
