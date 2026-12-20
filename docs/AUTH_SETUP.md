# TripReflow — Amazon Cognito & Google OAuth Setup Guide

TripReflow implements server-side authentication using **Amazon Cognito User Pools** (`@aws-sdk/client-cognito-identity-provider`), JWKS ID-token verification (`jose`), OAuth 2.0 Authorization Code + `S256` PKCE for Google federation, CSRF double-submit protection, and encrypted HTTP-only `AES-256-GCM` session cookies (`tripreflow_session`).

---

## 1. Confirmed Callback, Redirect & Sign-Out URLs

These exact URLs are confirmed against TripReflow's OAuth Route Handlers (`src/app/api/auth/oauth/google/route.ts` and `src/app/api/auth/callback/cognito/route.ts`):

### Application Callback URLs (Configure in Cognito App Client -> Hosted UI -> Allowed callback URLs)
- **Local Development:**
  ```text
  http://localhost:3001/api/auth/callback/cognito
  ```
- **Production:**
  ```text
  https://tripreflow.velourastores.in/api/auth/callback/cognito
  ```

### Application Sign-Out URLs (Configure in Cognito App Client -> Hosted UI -> Allowed sign-out URLs)
- **Local Development:**
  ```text
  http://localhost:3001/login
  ```
- **Production:**
  ```text
  https://tripreflow.velourastores.in/login
  ```

### Exact Google Cloud Console Authorized Redirect URI (Configure in Google Cloud -> Credentials -> OAuth 2.0 Client ID)
Google redirects back to your **Amazon Cognito User Pool Domain**, which then redirects to TripReflow's `/api/auth/callback/cognito` endpoint:
```text
https://<your-cognito-domain-prefix>.auth.<aws-region>.amazoncognito.com/oauth2/idpresponse
```
*(If using a custom Cognito domain such as `auth.tripreflow.velourastores.in`, use `https://auth.tripreflow.velourastores.in/oauth2/idpresponse`.)*

### Required OAuth 2.0 Grant & Scopes
- **OAuth 2.0 Grant Type:** `Authorization code grant` (with `S256` PKCE enforced automatically by TripReflow)
- **OpenID Connect Scopes:**
  ```text
  openid email profile
  ```

---

## 2. Step-by-Step Amazon Cognito User Pool Configuration

1. **Create User Pool** in AWS Console (`ap-south-1` recommended):
   - **Sign-in identifiers:** Select **Email**.
   - **Password policy:** Minimum `8` characters, require uppercase, lowercase, and numbers.
   - **MFA:** Optional (or OFF for hackathon evaluation speed).
   - **Self-service account recovery:** Enable **Email only** (delivers 6-digit recovery codes used by `/forgot-password`).
   - **Self-registration:** Enable self-registration and require Cognito to send a **6-digit verification code** to email (`ConfirmSignUpCommand`).
   - **Required attributes:** `email`, `name`.

2. **Configure Cognito Domain:**
   - Under **App integration -> Domain**, create a Cognito domain prefix (e.g. `tripreflow-auth`), producing:
     `https://tripreflow-auth.auth.ap-south-1.amazoncognito.com`
   - Set this full base URL (no trailing slash) as `COGNITO_DOMAIN`.

3. **Configure Google Federated Identity Provider (Optional — powers "Continue with Google"):**
   - In Google Cloud Console -> **APIs & Services -> Credentials**, create an **OAuth 2.0 Web Application Client ID**.
   - Add **Authorized JavaScript origins**:
     `https://<your-cognito-domain-prefix>.auth.<aws-region>.amazoncognito.com`
   - Add **Authorized redirect URI**:
     `https://<your-cognito-domain-prefix>.auth.<aws-region>.amazoncognito.com/oauth2/idpresponse`
   - In AWS Cognito -> **Sign-in experience -> Federated identity provider sign-in -> Add identity provider -> Google**:
     - Paste your Google Client ID and Google Client Secret.
     - Authorized scopes: `openid email profile`.
     - Map attributes: `email -> email`, `name -> name`, `email_verified -> email_verified`.

4. **Create App Client:**
   - Under **App integration -> App clients**, create a **Confidential client** (or Public client; TripReflow supports both with or without `COGNITO_CLIENT_SECRET` by computing `SECRET_HASH` automatically when `COGNITO_CLIENT_SECRET` is provided).
   - **Authentication flows:** Enable:
     - `ALLOW_USER_PASSWORD_AUTH` (required for server-side `InitiateAuthCommand` email/password login)
     - `ALLOW_REFRESH_TOKEN_AUTH` (required for `/api/auth/session` refresh)
   - **Hosted UI settings:**
     - Allowed callback URLs:
       - `http://localhost:3001/api/auth/callback/cognito`
       - `https://tripreflow.velourastores.in/api/auth/callback/cognito`
     - Allowed sign-out URLs:
       - `http://localhost:3001/login`
       - `https://tripreflow.velourastores.in/login`
     - Identity providers: `Cognito user pool` and `Google`
     - OAuth 2.0 grant types: `Authorization code grant`
     - OpenID Connect scopes: `openid`, `email`, `profile`

---

## 3. Security Architecture Summary

- **Zero Client Token Exposure:** Cognito `id_token`, `access_token`, and `refresh_token` are verified on the server and sealed inside an `AES-256-GCM` HTTP-only `SameSite=Lax` cookie (`tripreflow_session`). Client JavaScript never reads raw tokens or passwords.
- **Session Expiration & Remember Me:** Standard sessions expire after `12 hours`; checking **Remember me** extends cookie/ciphertext lifetime to `30 days`.
- **PKCE & OAuth State Validation:** `/api/auth/oauth/google` generates cryptographic `state` and `S256` `code_verifier`, sealing them in a short-lived (`10m`) HTTP-only cookie verified in constant time at `/api/auth/callback/cognito`.
- **CSRF & Open-Redirect Defense:** Mutating endpoints (`/api/auth/*`, `/api/account/*`) enforce `Origin` host matching + double-submit `x-csrf-token` validation, and all `next` redirect paths pass through `validateSafeRedirectPath`.
