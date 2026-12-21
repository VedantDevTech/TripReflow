# TripReflow — Amazon DynamoDB Single-Table Architecture & AWS Console Setup Guide

TripReflow persists private authenticated account data in **Amazon DynamoDB** (`@aws-sdk/client-dynamodb` + `@aws-sdk/lib-dynamodb`) using a **Single-Table Design** partitioned strictly by the authenticated user's server-verified Amazon Cognito subject identifier (`sub`).

> **Strict Data Isolation & Fallback Policy:**
> 1. Every private account entity is keyed under `PK = USER#<cognito_sub>` and carries `ownerSub = <cognito_sub>`.
> 2. Every read verifies `item.ownerSub === callerSub`, and every write/update/delete enforces a DynamoDB `ConditionExpression` (`attribute_not_exists(ownerSub) OR ownerSub = :expectedSub` / `ownerSub = :expectedSub`).
> 3. Real user data is **never** written to `GuestDemoDataProvider`. When `DYNAMODB_MAIN_TABLE` is unconfigured, onboarding and profile preferences operate in an encrypted HTTP-only temporary session mode (`storageMode: "temporary_session"`) with an explicit notice, while persistent account endpoints return HTTP `503 DATABASE_NOT_CONFIGURED`.

---

## 1. Table & Index Specification

| Setting | Production Value | Local / Dev Value |
|---|---|---|
| **Table Name (`DYNAMODB_MAIN_TABLE`)** | `tripreflow-main-prod` | `tripreflow-main-dev` |
| **AWS Region (`AWS_REGION`)** | `ap-south-1` (Mumbai) | `ap-south-1` |
| **Capacity / Billing Mode** | **On-Demand (`PAY_PER_REQUEST`)** | **On-Demand (`PAY_PER_REQUEST`)** |
| **Partition Key (HASH)** | `PK` (`String`) | `PK` (`String`) |
| **Sort Key (RANGE)** | `SK` (`String`) | `SK` (`String`) |
| **Global Secondary Index (`GSI1`)** | `GSI1PK` (`String`, HASH) + `GSI1SK` (`String`, RANGE), Projection `ALL` | Same |
| **Time to Live (TTL)** | Enabled on `ttlEpochSeconds` | Enabled on `ttlEpochSeconds` |
| **Encryption & Backups** | AWS-owned SSE (`SSEEnabled: true`) + Point-in-Time Recovery (`PITR`) | Enabled |

---

## 2. Complete Single-Table Entity Matrix (11 Account Domains)

| # | Domain | `PK` | `SK` | `GSI1PK` | `GSI1SK` | Server API Route |
|---|---|---|---|---|---|---|
| 1 | **User Profile** | `USER#<sub>` | `PROFILE` | — | — | `/api/account/profile` |
| 2 | **Travel Preferences** | `USER#<sub>` | `PREFERENCES` | — | — | `/api/account/preferences` |
| 3 | **Saved / Upcoming / Completed Journeys** | `USER#<sub>` | `JOURNEY#<journeyId>` | `USER#<sub>#STATUS#<status>` | `DEP#<dateISO>#<time24>#<journeyId>` | `/api/account/journeys` |
| 4 | **Journey Segments** | `USER#<sub>` | `JOURNEY#<journeyId>#SEG#<seq>` | — | — | `/api/account/journeys` |
| 5 | **Recent Searches** *(90-day TTL)* | `USER#<sub>` | `SEARCH#<searchedAtISO>#<searchId>` | — | — | `/api/account/searches` |
| 6 | **Favourite Destinations** | `USER#<sub>` | `FAVDEST#<locationId>` | — | — | `/api/account/favourites` |
| 7 | **Saved Recovery Alternatives** | `USER#<sub>` | `JOURNEY#<journeyId>#REC#<altId>` | `USER#<sub>#ENTITY#RECOVERY` | `<savedAtISO>#<journeyId>#<altId>` | `/api/account/recoveries` |
| 8 | **Notification Preferences** *(SMS consent enforced)* | `USER#<sub>` | `NOTIF_PREFS` | — | — | `/api/account/notifications` |
| 9 | **Traveller Notifications** | `USER#<sub>` | `NOTIF#<createdAtISO>#<notifId>` | — | — | `/api/account/notifications` |
| 10 | **Travel Expenses** | `USER#<sub>` | `EXPENSE#<incurredDateISO>#<expenseId>` | — | — | `/api/account/expenses` |
| 11 | **Emergency Contacts** *(explicit user consent mandatory)* | `USER#<sub>` | `EMERGENCY_CONTACT#<contactId>` | — | — | `/api/account/emergency-contacts` |
| 12 | **Journey Change History** | `USER#<sub>` | `HISTORY#<occurredAtISO>#<eventId>` | — | — | Read via workspace snapshot |

---

## 3. Option A — Exact AWS Console Step-by-Step Setup

### Step 1: Create the DynamoDB Table (`ap-south-1`)
1. Sign in to the **AWS Management Console** and switch region to **Asia Pacific (Mumbai) `ap-south-1`**.
2. Open **DynamoDB** → **Tables** → click **Create table**.
3. Enter:
   - **Table name:** `tripreflow-main-prod`
   - **Partition key:** `PK` (Type: `String`)
   - **Sort key:** `SK` (Type: `String`)
4. Under **Table settings**, select **Customize settings**:
   - **Table class:** DynamoDB Standard
   - **Capacity calculator / Read-write capacity settings:** Select **On-demand** (`PAY_PER_REQUEST` — zero idle cost when no requests run).
5. Under **Secondary indexes**, click **Create global index**:
   - **Partition key:** `GSI1PK` (Type: `String`)
   - **Sort key:** `GSI1SK` (Type: `String`)
   - **Index name:** `GSI1`
   - **Attribute projections:** `All`
   - Click **Create index**.
6. Under **Encryption at rest**, keep **Owned by Amazon DynamoDB** (free default SSE).
7. Click **Create table** and wait ~30 seconds until status is **Active**.
8. Open `tripreflow-main-prod` → **Additional settings** tab → **Time to live (TTL)** → click **Turn on** → enter attribute name `ttlEpochSeconds` → **Turn on TTL**.
9. *(Recommended)* Under **Backups** tab → **Point-in-time recovery (PITR)** → click **Edit** → enable PITR.

### Step 2: Attach Least-Privilege IAM Role to EC2 (`t3.small`)
1. Open **IAM** → **Policies** → **Create policy** → switch to **JSON** editor.
2. Paste `infra/iam-ec2-least-privilege-policy.json`, replacing `<AWS_ACCOUNT_ID>` with your 12-digit AWS Account ID.
3. Name the policy `tripreflow-dynamodb-access-prod` and click **Create policy**.
4. Open **IAM** → **Roles** → **Create role**:
   - **Trusted entity type:** AWS service
   - **Use case:** EC2
   - Attach `tripreflow-dynamodb-access-prod`
   - Name the role `tripreflow-ec2-role-prod` and click **Create role**.
5. Open **EC2** → **Instances** → select your TripReflow Ubuntu instance → **Actions** → **Security** → **Modify IAM role** → select `tripreflow-ec2-role-prod` → **Update IAM role**.

### Step 3: Enable Environment Variables on EC2
In `/var/www/tripreflow/.env.production` (or `.env.local` on EC2), set:

```bash
AWS_REGION=ap-south-1
AWS_USE_IAM_ROLE=true
DYNAMODB_MAIN_TABLE=tripreflow-main-prod
```

Then reload PM2 gracefully (`pm2 restart tripreflow --update-env`).

---

## 4. Option B — One-Command CloudFormation Deployment

Alternatively, deploy `infra/dynamodb-table.cloudformation.yaml` via AWS CLI:

```bash
aws cloudformation deploy \
  --region ap-south-1 \
  --template-file infra/dynamodb-table.cloudformation.yaml \
  --stack-name tripreflow-database-prod \
  --capabilities CAPABILITY_NAMED_IAM \
  --parameter-overrides EnvironmentName=prod CreateEc2InstanceProfile=true
```
