# Stitch Studio — Product Roadmap
2026-12-15 | Proposed product priorities for owner review

## Product direction
A visual yarn collection and personal knitwear design studio: from yarn you own or want to a project you can actually make. Start by making stash management substantially easier than existing tools, then leverage that data for creative and technical decisions. Do not compete on feature count alone.

The owner's experience with Loopsy is the initial benchmark: fast, broad yarn search, but no convenient color selection with corresponding photos; manually finding and uploading pictures interrupts the workflow. Its underlying provider is unverified. Treat this as a user observation, not a comprehensive competitor audit or proof of market demand.

This roadmap sets priority and release gates; PRODUCT_SPEC.md remains the detailed functional reference, DEVELOPMENT_PLAN.md tracks actual implementation and acceptance, and RAVELRY_API.md records API evidence. Existing features are retained. Do not mark work complete on the strength of an interface or fixture alone.

## Principles
- Local-first, responsive, reliable, exportable; user data must survive upgrades and failures.
- Search product, select real colorways, enter skeins, save: minimal steps, optional metadata after saving.
- Ravelry is the primary catalog where its terms permit. Images are an independent enrichment layer; missing photos must never block stash operations.
- Discover sources automatically at brand/platform level. No universal requirement for the owner to obtain a commercial feed per product. Separate source discovery from permitted retrieval/display/retention. Respect explicit restrictions and access controls; use source links, open swatch data or user-owned photos when necessary. Private use is not blanket permission. Public distribution needs a separate review.
- Deterministic inventory and knitting calculations; AI only for uncertain discovery, explanation or suggestions, with evidence and user confirmation.
- Web-first iteration is a proposed implementation priority; preserve native iOS compatibility and verify actual device flows before release. No secret credentials in client bundles or repository.

## Phase 1 — Visual Stash (current priority)
| Sprint | Priority | Deliverable | Exit criteria |
|---|---|---|---|
| 1 | P0 | Finish Ravelry autocomplete and purchase flow (PR #2) | Partial input, cancellation, manual fallback; default one skein, independent per-color quantities, live grams/meters, actual-weight override; atomic saves, no duplicate ledger entries; real browser regression |
| 2 | P0 | Automatic colorway discovery and enrichment | Previously unmapped product discovered without a code change; permitted real thumbnails verified in browser; missing/blocked/ambiguous/failed states distinguished; user can save before images load; no invented color images |
| 3 | P0 | Visual collection browsing | Brand > product > color > dye lot grouping; grid/list views; searchable filters for fiber, weight, color, brand, availability and location; image provenance and manual override |
| 4 | P1 | Wishlist and purchasing | Save product/color without creating stock; convert wishlist to purchase; optional price/currency/date/vendor; batch edits and duplicate detection |
| 5 | P0/P1 | Inventory integrity and analytics | Ledger-derived available/reserved/consumed quantities; partial skeins, returns, adjustments; totals by brand/fiber/weight, optional spending; backup/export/import/migration; missing data clearly labeled |
| 6 | P0 | Alpha stabilization and parity | Real workflow with at least 50 diverse stash entries, three completed projects where practical, device and offline tests, recovery and accessibility checks; document remaining gaps |

### Colorway subsystem
1. Search catalog through Ravelry and return product/colorway identifiers, names and exact codes promptly.
2. Try existing verified mappings; discover official product/collection or permitted retailer pages on demand. Validate brand, series, weight and product identity.
3. Detect reusable platform structures (Shopify variant or collection, WooCommerce, Prismic, JSON-LD, HTML charts, structured feeds). Prefer one complete product catalog over hundreds of individual queries.
4. Extract explicit color-to-image evidence from permitted sources; use original remote references only when display is permitted. No default copying/rehosting. Cache/revalidate only within source terms.
5. Match exact identifiers, normalized manufacturer codes, verified aliases and names; surface conflicts. AI may assist discovery or propose aliases, never fabricate photos or silently assert uncertain matches.
6. Load thumbnails asynchronously; preserve selections, allow retry, show actual coverage and useful official links. Optional user-initiated lookup of a missing shade, manual confirmation and user-owned photo upload.
7. Store provenance, permission state, matching method and timestamps. Keep policy registry separate from product mappings; permit domain/brand-level coverage where applicable.
8. Future independent dataset: opt-in user contributions with explicit rights, moderation, corrections and removal; not required for MVP.

### Benchmark set
Malabrigo Rios/Arroyo and previously unmapped Sock/Mechita/Rasta; Knitting for Olive Heavy Merino/Merino; Sandnes Peer Gynt/Sunday; DROPS Kid-Silk; Cardiff Classic; Isager Highland Wool. Expand to Lang, Noro, La Bien Aimee and Hope Macaulay. Test distinct product structures and color-code conflicts. Report catalog counts, verified matches, rendered thumbnails, permission blockers, latency, request count and AI cost; distinguish fixtures from live results. Existing documented coverage (Rios 130/187 and Arroyo 91/112) is a historical baseline, not a current guarantee.

### Experience benchmark
Compare the same real tasks with Loopsy: search unfamiliar yarn, add three shades, add ten skeins, find cashmere or green yarn, consume a partial skein, check project feasibility. Record task completion, elapsed time, taps, typed fields, external-browser switches, errors and image correctness. Aim for suggestions and usable picker within about one second under normal conditions (measure independently of images), and routine purchase entry in seconds without arithmetic or leaving the app for supported shades. These are targets, not measured guarantees. Permission-blocked cases must be reported separately, not counted as successful coverage. Avoid setting an arbitrary coverage threshold before measuring a representative catalog; set it with owner after baseline.

## Phase 2 — Yarn Intelligence
P0: compare yarn specifications; stash-to-pattern feasibility using available lengths and reservations; substitution ranked by gauge, fiber, structure and length/weight ratio with uncertainty and actual swatch verification.
P1: shopping gap suggestions, care constraints, project discovery, multi-strand alternatives.
Gate: validated calculations and useful recommendations from real stash data, no unsupported equivalence claims. Candidate closed beta after Phase 2, subject to release prerequisites.

## Phase 3 — Creative Studio
Palette builder using real stash/wishlist colorways; stripe planner with repeat and estimated usage; colorwork chart editor; multi-strand mixing and swatch records. Label simulated colors/textures and estimated quantities; screen images are not exact dye matches.
Gate: users can turn inventory into a reusable design plan and verify its quantities. Candidate public MVP after this phase if release requirements are met.

## Phase 4 — Knitting Workspace
Unify existing pattern library, PDF reading/annotation, size focus, multi-stage row counters, project materials and reservations, blocked/unblocked swatches, progress notes, finished objects and care history. Preserve original PDFs and per-project reading position; avoid redistributing third-party patterns.
Gate: finish real projects without switching among unrelated tools for routine tasks; verify persistence across restart and recovery.

## Phase 5 — Pattern Adaptation Engine
Progress from gauge/row conversion to body measurements, ease and pattern-repeat constraints; local garment adjustments; construction-specific calculations (raglan, drop shoulder, round yoke); then interactive adaptation. Show formulas, rounding, assumptions and constraints. Never claim a generated garment will fit without swatching and verification.
Gate: golden calculation fixtures, expert/user review and real sample outcomes; no silent AI-generated stitch counts.

## Release and business validation (cross-cutting)
- Phase 1: private alpha; Phase 2: candidate closed beta; Phase 3: candidate public MVP; Phases 4–5 deepen professional value. Do not wait for every advanced feature to test basic usefulness.
- Proposed beta: 20–50 knitters if appropriate, with consent; measure activation (first useful stash), completion of add flow, retention, repeat projects, support burden and willingness to pay. Small qualitative samples do not prove market size.
- Consider free basic stash and paid professional design/calculation features only after testing demand; no pricing commitment now.
- Before external testing/distribution: review Ravelry developer terms, image/pattern rights and attribution, privacy, credential architecture, data deletion/export, platform requirements, accessibility, support and applicable legal/work authorization. Do not disclose owner personal circumstances in the public repository.
- Release blockers: data loss, incorrect stock balance, incorrect product/color association presented as verified, exposed secrets, unmet applicable permissions, unresolved migration failures. Missing optional image coverage is not itself a data integrity failure but must meet the agreed experience threshold.

## Collaboration and execution
- Owner defines product priorities and approves trade-offs. ChatGPT prepares requirements and reviews implementation/evidence; Codex implements and tests.
- Work one sprint at a time. Keep PRs focused, with acceptance criteria, test commands/results, real screenshots for UI changes, limitations and migration notes. No unrelated refactors.
- Existing PR #2 is the immediate implementation thread; do not merge just because adapters exist. Reconcile with latest branch and avoid duplicating already completed work. Issue #1 tracks stabilization; CI, shared domain fixtures, atomic validation and cross-platform data exchange remain cross-cutting.
- Update DEVELOPMENT_PLAN.md with actual verified status per sprint; keep this roadmap strategic. Revisit priorities based on observed user friction rather than feature count.
- No fixed schedule is committed: sprint sizes depend on data access, actual code state and testing. Next action after approval: review PR #2 against Sprint 1–2 gates, fix remaining gaps and measure real stash-entry workflow before starting Sprint 3.
