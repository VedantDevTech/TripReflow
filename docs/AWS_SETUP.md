# TripReflow — AWS Architecture & Environment Setup Guide

This guide documents how to configure Amazon Web Services (AWS) resources for **TripReflow** in both local development (`http://localhost:3001`) and production deployment on **AWS EC2** (`https://tripreflow.velourastores.in`).

> **Important Security Policy:** Never commit `.env`, `.env.local`, AWS access keys, Cognito client secrets, Google OAuth secrets, or `AUTH_SESSION_SECRET` to Git. All server secrets remain strictly server-only (never prefixed with `NEXT_PUBLIC_`).

---

## 1. Architecture Overview

| Service | Purpose in Phase 2B | Provisioning Status |
|---|---|---|
| **Amazon EC2** | Runs Next.js 15 App Router server (`next start -p 3001`) behind reverse proxy / TLS | Ready for deployment (not provisioned yet) |
| **Amazon Cognito User Pools** | Email/password sign-up, 6-digit email verification, password reset, and federated Google Sign-In (`S256` PKCE) | Code implemented (`src/lib/auth/*`); requires owner pool configuration |
| **Amazon DynamoDB** | Single-table storage for User Profiles, Travel Preferences, Journeys, Segments, Recovery Alternatives, Notifications, Expenses, and History | Code + CloudFormation template (`infra/dynamodb-table.cloudformation.yaml`) ready |
| **AWS IAM** | Least-privilege EC2 Instance Role (production) or scoped IAM user (local development) | Policy JSON provided below |

---

## 2. Required Environment Variables

Copy `.env.example` to `.env.local` for local development (never commit `.env.local`):

```bash
# Runtime & Port Isolation (Port 3001 mandatory so Port 3000 stays untouched)
NODE_ENV=development
PORT=3001
NEXT_PUBLIC_APP_URL=http://localhost:3001

# AWS Region
AWS_REGION=ap-south-1

# Local Development Only (On AWS EC2, omit static keys and attach IAM Instance Profile instead)
AWS_ACCESS_KEY_ID=your_aws_access_key_id_placeholder
AWS_SECRET_ACCESS_KEY=your_aws_secret_access_key_placeholder

# Amazon Cognito Authentication (Server-Only)
COGNITO_USER_POOL_ID=ap-south-1_XXXXXXXXX
COGNITO_CLIENT_ID=your_cognito_app_client_id_placeholder
COGNITO_CLIENT_SECRET=your_cognito_client_secret_placeholder
COGNITO_DOMAIN=https://your-domain-prefix.auth.ap-south-1.amazoncognito.com
COGNITO_REDIRECT_URI=http://localhost:3001/api/auth/callback/cognito
COGNITO_LOGOUT_URI=http://localhost:3001/login

# Session Cookie Encryption (Generate via: openssl rand -base64 48)
AUTH_SESSION_SECRET=replace_with_minimum_32_character_random_secret_string

# Amazon DynamoDB Single-Table Name (Server-Only)
DYNAMODB_MAIN_TABLE=tripreflow-main-dev
```

### Graceful Unconfigured Behavior
- When `COGNITO_USER_POOL_ID`, `COGNITO_CLIENT_ID`, or `AUTH_SESSION_SECRET` are absent or left as placeholders, TripReflow keeps sign-in, registration, and password reset honestly disabled with a concise notice while keeping `/demo` (Guest Demo Workspace) 100% functional.
- When `DYNAMODB_MAIN_TABLE` is absent or left as a placeholder, private account mutations return HTTP `503 DATABASE_NOT_CONFIGURED` and **never** fall back to saving real user information in the demonstration store.

---

## 3. Minimum Necessary IAM Policy (Least Privilege)

Attach the following IAM policy to your **EC2 Instance Profile** in production (replace `<AWS_REGION>`, `<AWS_ACCOUNT_ID>`, `<USER_POOL_ID>`, and `<TABLE_NAME>`):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "TripReflowDynamoDBSingleTableAccess",
      "Effect": "Allow",
      "Action": [
        "dynamodb:GetItem",
        "dynamodb:PutItem",
        "dynamodb:UpdateItem",
        "dynamodb:DeleteItem",
        "dynamodb:Query",
        "dynamodb:BatchWriteItem"
      ],
      "Resource": [
        "arn:aws:dynamodb:<AWS_REGION>:<AWS_ACCOUNT_ID>:table/<TABLE_NAME>",
        "arn:aws:dynamodb:<AWS_REGION>:<AWS_ACCOUNT_ID>:table/<TABLE_NAME>/index/GSI1"
      ]
    },
    {
      "Sid": "TripReflowCognitoAppClientOperations",
      "Effect": "Allow",
      "Action": [
        "cognito-idp:DescribeUserPoolClient"
      ],
      "Resource": "arn:aws:cognito-idp:<AWS_REGION>:<AWS_ACCOUNT_ID>:userpool/<USER_POOL_ID>"
    }
  ]
}
```

> **Note:** Standard end-user operations (`SignUp`, `ConfirmSignUp`, `ResendConfirmationCode`, `InitiateAuth`, `ForgotPassword`, `ConfirmForgotPassword`, `GlobalSignOut`) authenticate via the Cognito App Client ID (`+ SECRET_HASH` if a client secret is configured) and do not require broad `Admin*` IAM permissions.

---

## 4. Local Development vs. Production EC2 Configuration

### Local Development (`http://localhost:3001`)
1. Run `npm install`.
2. Populate `.env.local` using the local callback URL `http://localhost:3001/api/auth/callback/cognito`.
3. Start the server on port `3001`:
   ```bash
   npm run dev
   ```

### Production AWS EC2 (`https://tripreflow.velourastores.in`)
1. Attach the IAM Instance Role above to the EC2 instance (do **not** store long-lived `AWS_ACCESS_KEY_ID` keys on EC2).
2. Set production environment variables:
   - `NODE_ENV=production`
   - `PORT=3001`
   - `NEXT_PUBLIC_APP_URL=https://tripreflow.velourastores.in`
   - `COGNITO_REDIRECT_URI=https://tripreflow.velourastores.in/api/auth/callback/cognito`
   - `COGNITO_LOGOUT_URI=https://tripreflow.velourastores.in/login`
   - `DYNAMODB_MAIN_TABLE=tripreflow-main-prod`
3. Build and run the Next.js server:
   ```bash
   npm ci
   npm run build
   npm run start
   ```
4. Configure Nginx / Application Load Balancer to terminate HTTPS (`443`) for `tripreflow.velourastores.in` and reverse-proxy traffic to `http://127.0.0.1:3001` with `X-Forwarded-Proto: https` and `Host` headers preserved.
