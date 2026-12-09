# BUSINESS EMPIRE --- DETAILED BUG AUDIT & REPAIR PROMPT

## Google AI Studio / coding-agent implementation brief

### Project

Repository: `demon78-png/businessesemp` Primary branch: `main` Last
reviewed commit: `18e304aa307dd6fb8f125b99616e5a62722ffcd2` Project
architecture previously observed: React + TypeScript + Vite, with
Firebase services and a multiplayer server.

### Mission

Audit and safely repair verified defects in the existing Business Empire
project before preparing its itch.io browser and Windows demo releases.

This is a repair task, not a redesign or rewrite. Preserve the existing
game and its working systems.

The previous static review identified three items requiring
verification: 1. Cloud-save fingerprint coverage may omit persistent
state, potentially treating different saves as synchronized. 2.
`server.ts` may fall back to Vite middleware when production assets are
missing. 3. The `clean` npm script may use Unix-only `rm -rf`, which can
fail under standard Windows npm shells.

These are investigation leads, not automatically confirmed defects.
Inspect the current repository and prove each issue with code-level
evidence and a regression test before changing it. The repository may
have changed since the reviewed commit; always inspect the current
`main` HEAD first.

------------------------------------------------------------------------

# NON-NEGOTIABLE PRESERVATION RULES

-   Inspect the repository, current branch, latest commit, package
    scripts, architecture and tests before editing.
-   Do not rebuild Business Empire from scratch.
-   Do not replace React, TypeScript, Vite, Firebase or the existing
    multiplayer architecture.
-   Do not perform broad refactors or redesign the UI as part of this
    task.
-   Do not remove, mock, disable or simplify existing features to make
    tests pass.
-   Preserve all existing businesses, prices, income, expenses,
    balancing and economy formulas.
-   Preserve employees, managers, research, upgrades, finance, treasury,
    investments, loans, rivals, prestige, achievements and progression.
-   Preserve multiplayer, alliances, authentication, cloud saves and
    leaderboard behaviour.
-   Preserve local saves, save-version compatibility, offline earnings
    and anti-duplication safeguards.
-   Preserve Hold to Buy behaviour, selected purchase quantities and
    input support for mouse and touch.
-   Preserve PWA functionality and existing assets/configuration.
-   Do not overwrite or delete `/public/assets/aistudio/` or unrelated
    assets.
-   Never put private API keys, service-account credentials, server
    secrets or private `.env` files in browser or desktop release
    artifacts.
-   Do not change financial calculations or save schemas unless
    necessary, justified, versioned and covered by migration tests.
-   Do not claim tests passed unless they were actually run and their
    output was inspected.
-   Clearly distinguish PASS, FAIL, BLOCKED and NOT TESTED.
-   Make a rollback point before each implementation phase.
-   Keep changes small, focused and reviewable.
-   Do not publish or deploy anything without explicit approval.

# WORKFLOW AND APPROVAL GATES

Work in phases. Complete only the current phase, provide a report and
STOP. Wait for approval before beginning the next phase.

Do not silently proceed to implementation after the audit.

------------------------------------------------------------------------

# PHASE 0 --- CURRENT REPOSITORY AUDIT (READ-ONLY)

1.  Confirm repository identity and current `main` HEAD.
2.  Check whether the reviewed commit
    `18e304aa307dd6fb8f125b99616e5a62722ffcd2` is still current or has
    newer commits.
3.  Inspect:
    -   `package.json` and lockfiles
    -   `server.ts`
    -   `src/firebase/cloudSaveHelpers.ts`
    -   cloud-save implementation and tests
    -   `src/hooks/useHoldToBuy.ts`
    -   Hold to Buy controller/config/tests
    -   `src/App.tsx`
    -   multiplayer Firebase services and server code
    -   Vite configuration
    -   PWA/service-worker configuration
    -   Playwright audit script
    -   TypeScript, ESLint and test configuration
4.  Identify all existing test commands and runtime requirements.
5.  Report files and relevant functions/line ranges supporting each
    finding.

For each of the three leads, classify it as: - CONFIRMED BUG - POTENTIAL
BUG --- needs runtime verification - NOT A BUG - ALREADY FIXED

Do not edit files in Phase 0.

Deliver: - Current commit and branch - Architecture summary -
Finding-by-finding evidence - Reproduction steps - Existing test
coverage - Proposed minimal fixes - Risks and dependencies - Exact
implementation order

STOP and request approval.

------------------------------------------------------------------------

# PHASE 1 --- CLOUD-SAVE FINGERPRINT AUDIT AND REPAIR

Target area: `src/firebase/cloudSaveHelpers.ts` and related cloud-save
implementation/tests.

## Objective

Ensure two different persistent game states cannot incorrectly be
classified as identical merely because the fingerprint omits meaningful
fields.

## Investigation

1.  Trace `computeCloudSyncFingerprint()` and every caller.
2.  Trace `assessCloudSaveSync()` and its decisions (`pull_cloud`,
    `push_local`, `in_sync`, `conflict`, or current equivalent).
3.  Identify every field in the persistent `GameState` type.
4.  Separate persistent gameplay fields from transient UI/runtime
    fields.
5.  Inspect how cloud payloads are built, parsed, validated and
    migrated.
6.  Check whether arrays and objects are normalized deterministically.
7.  Check handling of undefined, null, non-finite numbers, object key
    order and unsupported values.
8.  Identify whether any omitted field can change actual gameplay or
    future progression.

Potential fields to verify include (do not assume these names or
structures are exact): - business ownership, levels, shutdown state and
upgrades - employee assignments, training and roles - research and
global upgrades - finance positions, investments, bonds and loans -
regions and market state - competition/rival state where persisted -
prestige, achievements and progression - game settings that affect
persistent gameplay - timestamps and offline progression markers

Do not include transient UI state such as open tabs, hover state or
animation state unless the existing save model explicitly persists it.

## Repair requirements

If a defect is confirmed: - Build a canonical, deterministic
representation of all relevant persistent state. - Ensure object key
ordering is stable. - Handle arrays consistently. - Normalize invalid
values using existing validation rules; do not silently turn distinct
valid states into the same state. - Avoid hashing display-formatted
numbers. - Do not use lossy summaries such as only total business counts
or total net worth as a complete save identity. - Keep the fingerprint
deterministic across equivalent object instances. - Avoid unnecessary
schema changes. - If a schema change is unavoidable, add a compatible
migration and preserve old saves.

## Regression tests

Add tests proving: - Identical persistent states produce identical
fingerprints. - Different cash/progression values produce different
fingerprints. - Changing a business shutdown state changes the
fingerprint if it is persisted. - Changing an employee assignment
changes the fingerprint if it is persisted. - Changing a purchased
upgrade changes the fingerprint if it is persisted. - Changing an
investment/loan position changes the fingerprint if it is persisted. -
Reordering object keys does not change the fingerprint. - Transient
UI-only changes do not change the fingerprint. - A stale local device
cannot overwrite a newer cloud revision. - Existing valid cloud saves
still round-trip. - Corrupt cloud documents remain rejected safely.

Do not invent fields. Derive tests from the actual `GameState` and save
schema.

Run relevant tests and report exact results.

STOP and request approval.

------------------------------------------------------------------------

# PHASE 2 --- PRODUCTION SERVER SAFETY

Target: `server.ts` and the existing server startup/build configuration.

## Objective

Ensure production mode never silently starts development middleware when
required production assets are missing.

## Investigation

1.  Trace environment detection and server startup.
2.  Determine how production static assets are located and served.
3.  Determine when Vite middleware is initialized.
4.  Inspect production start scripts and deployment assumptions.
5.  Check whether the server supports WebSocket/multiplayer on the same
    process.
6.  Check whether static file fallback routes can mask missing files or
    return the wrong response.

## Repair requirements

If confirmed: - In production, require the expected built assets to
exist. - If required assets are missing, stop startup with a clear
actionable error. - Initialize Vite development middleware only in
development mode. - Preserve production static serving and all existing
API/WebSocket routes. - Preserve correct SPA fallback behaviour for
client-side routes. - Do not expose stack traces, secrets or environment
values to public clients. - Do not change deployment behaviour
unnecessarily.

## Tests

Add or update tests for: - Development mode uses the intended
development setup. - Production mode serves the production build. -
Production mode with missing build assets fails clearly. - Production
mode does not initialize Vite middleware. - Existing API and WebSocket
routes still work. - SPA routes return the correct application entry
point. - Missing static assets return appropriate errors rather than the
SPA HTML.

Run the relevant tests and report exact results.

STOP and request approval.

------------------------------------------------------------------------

# PHASE 3 --- CROSS-PLATFORM CLEAN SCRIPT

Target: `package.json` and a small cleanup utility if needed.

## Objective

Make the clean command work on supported Windows and Unix-like
development environments.

## Investigation

-   Inspect all scripts and the actual generated directories/files.
-   Determine whether `dist`, `server.js`, or other outputs are
    generated artifacts.
-   Check whether any path could contain source files or user data.
-   Check package-manager and Node.js version requirements.

## Repair requirements

-   Prefer a small Node.js cleanup script using built-in `node:fs` and
    `node:path`.
-   Resolve paths relative to the repository root, not the caller's
    current working directory.
-   Delete only explicitly approved generated outputs.
-   Do not delete source, user saves, environment files, assets or
    unrelated files.
-   Keep the existing command name if practical.
-   Do not add a dependency just for cleanup.

## Tests

-   Run the clean command on Windows-compatible Node.js semantics.
-   Verify expected generated folders/files are removed.
-   Verify source files and protected assets remain untouched.
-   Verify repeated clean runs are safe.
-   Verify missing generated paths do not cause a failure.

If an actual Windows environment is unavailable, state that Windows
execution is BLOCKED/NOT TESTED; do not claim it passed based solely on
a Unix run.

STOP and request approval.

------------------------------------------------------------------------

# PHASE 4 --- REGRESSION AUDIT OF EXISTING SYSTEMS

Do not redesign or refactor these systems. Inspect and test them for
regressions introduced by the fixes or already exposed by the audit.

## Hold to Buy

-   Quick tap performs exactly one intended purchase.
-   Holding starts repeat after configured delay.
-   Releasing stops further purchases.
-   Pointer cancellation and touch cancellation stop the loop.
-   Insufficient funds stop repeat.
-   Maxed/locked items stop repeat.
-   Selected Buy 1/10/100/Max quantity is respected.
-   No duplicate timers or duplicate purchases.
-   Navigation, modal close and component unmount stop the hold.
-   Test mouse and touch paths.

## Main navigation and scrolling

-   Desktop sidebar remains stationary.
-   Main content scrolls independently.
-   Test every major destination and long content views.
-   Mobile bottom navigation and More drawer work.
-   No horizontal overflow at supported viewport sizes.
-   Browser back/forward behaviour remains correct if routing uses it.

## Game simulation and performance

-   Profile the existing 250 ms simulation/update cycle.
-   Measure React render frequency and expensive calculations.
-   Inspect whether broad state updates cause avoidable re-rendering.
-   Do not optimize based only on assumptions.
-   Record a baseline and measured result.
-   Preserve economy timing and offline earnings accuracy.
-   Avoid changing simulation cadence unless explicitly approved.

## Firebase and multiplayer

-   Authentication and verified-user requirements still work.
-   Cloud-save conflict protection remains intact.
-   Leaderboard updates remain valid.
-   Alliance membership and authorization are consistent.
-   Reconnect and transient network errors are handled.
-   Do not weaken Firestore security rules to make tests pass.
-   Do not expose private user information.

## PWA

-   Service worker does not serve stale incompatible assets after an
    update.
-   Browser iframe behaviour is checked.
-   Offline functionality remains consistent with the existing design.
-   No service-worker changes unless a reproducible defect is found.

For each area, report PASS, FAIL, BLOCKED or NOT TESTED with evidence.

STOP and request approval.

------------------------------------------------------------------------

# PHASE 5 --- FINAL BUILD AND RELEASE READINESS CHECK

Only after prior phases are approved:

1.  Run available formatting/lint checks.
2.  Run TypeScript type checking.
3.  Run relevant unit and integration tests.
4.  Run the existing Playwright audit where environment support exists.
5.  Run the production browser build.
6.  Verify the production server startup.
7.  Review changed files and the final diff.
8.  Check protected assets and save compatibility.
9.  Confirm no private secrets are included in generated artifacts.
10. Produce a concise release-readiness report.

Do not create or publish itch.io uploads unless separately approved.

## Required final report format

### Summary

-   Current branch and commit
-   Confirmed bugs fixed
-   Potential issues still unresolved

### Changes

For every changed file: - Path - What changed - Why it changed - Related
regression test

### Verification

Use a table: - Check - Result: PASS / FAIL / BLOCKED / NOT TESTED -
Exact command or reproduction method - Relevant output/evidence

### Compatibility

-   Existing local saves
-   Cloud saves
-   Save migrations
-   Offline earnings
-   Firebase
-   Multiplayer
-   PWA

### Remaining risks

List unresolved issues and required manual checks.

### Approval gate

State clearly that no deployment or publication has occurred.

------------------------------------------------------------------------

# IMPORTANT AGENT BEHAVIOUR

Be conservative. A suspicious pattern is not automatically a bug. Verify
it against the current code, demonstrate the failure, add a regression
test, then make the smallest safe fix.

Never fabricate test results, line numbers, runtime observations, build
artifacts or successful deployments.

Do not start the next phase without explicit user approval.
