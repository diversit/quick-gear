# App Store CI/CD Pipeline — Design Spec

**Date:** 2026-03-27
**Status:** Approved

## Problem

Quick Gear is ready for App Store publication. Currently, releasing to TestFlight and App Store requires manual work outside of git — no automated pipeline exists.

**Goal:** Automate the path from code to App Store:

- Every merge to `main` → auto-build and push to TestFlight
- Every GitHub release → auto-build and submit for App Store review

---

## Architecture

### Tech Stack

| Component            | Choice                          | Reason                                                                      |
| -------------------- | ------------------------------- | --------------------------------------------------------------------------- |
| Build system         | EAS (Expo Application Services) | Native Expo managed workflow tooling, free tier sufficient for personal app |
| Build & deploy CI/CD | EAS Workflows                   | Native Expo integration — no token setup, tighter EAS Build/Submit coupling |
| Test CI/CD           | GitHub Actions                  | Lightweight test runner for branches/PRs, no EAS involved                   |
| Submission           | EAS Submit                      | Handles TestFlight and App Store submission via API                         |
| Version control      | Git tags (GitHub releases)      | Semantic versioning tied to git history                                     |

### EAS Configuration

**File:** `eas.json`

Two build profiles:

| Profile      | Purpose              | Build type                      | Submission       |
| ------------ | -------------------- | ------------------------------- | ---------------- |
| `preview`    | TestFlight builds    | Simulator build (IPA)           | TestFlight       |
| `production` | App Store submission | Archive with production signing | App Store review |

Both profiles:

- iOS only (Android not supported)
- Auto-sign using App Store Connect API key (configured once via `eas credentials`, stored in EAS credential store)
- Same version/build number (sourced from git tag during release)

### GitHub Actions Workflow

**Location:** `.github/workflows/`

#### Workflow: `test.yml`

**Trigger:** Push to any branch **except** `main`; pull requests targeting `main`

**Rationale:** Tests run on feature branches and PRs. By the time code merges to `main`, tests have already passed — no need to re-run in the EAS Workflows.

**Jobs:**

1. `test`:
   - Check out code
   - Install dependencies (`npm ci`)
   - Run Jest unit tests (`npm test`)
   - Run TypeScript type check (`npm run typecheck`)

**Environment variables:** None required (pure Node.js, no EAS).

### EAS Workflows

**Location:** `.eas/workflows/`

EAS Workflows run natively on EAS infrastructure — no `EAS_TOKEN` needed, authentication is implicit.

#### Workflow 1: `testflight.yaml`

**Trigger:** Push to `main` branch

**Jobs:**

1. `build`:
   - `type: build`
   - `platform: ios`
   - `profile: preview`
2. `submit`:
   - `type: submit`
   - depends on `build` output (`build_id`)
   - `profile: preview` (targets TestFlight)

#### Workflow 2: `appstore.yaml`

**Trigger:** Push of tag matching `v*` (created automatically when a GitHub Release is published)

**Note on GitHub Releases:** Creating a GitHub Release always pushes a git tag. EAS Workflows trigger on `on: push: tags: ['v*']`, so GitHub Release creation is the correct release mechanism — no separate tag push needed.

**Jobs:**

1. `build`:
   - `type: build`
   - `platform: ios`
   - `profile: production`
2. `submit`:
   - `type: submit`
   - depends on `build` output (`build_id`)
   - `profile: production` (targets App Store review)

### Secrets & Credentials

**EAS Credential Store** — EAS manages Apple credentials internally, configured once via CLI:

```bash
eas credentials --platform ios
# → Choose: App Store Connect: Manage your API Key
# → Set up your project to use an API Key for EAS Submit
```

This stores the key in EAS and writes `ascApiKeyId` + `ascApiKeyIssuerId` into `eas.json`. No manual env var setup. EAS Workflows authenticate implicitly.

**GitHub Secrets:** None required (test workflow uses no external services).

### Data Flow

```
Push to feature branch / PR
    ↓
test.yml (GitHub Actions) triggers
    ↓
npm test + npm run typecheck
    ↓
[Pass → merge to main]

---

Merge to main
    ↓
testflight.yaml (EAS Workflow) triggers
    ↓
EAS Build — profile: preview (iOS IPA)
    ↓
EAS Submit → TestFlight
    ↓
[User tests on iPhone via TestFlight]

---

Create GitHub Release (v1.0.0)
    ↓
Git tag v1.0.0 pushed automatically
    ↓
appstore.yaml (EAS Workflow) triggers on tag
    ↓
EAS Build — profile: production (iOS Archive)
    ↓
EAS Submit → App Store review
    ↓
[Apple reviews and approves/rejects]
```

---

## Prerequisites (One-Time Setup)

### 1. EAS Account & Project Initialization

```bash
npm install -g eas-cli
eas login
eas init
```

This generates `eas.json` with basic iOS configuration.

### 2. App Store Connect API Key (via EAS Credentials)

```bash
eas credentials --platform ios
```

During the flow:

- Select **"App Store Connect: Manage your API Key"**
- Select **"Set up your project to use an API Key for EAS Submit"**
- If you don't have a key yet: create one at [appstoreconnect.apple.com → Users and Access → Integrations → App Store Connect API](https://appstoreconnect.apple.com/access/integrations/api) with "App Manager" role

EAS uploads and stores the key in its credential store. The key ID and issuer ID are written into `eas.json` automatically. No env vars needed — EAS Workflows pick up the stored credentials implicitly.

### 3. App Store Connect App

Must already exist (no automation for app creation — one-time manual setup in Apple portal):

- Bundle ID: `eu.diversit.quickgear` (or equivalent)
- App name, icon, description, etc.
- Privacy policy URL
- Category: Health & Fitness

---

## Constraints & Assumptions

- **iOS only:** No Android support planned (v1)
- **Manual app creation:** App must be created in App Store Connect before first automated submission
- **Manual approval:** Apple still reviews before public release — this pipeline handles submission, not approval
- **Test coverage:** Tests run on every build — failures block submission
- **No rollback:** Each release tag publishes; there's no built-in rollback mechanism
- **Version bumping:** Semantic versioning via git tags (e.g., `v1.0.0`, `v1.1.0`)

---

## Testing

### Unit Tests (Jest)

- Run in GitHub Actions on every branch push and PR
- Must pass before merging to `main` (enforced via branch protection rule)
- Command: `npm test`

### Type Checking (TypeScript)

- Run in GitHub Actions alongside unit tests (same job)
- Command: `npm run typecheck`

### Manual TestFlight Testing

- After workflow pushes to TestFlight, user manually tests on physical iPhone
- No automated e2e in CI/CD (Maestro runs locally only)

### App Store Submission

- No automated testing post-submission
- Apple's review process is the final gate

---

## Out of Scope (v1)

- Automatic version bumping (manual semantic versioning via git tags)
- Slack/email notifications on build success/failure (GitHub actions notifications available)
- Automated rollback or version pinning
- Android support
- Beta testing via alternative channels (TestFlight only)
- Localized App Store metadata (handled manually in Apple portal)

---

## References

- EAS Workflows introduction: https://docs.expo.dev/eas/workflows/introduction/
- EAS Workflows syntax: https://docs.expo.dev/eas/workflows/syntax/
- EAS Submit: https://docs.expo.dev/eas-update/submit/
- App Store Connect API: https://developer.apple.com/documentation/appstoreconnectapi
- GitHub Actions: https://docs.github.com/en/actions
