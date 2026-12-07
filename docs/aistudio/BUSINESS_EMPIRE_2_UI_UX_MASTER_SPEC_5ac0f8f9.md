# BUSINESS EMPIRE 2.0 — UI/UX REDESIGN MASTER SPECIFICATION

**Repository:** `demon78-png/businessesemp`  
**Project:** Business Empire — Click to Earn  
**Stack to inspect and preserve:** Existing React + TypeScript + Vite application, Tailwind CSS, Lucide React, Motion, Firebase, and existing multiplayer server/WebSocket implementation.

## Approved direction
- **Visual style:** Hybrid premium corporate + futuristic
- **Platforms:** Mobile and desktop
- **Animations:** Balanced, smooth, restrained
- **Goal:** Improve usability, visual hierarchy, readability, navigation, and responsive behavior while preserving every existing feature and all game logic.

---

## 1. Non-negotiable preservation rules

1. Inspect the complete repository before editing. Read package scripts, entry points, app shell, navigation state, shared components, styles, game state and engine, storage, Firebase integration, multiplayer server, and existing tests.
2. Keep the current architecture. Do not rebuild from scratch, migrate frameworks, or replace the application structure.
3. Preserve all existing mechanics, calculations, costs, income, expenses, progression, achievements, unlocks, upgrades, research, prestige, events, competition, offline earnings, and balancing.
4. Preserve state models, IDs, callbacks, event handlers, Firebase schemas, WebSocket message formats, server APIs, and multiplayer behavior.
5. Preserve save compatibility, import/export, cloud saves, offline progression and anti-duplication protections, PWA behavior, and settings.
6. Do not remove features to simplify the UI. Move them into an appropriate page, sub-tab, drawer, modal, or More section.
7. Do not invent financial values, player counts, rankings, business data, market data, or activity. Display only values from existing state/services.
8. Reuse and refine working components where practical. Do not create duplicate abstractions without checking the repository first.
9. Preserve existing assets and public files. Do not overwrite or delete assets without checking their use.
10. Do not begin a later phase until the user reviews and approves the previous phase.

## 2. Design system

### Palette

| Token | Value | Purpose |
|---|---|---|
| `--bg-primary` | `#080F20` | Main background |
| `--bg-secondary` | `#0D1729` | Sidebar/secondary regions |
| `--surface-card` | `#111F33` | Cards |
| `--surface-elevated` | `#172840` | Dialogs and elevated panels |
| `--border-subtle` | `#26374D` | Borders/dividers |
| `--accent-emerald` | `#19C995` | Primary positive action/growth |
| `--accent-blue` | `#38A9F4` | Information/secondary actions |
| `--accent-gold` | `#D6AD55` | Prestige and milestones |
| `--text-primary` | `#F4F7FC` | Main text |
| `--text-secondary` | `#9AAAC0` | Supporting text |
| `--status-positive` | `#24C78A` | Positive state |
| `--status-negative` | `#F16B75` | Negative state |
| `--status-warning` | `#EAB45B` | Warning state |

Use semantic tokens, consistent radii, subtle borders/shadows, restrained gradients, and adequate spacing. Check contrast; never rely on color alone to communicate status. Avoid excessive glow, blur, and decoration.

### Typography
Prefer existing fonts if suitable. If changing fonts, use a restrained pairing such as Outfit/Plus Jakarta Sans for headings and body, with tabular numerals for financial values. Use monospace only where it improves numeric scanning. Avoid loading unnecessary font families.

## 3. Navigation and app shell

### Desktop
Use a persistent left sidebar with all existing destinations: Home/Dashboard, Businesses, Employees, Finance, Global Markets, Competition, Multiplayer, Research, Upgrades, Statistics, and Settings. Main content gets a compact top bar with page title and only existing profile/notification/settings actions. Active state must be obvious; navigation can scroll if needed.

### Mobile
Use five primary bottom destinations: **Home, Business, Finance, Competition, More**. More must expose every remaining existing destination, including Employees, Global Markets, Multiplayer, Research, Upgrades, Statistics, and Settings. Respect safe areas, keep touch targets comfortable, and ensure the bar never covers content.

**Compatibility:** Do not rename or repurpose persisted `TabId` values or navigation identifiers without a safe compatibility layer. Map existing destinations into the new shell.

## 4. Dashboard

The dashboard should answer: What is the empire worth? How much cash is available? What income, expenses, and profit are being generated? What useful action can the player take next?

Recommended hierarchy:
1. Empire/progression header.
2. Empire valuation hero card.
3. Existing key financial metrics (cash, net worth, income, expenses, profit, investments/bank balance where available).
4. Prominent existing click-to-earn interaction.
5. Quick actions wired to existing handlers.
6. Business portfolio summary.
7. Employee efficiency summary.
8. Competition/market position.
9. Existing research/progression reminders and event notices.

Make the click-to-earn control prominent, accessible, and responsive. Show the real reward from game state, preserve the existing click handler and modifiers, and provide restrained press feedback. Do not add duplicate game logic or fabricate metrics.

## 5. Businesses

Redesign `BusinessesView.tsx` and detail components without changing business data or purchase logic.
- Portfolio summary and existing owned/available/locked filters.
- Search and existing sort options.
- Responsive cards showing business name/art, owned count, income contribution, purchase cost, status, and primary available action.
- Business details group overview, ownership, income/costs, modernization/upgrades, manager assignment if supported, and existing actions.
- Preserve affordability validation, IDs, cost formulas, and callbacks.

## 6. Employees and management

Redesign `EmployeesView.tsx` and manager components. Organize existing features into Roster, Recruit, Managers, and Policy/Training sections where applicable. Clearly show existing role, level, assignment, training state, salary/upkeep, and contribution data. Provide readable assignment controls, validation, confirmation for consequential actions, responsive card/table layouts, and useful empty states. Preserve employee IDs and all manager/training/effect logic. Do not invent bonuses or alter calculations.

## 7. Finance

Preserve Finance sub-tabs: **Overview, Banking, Investments, Ledger**. Retain treasury, bonds, assets, loans, transfers, and transaction history wherever present.

- Overview: cash/bank, net worth, income, expenses, profit, investments/assets, and supported performance charts.
- Banking: clear source/destination/amount labels, available balance, validation, and confirmation. Reject invalid input in the UI while preserving authoritative game-layer validation.
- Ledger: improve scanability with labels, grouping, timestamps, and clear positive/negative states; preserve ordering and source data.

### Large-number display
Use compact K/M/B/T notation when space is limited, with a way to inspect the exact full value. Use tabular numerals. Avoid scientific notation in ordinary input/display fields where possible. Never use formatted display strings in calculations. Keep underlying values and calculations unchanged; do not introduce a new arbitrary-precision economy system as part of this UI-only redesign.

## 8. Global markets

Retain all existing market, branch, region, regional performance, and expansion systems. Use clear region cards, branch ownership/performance, market summaries, and existing expansion actions. Maps/illustrations must not imply data the game does not possess. Do not change regional bonuses, costs, or unlock requirements.

## 9. Competition and rivals

Preserve existing Rankings, Profiles, M&A, and Activity areas. Make player rank, market share, rival profiles/performance, acquisition options, and activity easy to scan using only existing state. Do not alter rival simulation, AI accounting, buyout rules, market share, pricing, or offline progression.

## 10. Multiplayer

Improve presentation only. Preserve Firebase authentication and data structures, cloud saves, server/WebSocket contracts, player identity, rankings, alliances, social features, and existing multiplayer actions. Provide clear connection/loading/error/empty states and confirmations for consequential actions. Never show fake online counts, players, alliance activity, or rankings. Never expose secrets, tokens, credentials, or private configuration.

## 11. Research, upgrades, prestige, statistics, settings

Keep every system reachable and functional. Show existing requirements, costs, descriptions, locked/available/completed states, and callbacks. Prestige must preserve existing eligibility, preview, anti-exploit validation, rewards, and reset behavior. Statistics must use existing history/data. Settings must preserve save import/export, formatting, audio/visual controls, PWA behavior, storage keys, and all current options. Use confirmations for destructive actions.

## 12. Responsive requirements

Test at: 360×800, 390×844, 430×932, 768×1024, 1366×768, 1440×900, and 1920×1080.
- No horizontal overflow, clipped controls, or overlapping fixed navigation.
- Tables become readable cards or scrollable regions where appropriate.
- Charts resize without hiding labels or values.
- Dialogs fit the viewport and scroll internally.
- Touch targets remain comfortable.
- Desktop layouts use space efficiently without excessively long text lines.

## 13. Motion and interaction feedback

Use the existing Motion dependency where appropriate; do not add another animation framework. Suggested timings: hover/press 100–160 ms; small transitions 160–240 ms; drawers/dialogs 200–320 ms; larger transitions 250–450 ms. Animate button feedback, navigation, dialogs, subtle metric updates, and progress indicators. Never delay input or obscure financial updates. Respect `prefers-reduced-motion` and provide immediate state changes when reduced motion is enabled.

## 14. Accessibility

Use semantic controls and headings, keyboard navigation, visible focus, accessible names for icon-only controls, adequate contrast, accessible dialog focus behavior, clear form labels and validation messages, and reduced-motion support. Do not communicate status through color alone or make important information hover-only.

## 15. Reusable components (only after repository audit)

Potential shared elements: AppShell, DesktopSidebar, MobileBottomNavigation, PageHeader, MetricCard, SectionCard, BusinessCard, StatusBadge, EmptyState, ConfirmDialog, ResponsiveDataTable, NumberDisplay, and QuickAction. These are suggestions—not mandatory filenames. Reuse existing equivalents first.

## 16. Phased implementation and approval gates

### Phase 0 — Read-only audit
Inspect repository, app entry points, tabs, components, actions, state, styles, tests, and scripts. Produce a feature-to-destination map, preservation checklist, and file-change plan. Do not edit code.

### Phase 1 — Design foundation and app shell
Implement design tokens, typography/spacing foundations, desktop shell, mobile shell, shared primitives only where needed, and responsive shell behavior. Preserve every destination and its current wiring. Run available checks, inspect target viewports, report changed files and unresolved issues, then stop for user approval.

### Phase 2 — Dashboard
Redesign dashboard hierarchy and click-to-earn presentation. Preserve all calculations and callbacks. Stop for review.

### Phase 3 — Business and employee screens
Redesign business portfolio/detail and employee/manager screens. Stop for review.

### Phase 4 — Finance and global markets
Redesign finance and global market screens. Verify large-number display and input behavior. Stop for review.

### Phase 5 — Competition and multiplayer
Redesign competition and multiplayer presentation. Verify service contracts remain unchanged. Stop for review.

### Phase 6 — Remaining systems and polish
Research, upgrades, prestige, statistics, settings, accessibility, responsive polish, and motion consistency. Stop for review.

### Phase 7 — Full regression and packaging
Run all available checks and complete the feature-preservation review. Package only after verification.

## 17. Verification checklist

**Build/code quality:** TypeScript check, production build, configured lint, configured tests, and browser console review. Inspect `package.json` and configuration; do not invent commands or claim an unrun test passed.

**Gameplay regression:** clicking/earning; buying businesses; upgrades; employee recruitment/assignment; manager effects; finance transfers; treasury/investments; loans; global expansion; research/upgrades; prestige; competition/acquisitions; achievements/events; offline earnings/anti-duplication.

**Persistence/integrations:** save/load; import/export; old-save compatibility; Firebase auth/cloud saves; multiplayer connection/actions; PWA install/update.

**Visual regression:** all target viewports and every screen, modal, drawer, form, empty state, and error state.

Mark any check that could not be run as **Not verified**, with the reason. Never report unrun checks as passing.

## 18. Final deliverables

1. Updated source using the existing architecture.
2. Responsive desktop and mobile UI.
3. Design tokens and reusable components.
4. Appropriate tests.
5. Feature-preservation/regression report.
6. Exact build/type-check/test commands and outcomes.
7. ZIP of updated project excluding `node_modules`, caches, and secrets.
8. Remaining limitations.

## Final instruction to the coding agent

Start with **Phase 0 audit only**. Do not edit code until the audit and mapping are complete. Then implement **Phase 1 only**. Do not proceed to Phase 2 or later until the user explicitly approves. Preserve all existing functionality. Treat the supplied reference image as visual inspiration—not permission to invent features, mechanics, or data.
