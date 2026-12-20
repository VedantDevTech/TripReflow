# TripReflow — Amazon DynamoDB Database Architecture & Setup Guide

TripReflow uses **Amazon DynamoDB** (`@aws-sdk/client-dynamodb` + `@aws-sdk/lib-dynamodb`) with a scalable **Single-Table Design** partitioned by the user's verified Amazon Cognito subject identifier (`sub`).

> **Strict Isolation Guarantee:** Real authenticated user operations (`DynamoTravelRepository` in `src/lib/db/dynamodb-repository.ts`) and Guest Demo sample data (`GuestDemoDataProvider` in `src/lib/db/demo-provider.ts`) are strictly separated. When `DYNAMODB_MAIN_TABLE` is unconfigured, private writes throw `DatabaseNotConfiguredError` (`503`) and are **never** saved to a demo store.

---

## 1. Table Specification

- **Default Table Name Placeholder:** `tripreflow-main-dev` (local) / `tripreflow-main-prod` (production)
- **Environment Variable:** `DYNAMODB_MAIN_TABLE`
- **Billing Mode:** `PAY_PER_REQUEST` (On-Demand — zero idle throughput provisioning)
- **Primary Key:**
  - Partition Key: `PK` (`String`)
  - Sort Key: `SK` (`String`)
- **Global Secondary Index (`GSI1`):**
  - Partition Key: `GSI1PK` (`String`)
  - Sort Key: `GSI1SK` (`String`)
  - Projection: `ALL`
- **Time-to-Live (TTL):** Enabled on attribute `ttlEpochSeconds`
- **Point-in-Time Recovery (PITR) & Server-Side Encryption (SSE):** Enabled in `infra/dynamodb-table.cloudformation.yaml`

---

## 2. Entity Key Schema & Access Patterns

Every private account record sets `PK = USER#<cognito_sub>` and stores `ownerSub = <cognito_sub>`. Every read validates `item.ownerSub === callerSub`, and every write/delete includes a DynamoDB `ConditionExpression` (`attribute_not_exists(ownerSub) OR ownerSub = :sub`) to prevent cross-account tampering.

| Entity | `PK` | `SK` | `GSI1PK` | `GSI1SK` | Access Pattern |
|---|---|---|---|---|---|
| **User Profile** | `USER#<sub>` | `PROFILE` | — | — | `GetItem` / `PutItem` on login, onboarding & `/settings` |
| **Travel Preferences** | `USER#<sub>` | `PREFERENCES` | — | — | `GetItem` / `PutItem` for modes, priority, buffer, accessibility & privacy |
| **Saved Journey** | `USER#<sub>` | `JOURNEY#<journeyId>` | `USER_STATUS#<sub>#<status>` | `<departureDateISO>#<journeyId>` | List user journeys (`SK begins_with JOURNEY#` without `#SEG#`/`#REC#`) or query by status (`upcoming`, `active`, `disrupted`) via `GSI1` |
| **Journey Segment** | `USER#<sub>` | `JOURNEY#<journeyId>#SEG#<001>` | — | — | Fetch complete journey + ordered segments + recovery options in a single `Query` (`SK begins_with JOURNEY#<journeyId>`) |
| **Recovery Alternative** | `USER#<sub>` | `JOURNEY#<journeyId>#REC#<altId>` | — | — | Stored & retrieved alongside parent journey in single `Query` |
| **Notification** | `USER#<sub>` | `NOTIF#<createdAtISO>#<notifId>` | — | — | Newest-first alert feed (`SK begins_with NOTIF#`, `ScanIndexForward: false`) |
| **Travel Expense** | `USER#<sub>` | `EXPENSE#<incurredDateISO>#<expenseId>` | — | — | Chronological fare & TDR ledger (`SK begins_with EXPENSE#`) |
| **Journey History** | `USER#<sub>` | `HISTORY#<occurredAtISO>#<eventId>` | — | — | Audit log of trip creation, delays & simulations (`SK begins_with HISTORY#`, `ScanIndexForward: false`) |

---

## 3. Provisioning Template (Do Not Deploy Until Ready)

A complete AWS CloudFormation template is provided at `infra/dynamodb-table.cloudformation.yaml`.

When the project owner is ready to create the table in AWS (`ap-south-1`), run:

```bash
aws cloudformation deploy \
  --region ap-south-1 \
  --template-file infra/dynamodb-table.cloudformation.yaml \
  --stack-name tripreflow-database-dev \
  --parameter-overrides EnvironmentName=dev TableName=tripreflow-main-dev
```

Then set `DYNAMODB_MAIN_TABLE=tripreflow-main-dev` in `.env.local` (or EC2 environment variables).
