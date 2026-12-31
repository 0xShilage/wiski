# Phase 6 — test report

> Run: 2026-10-31, Claude's Linux workspace · Node 24.19.0 · Postgres 17.10 (embedded) · Redis 7.0.15 · nginx 1.24 (production template) · Chromium (Playwright 1.64.1, build 1243)
> Tree: branch `phase-6-features`. Build notes: [`README.md`](./README.md).

## Summary

| Suite | Command | Result |
|---|---|---|
| Lint / typecheck / formatting | `npm run lint` · `npm run typecheck` · `npm run format:check` | ✅ |
| Unit | `npm test` | ✅ **312 / 312** (+19: link addresses, platform names, hours and minutes, the tab split) |
| Integration | `npm run test:integration` | ✅ **922 / 922** (+45: 8 authz endpoints × 4 roles, links, suggestions, progress, Phase 6 reviewed SQL, the 20-series limit) |
| E2E (production build behind the production nginx template, 360 + 1280 px) | `npm run build && npm run test:e2e` | ✅ **302 passed**, 0 failed, 0 flaky (44 skipped by design: one-viewport tests) |

## New and changed suites

| File | Covers |
|---|---|
| `tests/integration/community.test.ts` (9) | **Links**: add, edit, hide, reorder and delete, with positions staying 1…n and the audit log holding field names only. Unsafe addresses refused: `http:`, `javascript:`, `data:`, user-info, localhost, IP addresses, ports, spaces, `ftp:`. 30-link cap; moderators get 404; IDN hosts become punycode. **Suggestions**: anonymous → 401; text sanitised (bidi override and zero-width characters removed); same title twice → 409; 5 a day per account → 429; at most 10 waiting; suspended and not-yet-onboarded accounts refused. The staff list groups the same title. Decisions are compare-and-set (a second moderator who still saw "NEW" → 409), audited once, and reopen clears them. LGPD: export, erase, 12-month purge (waiting ones stay). Title keys handle accents, punctuation and non-Latin scripts. **Progress**: watched titles (archived ones included, never-watched excluded), runtime minutes and the queue (PAID and SCHEDULED movies, funded campaigns), per kind. |
| `tests/integration/db-constraints-phase6.test.ts` (4) | `SocialLink`: the https-only URL CHECK, label/note lengths, positions 1–30, unique position checked at COMMIT (a swap in one transaction works). `Suggestion`: lengths, normalised key, year range, reviewer/time exactly when decided, one waiting suggestion per viewer and title. |
| `tests/integration/db-constraints-r1.test.ts` | Limits now 35 / **20** / 10. Series slot 21 and franchise slot 11 are refused; the 21st live series is refused (`WF409`); concurrent publishes stop at exactly 20. |
| `tests/integration/authz.test.ts` | 8 new rows (`/api/v1/suggestions`, `/api/v1/admin/suggestions[/id]`, `/api/v1/admin/links[/id]`, `/api/v1/admin/links/order`) × anonymous / USER / MODERATOR / STREAMER |
| `tests/unit/community.test.ts` (19) | `cleanLinkUrl` (15 hostile or useless inputs), `platformOf` (no match on look-alike hosts such as `twitch.tv.evil.example`), `hoursMinutes`, the desktop/phone tab split |
| `tests/e2e/community.spec.ts` (6) | **Home**: "Nosso progresso" with three tiles and their splits. **/links**: buttons in order; the platform name shows only when it adds information; no new tab; `noreferrer`. **/sugestoes signed out**: a sign-in link that comes back. **Full loop**: viewer suggests, the duplicate is refused, a moderator accepts in the dashboard, the viewer sees "Aceita". **Streamer link editor**: add, move up, hide, and the hidden link is gone from /links. **Phone**: five tabs + "Mais"; the menu opens, closes on Esc, navigates and closes; the button says where you are. |
| `tests/e2e/viewports.spec.ts` (+5) | Logo and eight header tabs on one line with no clipped label and no horizontal scroll at 761, 800, 900, 1024 and 1180 px |
| `tests/e2e/support/pages.ts` (+5 pages) | `/links`, `/sugestoes` (signed out and in), `/admin/sugestoes`, `/admin/links`. They go through the CSP (0 violations, nonce on every script), axe accessibility and layout specs on both viewports. |
| `tests/e2e/design-match.spec.ts` | Header order now includes Sugestões and Links |

## Findings fixed during the run

| # | Finding | Fix |
|---|---|---|
| F1 | At 761 px the header was 23 px wider than the screen with eight tabs. | 761–880 px: 14 px labels and tighter gaps. The new viewport test covers 761 to 1180 px. |
| F2 | The "Mais" menu's links picked up the tab bar's stacked icon-over-label style, because the bar's rules matched every link inside it. | The bar's rules now match only its direct children; the menu has its own row layout (screenshot checked). |
| F3 | On /links, a button named "Twitch" showed "Twitch" again as its platform tag. | The tag shows only when it differs from the button's name. |

## Addendum — profile pictures v2 (same evening)

| Suite | Result |
|---|---|
| Unit | ✅ 312 / 312 — avatar registry (30 keys, default, labels, file per size, retired keys fall back) and every built WebP checked: 128/256 px, square, alpha kept, under 20/60 KB |
| Integration | ✅ **923 / 923** (+1: the data migration moves old presets by position, sends unknown values to the default, and the column default is `perfil-01`) |
| E2E | Full run: 295 passed. The only failures were both viewports of the onboarding test, whose forced click on the hidden radio landed outside the new full-bleed picture. **Fixed** by centring the radio in its cell. Then re-run: `account-flow` 8 / 8; the accessibility, layout and CSP checks of `/bem-vindo` and `/perfil` and the review cards 32 / 32; `headers.spec` also covers `/avatars/…` (every security header once). |

Screenshots of the picker (360 px) and a profile header (1280 px) were checked by eye.

## Addendum — Cronograma posters, Assistidos, next seasons (2026-11-01)

| Suite | Result |
|---|---|
| Unit | ✅ 313 / 313 (nine tabs; phone "Mais" holds four) |
| Integration | ✅ **947 / 947**. New `releases.test.ts` (6) covers: add/edit/delete with audit; linked series lend name, poster and link; a movie as the series and bad input are refused; viewers get 404; the 7-day window; drafts lend no poster or link; the database CHECKs and the series-only trigger; Assistidos order and kind filter; posters on Cronograma titles. Plus 4 authz rows × 4 roles. |
| E2E | Full run: 321 passed. Two failures, both fixed: the Assistidos grid clashed with the Avaliações class `.wf-watched` (renamed `.wf-seen`), and with it the filter's target size. After the fix: `community`, `a11y-layout` and `csp` specs 212 / 212, the phone filter on one row with no horizontal scroll, and the header with nine tabs from 761 to 1280 px (`viewports.spec`). |

## Addendum — Links icons, one legal text, 40 profile pictures (2026-11-01, evening)

| Suite | Result |
|---|---|
| Lint / typecheck / formatting | ✅ |
| Unit | ✅ **321 / 321** (+8). New `legal-text.test.ts`: the markup parser (headings, loose lists merged, bold, links, blanks) never turns text into markup (`http:`/`javascript:` links, unknown or prototype placeholders like `{constructor}` and raw tags stay text). The published text has sections 1–17 in order with unique anchors, nothing left over from the .docx, and https links to the Google, Mercado Pago and Cloudflare policies. `community.test.ts`: Amazon (storefronts and short links, not `amazon.evil.example`), Steam store, Kick, Cinefy, and every requested platform has a glyph. `rules.test.ts`: 40 avatar keys. Every built WebP (80) is checked for size, shape and alpha. |
| Integration | ✅ **949 / 949** |
| E2E | Full run: **329 passed**, 1 failed, 50 skipped by design. The failure: at 360 px `/privacidade` was wider than the screen, because long policy URLs did not wrap (F1). After the fix, the legal, layout/accessibility, CSP and Links checks were re-run on a fresh build: 20 / 20. New `legal.spec.ts`: `/termos` → 308 → `/privacidade`; 17 sections and contents links that jump to their anchor; the provisional notice and "[a definir]" blanks; the footer's single "Termos e privacidade" link and the LGPD link landing on section 1. `community.spec.ts`: new intro text, a decorative icon (one path, `aria-hidden`) on every seeded link, accessible name unchanged. |

| # | Finding | Fix |
|---|---|---|
| F1 | `/privacidade` overflowed at 360 px: the Mercado Pago and Google policy URLs are single long words. | Links in the text wrap anywhere, and the article's children may shrink (`min-width: 0`). |
| F2 | In the two-column contents, a wrapped entry ("Dados de pagamento e limitações de responsabilidade") had its number on the second line. | Entries align to the top. Screenshot checked. |

Note: the environment's Playwright now looks for Chromium build 1248 while 1243 is installed; the runs above used `PW_CHROMIUM_EXECUTABLE` (supported by `playwright.config.ts`) pointing at the installed headless shell.

## Addendum — release posters, year-only releases, "Meta total" (2026-11-01, night)

| Suite | Result |
|---|---|
| Lint / typecheck / formatting | ✅ |
| Unit | ✅ 321 / 321 |
| Integration | ✅ **956 / 956** (+7). `releases.test.ts`: an own poster wins over the series' poster (also on unlinked releases), and removing it brings the series' poster back. Year-only releases are stored on 31 December, sort after dated ones in the same year, switch to an exact day and back, and read "Estreou" only once the year is over. Refused: a backdrop as poster, date and year together, neither, years outside 2000–2100, and non-integer or text years. Audit records `poster`/`yearOnly` and the changed field names. Database: the year-only CHECK and the poster-role trigger. `overlay.test.ts`: "Meta total" over SSE = R$ 45 of R$ 140 → 32 %, 1 of 3 titles; watched and draft titles left out; no amount in the payload; the key only opens what it lists. All five widgets fit on one key, and a paid order pushes a fresh "Meta total" through Redis. Edge cases: titles with no goal are skipped, over-raised campaigns are capped, an empty board is 0 %. `db-constraints-p4`: five widgets allowed, six refused. |
| E2E | Full run: **326 passed**, 2 failed (both viewports of the Cronograma check), 50 skipped by design. Cause: the new seeded year-only release made a "the one unlinked row" locator match two rows. Fixed by filtering by name and asserting the seeded "Maré Alta" row ("Previsão: 2027", own poster). Re-run: `community` + `operations` 20 / 20, `operations` + `csp` 103 / 103. New tests: a moderator adds a year-only release with an uploaded poster, and the Cronograma shows "Previsão" and the poster. `/overlay/meta-total` shows the percentage, the title count and three per-board bars, with no "R$". |

| # | Finding | Fix |
|---|---|---|
| F1 | On the "Meta total" overlay, the per-board bars used the browser's default progress style (green on grey), and their lengths varied with the width of the numbers next to them. | Bars use the site's progress style; the numbers have a fixed, right-aligned column. Screenshot at 1920 × 1080 checked. |

## Addendum — several overlay keys in one OBS (2026-11-01, late)

| Suite | Result |
|---|---|
| Unit | ✅ 321 / 321 |
| Integration | ✅ **958 / 958** (+2). Exchanging an older key after a newer one keeps both grants: "Meta total" and "Fila" open, and "Meta", which neither key lists, does not. Revoking one key closes only its widgets. Up to 8 keys are remembered (the 9th pushes out the oldest), and a tampered cookie counts as empty. |
| E2E | `operations` 5 / 5; `operations` + `two-factor` + `csp` + `headers` 147 / 148 before one test fix. New: two keys in one browser, the way OBS works (newer, then older, then the newer widget again with no key in the address), plus the "not in this key" and "invalid key" messages. Fix: that test had changed only the `#k=` fragment on the same page, which does not reload it; it now loads the page fresh, as OBS does. |

## Addendum — OBS on npm run dev, poster glow, reviews side by side (2026-11-01, late)

| Suite | Result |
|---|---|
| Lint / typecheck | ✅ |
| Integration | `overlay.test.ts` ✅ 51 / 51 (+1: the cookie name and flag for development over http versus everything else) |
| Manual reproduction | `next dev` over http against the test stack: the key exchange sets `wf_overlay_dev` (HttpOnly, SameSite=Strict), and `/api/v1/overlay/stream?widget=meta-total` with that cookie answers 200 with the "Meta total" event. The same request with the `__Host-` name is refused, as expected in development. |
| E2E | `reviews`, `carousel`, `design-match`, `viewports`, `operations` ✅ 56 / 56; `a11y-layout` + `csp` for the affected pages ✅ 16 / 16. New check: on Avaliações at 1280 px, two cards share a row with the same height; at 360 px they stack. Screenshots checked: the active poster's glow at 1920 × 1080 now fades out, and Avaliações shows three cards per row. |

## Addendum — 45 profile pictures by colour (2026-11-02)

| Suite | Result |
|---|---|
| Unit | ✅ 321 / 321 (45 keys; the colour order is a permutation of the keys; every built WebP checked) |
| E2E | `account-flow` ✅ 8 / 8; the picture-related `a11y-layout`, `csp` and `headers` checks pass. The onboarding test now checks 45 options, colour order (Avatar 9 first, Avatar 39 last) and picks the new Avatar 44 with the keyboard: on the 360 px run, a forced click on that option landed on the fixed tab bar. |

## Addendum — Mercado Pago refusals explained in the log (2026-11-02)

When Mercado Pago refuses a request, the server log (`mercadopago error`) now carries MP's error codes (`causes`) and `message`, cut to 200 characters, sanitised, with e-mails and long digit runs masked. Before, it carried the HTTP status only, which wasn't enough to tell an account without a Pix key (code 13253) from a refused payer e-mail or bad credentials. Unit 323 / 323 (+2: what is kept, what is masked, non-JSON bodies). Integration 959 / 959.

## Addendum — manual price, "Já pago", 50 movies, home grid and Twitch (2026-11-02)

| Suite | Result |
|---|---|
| Unit | ✅ 327 / 327 (+2: the manual price replaces base + extra minutes, discounts and queue jumps still apply; CSP `frame-src` includes the Twitch player) |
| Integration | ✅ 984 / 984 — new `manual-orders.test.ts` (9): manual price in quote, checkout charge, public reads and the total goal; streamer-only and range checks; "Já pago" for a movie (SPONSORED, PAID, no Payment, no MP call, audited without the name), idempotency, campaign amounts (any amount, FUNDED when complete, a pending Pix keeps its share), undo for movies and funded campaigns, site orders not undoable, step-up. `db-constraints-phase6` (+2): `ci_manual_price`, `ord_manual`, relaxed contribution rule for MANUAL only. `db-constraints-r1` / `catalog`: the 51st movie is refused. Authz matrix: +3 rows. |
| E2E | ✅ after rebuilding (the first full run, 320 passed, used a stale build: "34/35" in the sidebar): the affected specs (community, operations, headers, csp, a11y-layout, carousel, viewports, design-match, dashboard) 0 failures, `community` 19 / 19 — `community` (+2): the available-movies grid below the carousel; the Twitch block only while a session is LIVE (the count excludes the seeded movie with a Pix in progress, shown as "Reservado"), nothing requested from Twitch before the click, the player URL after it. `operations` (+1): "Já pago" in Pedidos and its undo. `headers`: Permissions-Policy delegates autoplay/fullscreen to youtube-nocookie and the Twitch player only. |

## Addendum — "Já pago" in the editor, ring-style goal overlays (2026-11-02, night)

| Suite | Result |
|---|---|
| E2E | ✅ dashboard + operations + csp: 111 passed, 0 failed — `dashboard` (+1): the streamer registers a live movie as paid from the editor, the tile turns "Patrocinado", no second "Já pago", undone in Pedidos. `operations`: the "Meta" and "Meta total" overlays render with the new rings (same text checks: percentage, "X de Y títulos garantidos", one entry per board, no "R$"). `csp`: no violations. |

## Addendum — deploy helpers (2026-11-02, night)

| Suite | Result |
|---|---|
| Integration | ✅ 987 / 987 (+3 `legal-publish.test.ts`: the three types registered with the text hash and seen by checkout, idempotent re-run, an older current version replaced, the same version with another text refused and rolled back) |
| Ops | `shellcheck -S warning scripts/ops/compose.sh` clean; `npm run build:worker` builds the `--publish-legal` entry |

## Addendum — final legal texts (2026-11-03)

| Suite | Result |
|---|---|
| Lint / types | ✅ `eslint src tests`, `tsc --noEmit` clean |
| Unit | ✅ 331 / 331 — `legal-text.test.ts` (+2): every placeholder the privacy text uses is filled in and the e-mail is an address; the refund terms parse to sections 1–17 with anchors, name the refund cases (duplicated payment, processing error), use the `{email}` channel and leave no markup characters in the text |
| Integration | ✅ 987 / 987 — `legal-publish.test.ts`: TERMS/PRIVACY with the privacy version and hash, REFUND with its own version and hash, checkout sees all three, re-run a no-op |
| E2E | ✅ legal + checkout + a11y-layout specs on a fresh production build, 360 + 1280 px: 102 passed, 0 failed — `legal` (+1): `/privacidade` has no provisional notice and no blanks, names Strategol Security in section 1, `mailto:` channel; `/reembolso` shows the refund title, "Reembolso · Última atualização 3 de novembro de 2026", 17 contents links, the duplicated-payment case and the channel |

## Addendum — sponsor messages without prior approval (2026-11-03)

| Suite | Result |
|---|---|
| Lint / types | ✅ clean |
| Unit | ✅ 331 / 331 |
| Integration | ✅ 988 / 988 — `orders-admin.test.ts`: a new order's message is shown at once while the guest name stays private until approved; a moderator hides the message and shows it again (each change audited with the decision only, never the text); the same decision twice, or a decision on an order without a message, is 409 `NOTHING_TO_REVIEW`; a stale version is 409 |
| E2E | ✅ checkout + operations + a11y-layout + csp on a fresh production build, 360 + 1280 px: 198 passed, 0 failed |

## Addendum — faster payment confirmation (2026-11-03)

| Suite | Result |
|---|---|
| Integration | ✅ `webhook.test.ts` 45 / 45 — reconciliation runs every 15 s; a payable Pix is re-read after 15 s (not after 10 s) and turns PAID; a 40-minute-old open payment is not re-read after 30 s, only after 2 min; "finds an approval whose webhook never came" unchanged |

## Addendum — subathon timer (2026-11-03)

| Suite | Result |
|---|---|
| Lint / types / format | ✅ clean (`--max-warnings=0`) |
| Unit | ✅ 353 / 353 — new `subathon.test.ts` (18): R$ → seconds (R$ 1 = 60 s), BRL/USD/EUR tips, rates schema; clock and delta text; time left from `endsAt`; Astro frame → activity; tips, bits, subs by tier, Prime, resubs, gift subs (single, community purchase in both shapes, recipients); switched-off sources, follows/raids and dashboard test alerts don't count; label limits; the gift ledger counts each gift once in either order and after its window; the channel id from the JWT |
| Integration | ✅ 1025 / 1025 (full run; `db-constraints-p4.test.ts` now allows six widgets on a key and still refuses seven); `subathon.test.ts` 16 / 16: one open subathon (second refused), start → pause → resume → end with the time kept, stale version / wrong state 409, a timer at zero ends at that moment and takes no more time, settings audited by field name; ledger (READY vs RUNNING, idempotent per source, cap, zero floor, manual adjust audited, nothing without an open subathon); site orders credited once and refunds debited exactly once, orders before the subathon and switched-off site payments ignored; StreamElements tip + bits + sub, a re-delivered activity ignored, a 5-sub community gift counted as 5 with recipients before and after the purchase; overlay keys with the new widget; reviewed CHECKs. Authz matrix: the five new endpoints, streamer only |
| E2E | ✅ full run on a production build, 360 + 1280 px: **353 passed**, 0 failed, 57 skipped by design. New `subathon.spec.ts`: the streamer creates a subathon (rule preview "Sub Tier 1: R$ 10,00 → +10:00"), the OBS widget opened with a real key shows "Começa em breve", counts down after "Iniciar timer", "+5 min" in the dashboard pops "+5:00 · Tempo adicionado pela streamer" on the widget over SSE and lands in the log, "Pausado", "Encerrar" → "Fim do subathon!" and 00:00:00. `/admin/subathon` added to the CSP / accessibility / layout page list (and a moderator gets 404) |

### Found and fixed during the run

- **Overlay keys couldn't include the new widget**: the database allow-list of widget names (`OverlayKey.ok_values`) didn't have `subathon`, so creating an OBS key for the timer would have failed in production. The subathon constraints migration replaces the CHECK (now 6 widgets).
- **zod in the OBS page**: the widget imported the shared module that also defines the request schemas, so zod reached the overlay bundle and probed for `eval` (a CSP violation on every overlay page). The clock and pricing helpers moved to a zod-free `src/lib/subathon-time.ts`.
- **Widget pops**: each pop's removal timer was cancelled by the next update (pops could stay); one timer per pop now. The StreamElements connector subscribes on open (not on a `welcome` frame) and sends the channel `room` from the token.

## Addendum — subathon chat commands (2026-11-04)

| Suite | Result |
|---|---|
| Integration | ✅ `subathon.test.ts` 19 / 19 (+3): `!pausar` / `!retomar` / `!tempo` answer one line of plain text and change the timer through the same compare-and-set, audited with `via: "command"` and no actor; only the key's hash is stored; a wrong, malformed, replaced or revoked key is 401 and changes nothing; an unknown action or an extra query parameter is 422. Authz matrix: the key endpoints are streamer only, the command endpoint answers 401 without a valid key for every role |
| E2E | ✅ `subathon.spec.ts`: "Criar comandos" shows the three StreamElements responses; a GET of the `!pausar` URL through nginx (as `customapi` does) answers `text/plain` "⏸️ Timer pausado: faltam …", the OBS widget shows "Pausado", a wrong key is 401, the dashboard catches up within its refresh |


## Addendum — Roleta (2026-11-04)

| Suite | Result |
|---|---|
| Lint / types / format | ✅ clean (`--max-warnings=0`); no schema drift beyond the two known exclusion constraints |
| Unit | ✅ 360 / 360 — new `roleta.test.ts`: every one of the 15 000 draw values maps to a prize with exactly 1/150, 1/500, 1/1 000, 1/2 500 (and 14 849 "Nada"); out-of-range draws refused; nine slices, each prize on its own; periods start at 17:00 BRT (16:59 is still the day before), the next renewal, "hoje"/"amanhã" text. Navigation: ten tabs, Roleta under "Mais" |
| Integration | ✅ 1075 / 1075 (full run); `roleta.test.ts` 11 / 11: five spins through the API then 409; renewal at 17:00 without stacking; nine parallel spins → exactly five, numbered 1…5; onboarding / suspended / closed refusals and the audited switch; coupon voucher (30 %, one use, 30 days, code never in the audit); Twitch login validation and ownership; Admin list without "Nada", counts; compare-and-set, streamer-only cancel that switches the voucher off, no way back from cancelled; 30-day purge of "Nada"; LGPD export and erase; reviewed CHECKs. Authz matrix: six new endpoints |
| E2E | ✅ `roleta.spec.ts`, `community.spec.ts`, `design-match.spec.ts`, `viewports.spec.ts` (ten tabs on one line from 761 px), `a11y-layout.spec.ts` and `csp.spec.ts` with `/roleta` (signed out and in) and `/admin/roleta`: a viewer spins five times until "Sem giros hoje"; a won movie gets the viewer's Twitch login, a moderator marks it delivered, the viewer sees "Entregue" |

## Addendum — badges, ranking, queue card, catalog filters, analytics (2026-11-04)

| Suite | Result |
|---|---|
| Lint / types / format | ✅ clean (`--max-warnings=0`) |
| Unit | ✅ new `community-catalog.test.ts` (15): badge thresholds and progress; search (accents, direction, cast), genre, duration buckets, every sort with missing values last, campaign sorts, the address round trip; queue estimate (done titles skipped, a live running late estimates from now), countdown text; analytics buckets (BRT days, Monday weeks, calendar months), sums, change, ticks; ranking ties (1, 2, 2, 4) and the São Paulo month |
| Integration | ✅ new `community-analytics.test.ts` (7): badges count named, paid sponsorships/contributions and visible reviews/likes — never anonymous, refunded or hidden ones; the switch is saved, audited, exported, read by the public profile; the ranking leaves out the opted-out, the suspended and the streamer, ties share a place, month vs all time, critics and likes boards; a title waiting (2º de 2, next live) → booked (2º, start + 95 min) → playing; a funded series queues; revenue excludes pending and refunded orders, Pix vs "Já pago", previous period and change, series sum, top titles, conversion |
| E2E | ✅ new `community-catalog.spec.ts`: home search/sort/duration narrow the grid and stay in the address, "Limpar filtros", a shared link opens filtered; the seeded paid movie shows its queue card; /ranking lists @luana_v, no amounts, period switch; a VIP viewer's badge on the public profile, 13 on /perfil, the switch hides them; Admin › Análise: revenue, the chart (30 columns), keyboard tooltip, table view, 12-month view. `/ranking`, filtered Filmes/Séries and `/admin/analise` (a moderator gets 404) added to the CSP / accessibility / layout page list |

### Found and fixed during the run

- **Accessibility:** the chart's focusable hit areas carried `aria-label` on a plain SVG `rect` (prohibited without a role) → `role="img"`; locked badges were dimmed as a whole, failing text contrast → only the ring is dimmed; the ranking position used `aria-label` on a `span` → screen-reader-only text.
- **The opt-out switch** only moved after the save answered → optimistic, with a rollback on error.
- **Polish from the screenshots:** the filter count ("31 filmes" under "30 filmes esperando patrocínio") now reads "N de M" only while a filter is on; shorter default options so the selects fit at 360 px; the chart tooltip moves beside a column that reaches the top.

### CI on main: nginx's per-IP burst and Next.js prefetching (2026-11-04)

The browser suite passed on the PR but failed twice on `main`, each time in a different test of `community.spec.ts` (Assistidos "Limpar" showed no cards; accepting a suggestion showed "Erro inesperado" — a non-JSON answer). Both ran right after the new `community-catalog.spec.ts`, and neither reproduced locally on a slower machine. Measured in the browser: every page view sent **25–39 requests to nginx's rate-limited `location /`** (30 r/s per IP, burst 150), almost all of them Next.js 16 prefetches — two segment requests for each visible link, starting with the ten header tabs. A single fast CI worker loading about a page a second runs at the refill rate already; the extra pages and links tipped it over, and after 20–30 s nginx answered with its HTML 429.

Fix (PR "fix-prefetch-burst"): no prefetch on the header tabs, the phone bar, the dashboard sidebar and the repeated cards (Filmes disponíveis, campaign grids, Assistidos, ranking rows). Pages render per request, so prefetching only warmed a thin shell; a click still opens them in one round trip. Measured after: **15–17 requests per public page view** (from 29–39) and 4 on the phone home page. Besides CI, this keeps viewers who share a mobile carrier IP (CGNAT) further from the per-IP limit.

## Addendum — series by episode, franchises by film, custom events (2026-11-04)

- `tests/integration/live-segments.test.ts` (6): a series booked in two parts over two lives stays FUNDED in the queue with its parts, shows the next part on its title page and the public schedule, "Agora assistindo" on a part (session title, overlay "Série · T1 · E1–E3"), plain "Concluído" keeps it open, "fim da série" on the last part makes campaign and title WATCHED with one WatchEvent and leaves the queue, five audit rows; capacity (SESSION_FULL), wrong kind of part, season beyond the series, reversed range, unknown keys, a one-episode part, a campaign not funded, a viewer → 404; a franchise film by position with its title, an unknown film, "assistido" from the catalog skipping a booked film and freeing its minutes; an event booked "no começo" before the movie (public order, title page position 2 of 2, "Fila" overlay first), refused titles and lengths, `finish` refused on an event, one thing on screen at a time (event ↔ movie), removal frees the minutes; ending a live marks the event on screen DONE and skips the other, Cronograma lists only the one that happened; database rules (part ⇔ campaign, no episode fields on events, reversed range, zero minutes, DONE without doneAt, two PLAYING in a session).
- `tests/e2e/operations.spec.ts`: a moderator adds "Jogando com os Viewers" (45 min, no começo) in Admin › Agenda, it appears on /cronograma as "Na live" with no link, and "Tirar da sessão" removes it.

## Addendum — overlays that keep working (2026-11-05)

- `tests/integration/overlay-reliability.test.ts` (5): a full slot key refuses and a release frees a place; slots never released (a crashed process) expire after a lease while a renewed one stays; an alert published while the overlay was away is replayed once with `since` (snapshot, replay, then a ping with the server time), not to a fresh source, not after it was seen, never on other widgets, never past the 5-minute window; `since` must be a timestamp. `overlay.test.ts`: the alert carries its id and time.
- `tests/e2e/operations.spec.ts`: an overlay whose stream ends and whose next reconnect gets a 502 recovers by itself and shows the real queue (it stayed frozen before).
- Unit 375/375, integration 1099/1099, e2e (operations, subathon, two-factor) green locally.

## Addendum — pop-in overlays, !agora and !fila (2026-11-06)

- `tests/integration/overlay-commands.test.ts` (3): `!agora` with nothing on and with a movie playing (title only, no sponsor name; one `show` event of 120 s; a new source gets the time left; `fila` unaffected); `!fila` empty and with four paid movies (the next three, one `show` event); a wrong key is 401 and shows nothing; an unknown action is 422.
- `tests/e2e/operations.spec.ts`: with the page clock installed, "Próximos da fila" is visible on load, hidden after 2:05, back after `!fila`'s URL is called, hidden again after another 2:05.
- Unit 375/375, integration 1102/1102, e2e operations and subathon green locally.

## Addendum — moderators with almost every streamer permission (2026-11-08)

- `tests/integration/authz.test.ts`: the matrix now expects `moderator` for every former streamer route except refunds and role changes (still `streamer`: moderators 404).
- Updated to the new rule: a moderator cancels a planned session (`live.test.ts`), sets the manual movie price and registers "Já pago" with a fresh Google login (`manual-orders.test.ts`), a stale moderator opening a campaign gets STEP_UP_REQUIRED (`catalog.test.ts`), REMOVE on a review (`moderation.test.ts`), the contact inbox and goals (`operations.test.ts`), the Links list (`community.test.ts`), e-mails on orders and people (`orders-admin.test.ts`, `users-admin.test.ts`), suspensions longer than 7 days with step-up and lifting an indefinite one (`users-admin.test.ts`), cancelling a Roleta prize (`roleta.test.ts`).
- Unit 375/375, integration 1102/1102.

## Addendum — operations batch (2026-11-09)

- `tests/integration/agenda-batch.test.ts` (8): hand-made order (saved, later entries after it, stale and foreign lists refused, Cronograma follows it); clearing hides only DONE/CANCELLED; event poster (created with one, shown on the Cronograma, a BACKDROP refused, removed; a part can't have one); "Desmarcar assistido" for a sponsored movie (order back to PAID, in the queue, WatchEvent gone, audited, a second undo refused) and for a watched series (back to FUNDED and in the queue); `!proximo` (empty agenda, next planned live with date, next on the live, wrong key 401); database rules (hiddenAt only when finished, entryOrder keys, poster only on events, 50 series).
- `db-constraints-r1.test.ts`: the per-kind limits now 50 series. Authz matrix: 3 new routes.
- Unit 375/375, integration 1122/1122.

## Addendum — "Novo patrocínio" alerts (2026-11-09)

- `tests/unit/stream-safe.test.ts` (5): ordinary text untouched; links (also disguised) removed; swear words masked with accents, digits and repeated letters; unsafe names dropped; chat lines never start like a command.
- `tests/integration/overlay-alerts.test.ts` (7): guest name and message (masked word and link removed), the TTS request (key in a header, pt-BR voice, text), one chat line per order through the channel in the JWT; @username vs anonymous; the voice served as MP3 only to an overlay with "patrocinio" (401 without cookie or with another widget, 404 unknown id); switched off / Google failing → alert without voice, audited; no key → `voiceReady: false`; "Já pago" announced on stream and in chat; "Testar alerta" never in chat.
- `tests/e2e/operations.spec.ts`: two alerts in a row (name and message, then "por Anônimo"), the second waits its turn, both leave.
- Unit 380/380, integration 1145/1145.

## Addendum — "Fila" (2026-11-09)

- `tests/integration/queue-tab.test.ts` (5): a sponsored movie leaves Filmes, keeps its page and frees its slot for a new movie on a full board; a funded series leaves Séries and is on /fila; back to ACTIVE takes the lowest free slot, or comes back as a draft with the board full; a draft can't be published onto a full board and a paid title can't keep a slot; /fila order (on screen, by date, Prioridade, by payment) and public sponsor names.
- `db-constraints-r1.test.ts` and `catalog.test.ts` updated to the new rules (slot cleared on leaving ACTIVE, assigned on coming back; paid and watched titles don't count; Substituir on a watched title).
- Integration 1150/1150.

## Addendum — Animes and Jogos (2026-11-09)

- `tests/integration/animes-games.test.ts` (4): a board of 20 animes (21st refused), season fields on an anime but not a movie, its own tab and title pages; a funded anime on /fila and booked by episodes; games added, ordered (Jogando, Zerado newest first, Dropado), edited (version checked), removed, audited; VOD links only https Twitch/YouTube (http, other hosts, credentials and script URLs refused; DB CHECK as backstop); the cover must be a poster; "Zerado em" refused on a game still being played.
- Updated: nav lists (unit and e2e), the progress block and "Meta total" with ANIME, authz rows for the game routes, `/fila`, `/animes`, `/jogos`, `/admin/jogos` in the CSP/a11y page list.
- Unit 380/380, integration 1170/1170.

## Addendum — Mural de apoiadores (2026-11-09)

- `tests/integration/supporters-wall.test.ts` (3): the checkout opt-in is off by default, on when ticked, never with "anônimo"; the wall lists only opted-in orders that still count, with a safe public name, newest first, one card per title; a moderator takes a name off (audited) and can't put it back.

## Addendum — "Mais" drawer (2026-11-09)

- e2e `community.spec.ts` "desktop: Mais opens a full-height drawer…": both lists and their order, fully opaque after the fade, flush with the right edge and as tall as the window, the ✕ where the button is, closed by Esc, ✕ and a click on the veil, a link navigates and closes it, the button then says "você está em Jogos" and the drawer marks it. Screenshot `test-results/drawer/mais-1280.png`.
- `viewports.spec.ts` (header on one line at 761–1280 px) and `headers.spec.ts` unchanged and green; unit 380 passed.

## Addendum — design batch (2026-11-10)

- Integration `design-batch.test.ts` (3+1): `/api/v1/live` off / on / on with the title on screen; ticket seat = place in the Fila, public names (user, guest, anonymous), none before payment, watched → no seat, the ticket in the owner's order data with exactly `name, poster, seat, watched`. Authz matrix: `GET /api/v1/live` public.
- e2e `design-batch.spec.ts` (both projects): the "AO VIVO" bar on two pages with the title and the Twitch link, header pushed below it, dot on the logo, gone after the live ends (visibility check); neon flicker on a first visit and the cookie, none after a reload; 404 status, copy and links; a paid order's ticket (name, seat, code), the 16-piece burst, and on desktop the downloaded 1080×1920 PNG. `reviews.spec.ts`: the 7-piece burst on a like.
- Screenshots: `test-results/design-batch/`.

## Addendum — seasonal themes, home pop-up, Adiar (2026-11-10)

- Integration `appearance-postpone.test.ts` (6): theme on/off with audit, last day honoured (also across São Paulo midnight), past dates and unknown themes refused, viewers get 404; pop-up id renewed only when switched on or renewed, edits keep it, off → nothing on the home page, button link rules (`/path`, `https://` only; not `//host`, `javascript:`, `http:`), button needs both fields, image must be a 16:9 upload, text cleaned; "Adiar" with cascade moves the chosen and every later planned live by exactly N days and leaves earlier ones, bookings stay (no reschedule used), audit row; "Só esta" moves one; stale version 409, 0 or 15 days 422, a live session 409. Authz matrix: the five new endpoints.
- e2e `appearance.spec.ts`: switching Natal in Aparência repaints the site (attribute, logo colour, badge, pattern) and Nenhum restores it, the other two themes, overlays untouched; the pop-up shows once, stays closed after a reload, comes back with a new id, closes with Esc, only on the home page, its button navigates; "Adiar" by 2 days "Só esta" from the agenda UI. Screenshots `test-results/appearance/`.

## Addendum — chime, schedule fila, off-stream watched, "Já assistido" (2026-11-10)

- Integration `community.test.ts`: off-stream register puts a draft in Assistidos tagged `offStream`, keeps it out of `watchProgress`, audited; only a draft and no future date (409 INVALID_STATE); a suggestion can be marked WATCHED (audit `to:'WATCHED'`, shows under the WATCHED filter). `overlay.test.ts`: `queueSnapshot` follows the scheduled titles (capped at 5) and never the unscheduled queue, and is empty when nothing is scheduled. Authz matrix: the new `watched-offstream` endpoint.
- Existing overlay/`!fila`, suggestions and catalog e2e unchanged and green; unit green.

## Addendum — Emblemas (2026-11-12)

- Integration `badges.test.ts` (10) and `media-badge.test.ts`: see README §38. Authz matrix: the five new endpoints. Full integration suite green (1 286 tests); unit green (navigation now fifteen tabs, "Emblemas" in "Mais").
- e2e `emblemas.spec.ts` (dashboard flow on desktop; claim flow on both projects), `community.spec.ts` (the "Mais" lists), `community-catalog.spec.ts` (renamed switch), `csp.spec.ts` / `a11y-layout.spec.ts` (three new pages), `headers.spec.ts` green. Screenshots `test-results/emblemas/`.

## Addendum — Seu ano na Wiskiflix (2026-11-12)

- Unit `recap.test.ts` (5), integration `recap.test.ts` (3): see README §39. e2e `retrospectiva.spec.ts` (both projects), and `csp.spec.ts` / `a11y-layout.spec.ts` on the two new pages. Screenshots `test-results/retrospectiva/` (the shared image: `retrospectiva-imagem.png`).

## Addendum — Keepsakes (2026-11-13)

- Unit `keepsakes.test.ts` (6), integration `keepsakes.test.ts` (5) and the authz row: see README §41. Full suites green (unit 447, integration 1 470).
- e2e `keepsakes.spec.ts` on both projects (8), plus `csp`, `a11y-layout`, `roleta`, `reviews`, `dashboard`, `theater` and `ambient`.

## Addendum — Mover entre lives e Dias sem live (2026-11-13)

- Integration `agenda-move-dayoff.test.ts` (6): a movie moved between lives (capacity on both, hand order forgotten, versions, no reschedule used, audit), refusals (full, same live, stale version, on screen, cancelled target), a whole campaign and a series part (its minutes follow); days off marked and removed (note cleaned, Cronograma placement and order, admin list, audit), a stretch already under way shows today, overlap / past / backwards / > 31 days / long note refused, viewers 404, and the database rules (exclusion, CHECKs). Authz matrix: the two new endpoints. Related suites green (`authz`, `live`, `live-segments`, `releases`: 903); unit green (448).
- e2e `agenda-move.spec.ts`: an event dragged onto another live and moved back with "Mover para…"; a trip marked in the dashboard, the overlap refused, shown on the Cronograma, removed; a day off on the Cronograma on both projects. `operations.spec.ts` green. Screenshots `test-results/agenda-move/`.

## Addendum — Fita quebrada e carregamento em quadros (2026-11-14)

- e2e `film.spec.ts` (both projects):
  - The 404 strip runs, burns and snaps. 404 status kept, no CSP violations, no sideways scroll.
  - Reduced motion draws the final picture with no animation.
  - `/filmes/<missing>` still answers 404.
  - A slow navigation shows the frames and a fast one doesn't; going back brings none.
  - The order page shows the inline strip while it fetches.
- Unit green (448).

## Addendum — Mais fundos para filmes (2026-11-14)

- Integration `movie-backdrops.test.ts` (4 tests):
  - Five backgrounds in order on the title page.
  - Reorder/remove by save, audited by field name; other saves keep them; revert restores them; a pre-feature snapshot means none.
  - Series, posters, duplicates (also against the main background) and more than four are refused with 422.
  - The database refuses series, posters and position 5, unique per image, and the rows go with the item.
- Full integration green except the known `moderation.test.ts` timing flake.
- Unit green (448).
- e2e:
  - `backdrops.spec.ts` (3 passed, 1 skipped by design).
  - `dashboard`, `theater` and `keepsakes` green.


## Addendum — Publicar mais rápido (2026-11-15)

- Unit `wikidata-parse.test.ts` (8 tests):
  - A film's fill: Portuguese first, deprecated date ignored, the Portuguese trailer and never the whole film, English-only genre left out, 6 cast members.
  - A bare title lists what is missing.
  - Series runtime = episode × episodes; a franchise's films in order, hours read as minutes and a book left out.
  - Genre and ClassInd wording; sanitising and clipping.
  - The quick-add picker: exact title and year first; a year nobody matches means not found.
- Unit total green (456).
- Integration `publishing-helpers.test.ts` (14 tests):
  - Search by kind, with the User-Agent sent; one title's fields and the Wikipedia summary; bad, unknown and down lookups.
  - The editor's Wikidata id is saved and audited.
  - Quick add: filled; the right version by year; duplicates refused (409); series and franchise; title only when not found or down.
  - Suggestion → draft: every same-title suggestion answered, idempotent, an existing title linked, games refused.
  - Scheduling rules; the worker on time, in the planned or the first free slot; unscheduled with the reason when incomplete.
  - The database's CHECKs and the clearing trigger.
- Authz matrix: the four new endpoints.
- Full integration green.
- e2e `publishing.spec.ts` (4 tests):
  - Fill and undo, then save.
  - Bulk add: filled, "Confira", already in the catalog, not found.
  - Suggestion → draft → editor.
  - Schedule (the Brasília time stored as UTC), then cancel.
- `dashboard`, `a11y-layout`, `community`, `csp`, `backdrops`, `operations` and `viewports` green: 362 passed, 52 skipped by design.
- Screenshots `test-results/publishing/`.

## Addendum — Emblema ao lado do nome (2026-11-15)

- Integration `name-badge.test.ts`, 7 tests:
  - picking a claimed event badge shows it on reviews and on the profile (audited);
  - someone else's badge, an unearned conquista, a role the viewer doesn't hold, and malformed bodies are refused;
  - conquista and role work one at a time, and "Nenhum" clears it;
  - the badge shows in the ranking, and is hidden everywhere when conquistas are hidden;
  - the worker takes off a conquista that is no longer earned;
  - database floor: one badge only, claimed badges only, the conquista id's shape, staff for the role badge, cleared when the role is lost;
  - LGPD: exported, and cleared on account erasure.
- The authz matrix covers the new endpoint.
- Unit and integration suites all green: 456 unit, 1546 integration.
- e2e `name-badge.spec.ts`:
  - desktop: create a badge, claim it, pick it, see it on the review, the public profile and the member card, then remove it;
  - phone: a moderator picks the role badge, with no sideways scroll.
- `a11y-layout`, `community-catalog`, `community`, `csp`, `emblemas`, `reviews` and `viewports` are green: 358 passed, 34 skipped by design.
- Screenshots are in `test-results/name-badge/`.

## Addendum — Bingo da live (2026-11-16)

- Unit `bingo.test.ts`: the 16:00 BRT day boundary, the next reset and its text, all 8 lines, the cells to light up. Conquistas "Bingo!" and "Rei do bingo" in `community-catalog.test.ts`.
- Integration `bingo.test.ts`, 12 tests:
  - one card a day (9 distinct items, the same card again), needs a username and an active account, renews at 16:00;
  - a card taken after the calls wins at once (overlay event and chat line);
  - places in the order cards were taken, one bingo per viewer per day;
  - calling twice is a no-op, a winning call can't be taken back, calls are audited;
  - more than three winners: three alerts, the rest in one chat line;
  - item texts cleaned, validated and audited;
  - the ranking board and the conquista count;
  - LGPD export and erase;
  - database floor: 9 distinct positions in 1…18, calls and items in 1…18, always 18 items.
- The authz matrix covers the five new endpoints.
- Unit and integration suites all green: 461 unit, 1585 integration.
- e2e `bingo.spec.ts`:
  - desktop: a viewer takes a card, a moderator marks its first row, the winning call can't be taken back, the viewer's page finds the bingo by itself, and the ranking shows it;
  - phone: the card fits 360 px with no sideways scroll.
- `a11y-layout`, `csp` and `operations` green for the new and touched pages.
- Screenshots are in `test-results/bingo/`.

## Addendum — Assistidos "Vistos fora da live" (2026-11-17)

- Integration (`community.test.ts`): off-stream titles come after the live ones (each group newest first); the off-stream filter and the live-only query.
- e2e (`community.spec.ts`, desktop and phone):
  - one wall: it starts with live titles, every off-stream title comes after the last live one, and ours is on it;
  - the filter shows only off-stream titles and is marked as current;
  - no sideways scroll at 360 px.
- The existing Assistidos tests in `community.spec.ts` and `showcase.spec.ts` stay green.

## Addendum — reviews on off-stream titles (2026-11-17)

- Integration (`reviews.test.ts`): a review can be posted on, and read from, a title watched off stream with no `WatchEvent`. An archived title that was never watched stays closed (404).
- Full integration suite green: 1587 tests.

## Addendum — audit allowlist (2026-11-17)

`npm run audit:all` was checked both ways. With the picomatch entry it passes: the advisory is reported as "allowed until 2026-12-01", and a moderate minimatch advisory is listed below the gate. With the entry's date moved into the past it fails ("FAIL: high picomatch …", exit code 1). `npm audit --omit=dev` reports 0 vulnerabilities.

## Addendum — Ações, off-stream published movies, live Bingo (2026-11-18)

- Integration:
  - `community.test.ts`: a published movie goes to Assistidos (slot freed), but not with a date before it was published. `offStreamBlock` is checked case by case: Pix pending, an open order, an expired reservation, a published series, a sponsored movie, a draft series. The route explains a refusal. A published series is refused.
  - `bingo.test.ts`: every call publishes `{type, day, called, winners, at}` and nothing else.
  - The authz matrix has the new SSE route.
  - Full suite green: 1595 tests.
- e2e:
  - `publishing.spec.ts`: Agendar publicação through the Ações panel, still open after cancelling. A published movie is registered off stream from Ações and shows up under "Vistos fora da live". A sponsored movie shows the reason instead of the form.
  - `dashboard.spec.ts`: "Abrir campanha" opens from Ações.
  - `bingo.spec.ts`: the viewer's page shows the bingo within 8 s of the moderator's call. The poll is 60 s, so only the live stream can do that.
  - `a11y-layout` and `csp` pass for the admin and Bingo pages.

## Addendum — Admin › Assistidos tag selector (2026-11-22)

- Integration (`community.test.ts`):
  - Moving a title from live to off stream takes it out of the live progress, keeps its watch date and shows it on the off-stream side. Moving it back returns it.
  - A stale version gets 409, and setting the same tag again is a no-op.
  - Reviews stay open without a WatchEvent.
  - Both changes are audited.
  - A title that isn't watched is refused.
  - The authz matrix has the new route.
- e2e (`publishing.spec.ts`, desktop and phone): the selector moves a title to "fora da live" and back, the database follows, and the phone has no sideways scroll. `a11y-layout` and `csp` pass for the page.

## Addendum — Assistidos kind tabs (2026-11-22)

- e2e (`community.spec.ts`): the off-stream movie is not in Filmes, and Filmes shows no "Fora da live" tag. It still appears in "Todos" after the live titles and in "Vistos fora da live".

## Addendum — Christmas pattern and hat (2026-12-12)

- e2e (`appearance.spec.ts`, desktop and phone): the Natal theme shows the pattern behind the page, and the header shows the hat as an `<img>`. The screenshots were checked by eye: the tile has no visible seams, the pattern stays readable behind text, and the hat sits next to "Wiski".
- `tsc`, ESLint and Prettier are clean, and the production build succeeds.

## Addendum — title pages, sponsor panel, "Novo" (2026-12-12)

- Integration (`catalog.test.ts`): a movie is "Novo" from going live until one minute before seven days, and not after.
- e2e (`detail-layout.spec.ts`):
  - The background is fixed and fills the window on a movie, a series and a franchise page, at the top and after scrolling (the seed has no anime).
  - At 2560×935 the panel sits in the right 42 % of the window, ends at least 20 px from its edge, and fits in the window down to the Pix button. The tiers are side by side and there are three columns. The synopsis stays wider than 600 px.
  - At 1440×900 the panel stays beside the synopsis, two by two.
  - On a phone it's one column in order, with no sideways scroll.
  - The "Novo" tag is white, bold and in the top-left corner on a movie published two days ago, and absent on one published ten days ago.
- e2e (`theater.spec.ts`): the Ken Burns background now checks the full-window box at the top and after scrolling.
- The screenshots were checked by eye.

## Addendum — design audit polish (2026-12-12)

- Audit on wiski.fun (built-in browser, 1440×900 and 375×812):
  - No sideways scroll.
  - No unnamed controls, images missing dimensions or alt, or heading skips.
  - No low contrast on solid grounds.
  - No layout shift on warm loads.
- Local build under Slow 4G with the cache off (CPU ×4 on the phone): layout shift 0 on every page except the home page on desktop (0.037, the hero logo). The hero fix removes that.
- e2e (`design-audit.spec.ts`):
  - The "Próximo filme" arrow stays within 2 px over 8 slides on desktop and phone.
  - "Gerar Pix" is enabled. Pressing it focuses the empty e-mail, then the unticked terms, each with its message, and the messages clear once the field is fixed.
  - Phone targets are 44 px or more, and a tapped neon button has no transform. A mouse still lifts it on desktop.
- `viewports.spec.ts`: the hero still fits the first screen at every listed size.
- Full e2e suite run locally.

## Addendum — look changes (2026-12-12)

- e2e (`design-audit.spec.ts`):
  - No `.wf-kicker`, `.wf-palette__label` or `.wf-soon__eyebrow` remains.
  - The title page h1, the hero title and "Em breve" have no text shadow.
  - Cronograma's date line starts "Próxima live: " in lower case.
  - No ✓ ✕ 🏁 in the main text of the home page, a title page, Cronograma and Séries.
  - The payment line shows with its padlock.
  - The name and message fields are hidden until "Adicionar nome e mensagem" is pressed, which focuses the name field.
- `showcase.spec.ts` ("Em breve" still says "Próxima live"), `community.spec.ts` and `detail-layout.spec.ts` pass.
- The checkout screenshots at 2560×935 and on a phone were checked by eye.

## Addendum — lavender payment panels (2026-12-12)

- e2e (`design-audit.spec.ts`): with the Christmas theme on and an accented title page:
  - the sponsor panel's border is `rgba(169, 157, 224, 0.35)`;
  - "Gerar Pix" glows lavender, with no red;
  - the selected tier has no red glow.
- The test was repeated 4 times with no failures. Its glow check polls the value, because the box shadow eases in.
- `appearance.spec.ts` and `keepsakes.spec.ts` pass.

## Addendum — the Oscar page (2026-12-12)

- Integration (`oscars.test.ts`, 5 tests):
  - the defaults (24 categories, no version);
  - a save is sanitised and audited;
  - a stale version gives 409;
  - two winners or duplicate keys give 422;
  - a plain user gets 404;
  - the contender-line parser round-trips.
- The authz matrix has `GET` and `PUT /api/v1/admin/oscars` (moderator).
- The navigation unit test now lists seventeen tabs.
- e2e (`oscars.spec.ts`), at 1440 and on a 360 phone:
  - the title, the date line, the countdown timer, the hero image loaded;
  - 24 cards, five per row on a computer and two on a phone, with no sideways scroll;
  - "Oscar" is current in the header bar.
- e2e, Admin › Oscar: a moderator fills "Melhor atriz" with two contenders, a winner and a note. The page shows them, with "Vencedor".
- The hero and board screenshots on both sizes and the filled card were checked by eye.
  - The phone hero asks for a wider image (`sizes` 300vw), because the 16:9 picture is cropped to a tall box.

## Addendum — Fila search and alignment, the new statuette (2026-12-12)

- Unit (`agenda-sort.test.ts`): `searchQueue` returns the same list for a blank query, ignores case and accents, needs every word, and finds by sponsor, code and message.
- e2e (`operations.spec.ts`):
  - On every Fila row, the picker and the button have the same left and right edges.
  - The search finds a title typed in capitals. A query with no match shows the empty line and no rows; clearing it brings every row back.
- e2e: `oscars.spec.ts` passes again with the new statuette. The hero, board, agenda-move, publishing, appearance and viewports suites pass. The screenshots were checked by eye.

## Addendum — minimal live player, Twitch button, Oscar save (2026-12-12)

- e2e `lights.spec.ts`:
  - the live player has no marquee and stays 16:9, with a lavender glow;
  - "Abrir na Twitch" links to the channel, shows the glyph, is lavender and at least 44 px tall.
- The marquee unit tests were removed with the marquee.
- e2e `oscars.spec.ts`:
  - "Salvar quadro do Oscar" is right of the dates, bottom-aligned with them, and reaches the card's right edge;
  - it is not sticky: it leaves the viewport when the page scrolls;
  - the three date fields do not overlap.
- Screenshots of the live player (desktop and phone) and of Admin › Oscar at 1280 were checked by eye.

## Addendum — Oscar guesses and ranking (2026-12-13)

- Unit (`oscar-ids.test.ts`, 8 tests): `assignNomineeIds` keeps ids by name and film (also reordered and case-insensitive) and by position for a fixed typo. It gives new ids to new lines, keeps two ids for one actor in two films, and never repeats an id. Also covered: random ids, 5 or 10 expected nominees, and `oscarWinners`.
- Integration (`oscar-guesses.test.ts`, 8 tests):
  - pick, change and take back a guess; a guest gets 401;
  - a nominee from another category gives 422; a category without nominees gives 409; an unknown category gives 404; junk gives 422;
  - a decided category and the ceremony's start close guessing;
  - a viewer without a username or with a suspended account is refused;
  - the ranking shares places, leaves out opted-out people and the streamer, and gives the viewer their own score;
  - old boards get `n1…` ids;
  - the database CHECKs refuse bad keys and ids;
  - the data export lists the guesses.
- `oscars.test.ts` now expects saved nominees to carry an id, and the authz matrix includes `PUT /api/v1/oscar/guesses` (user).
- e2e (`oscars.spec.ts`):
  - A guest sees "Entrar para palpitar". A viewer picks, changes, reloads and takes back a guess (buttons ≥ 44 px), on desktop and phone.
  - The ranking appears after the winners are marked. Cards say "Você acertou" or "Não foi dessa vez" and close.
  - In Admin › Oscar, "Vencedor" writes the `*`, and the count reads "2 de 5".
- The screenshots of the board with a guess (desktop and phone), the verdict card and the ranking were checked by eye.

## Addendum — watched titles and lives that never happened (2026-12-15)

- Integration (`watched-sessions.test.ts`, 8 tests; 6 fail on the previous code):
  - "Marcar como assistido" on a movie booked on another live, with no live on: it is watched on no live, the old live frees its minutes, and no live lists it.
  - With a live on, it is recorded on that live.
  - A movie booked on the live that is on stays there.
  - "Desmarcar assistido" frees the live's minutes.
  - A series with an open campaign gets 409 with the message, not a database error.
  - A funded series marked watched skips its parts left on old lives.
  - The agenda keeps an old planned live, flagged, only with `staleBefore`; a live two hours late is not flagged.
  - Cancelling a stale live sends booked orders back to the Fila and takes the COMPLETED order and its WatchEvent off the live.
- e2e (`agenda-move.spec.ts`): a planned live from 23 days ago shows in the agenda with the note; "Cancelar sessão" removes it. The screenshot was checked.
- `live`, `agenda-batch` and `session` integration suites pass. Full vitest: 2108 passed.

## Addendum — Aniversários (2026-12-18)

- Unit (`birthdays.test.ts`):
  - real dates, 29 February included;
  - days until the next one counted in São Paulo time (also at 23:30, when UTC is already the next day);
  - 29 February on the 28th in other years;
  - Portuguese labels.
- Integration (`birthdays.test.ts`, 8 tests):
  - set, change and remove, with audit rows;
  - 30 February, month 13 and a `year` field are refused (422); an unknown username gives 404;
  - viewers get 404;
  - the public list is ordered from today in São Paulo and leaves out suspended accounts;
  - the database CHECK refuses impossible dates;
  - the LGPD export includes the birthday, and it goes with the account.
- The authz matrix includes `GET`/`PUT /api/v1/admin/birthdays` (moderator), and the nav lists in the unit and e2e tests include "Aniversários".
- e2e (`birthdays.spec.ts`): a moderator marks two birthdays (today and in 10 days). An impossible date is caught before sending. The public page shows today's under "Hoje" and the other with its date, on desktop and on a 360 px phone with no sideways scroll. Screenshots checked.

## Addendum — Guia de Winden, 2ª temporada (2026-12-18)

- Unit (`dark-guide-s2.test.ts`, 9 tests):
  - eight episodes, unique ids, and links only to real places;
  - only season-2 eras, nothing dated before its era opens, and staged texts only grow;
  - the era gates (1 / 2 / 3);
  - Adam from 4, Jonas in 1921 from 4, Hannah in 1954 from 7, the bunker from 4;
  - going back never shows more;
  - the clinic lists only Ulrich;
  - episodes are clamped to 8;
  - slots have the database shape and never clash with season 1;
  - the big reveals appear only in the spoiler list.
- `dark-guide.test.ts` (season 1) passes unchanged.
- Integration: a season-2 slot (`adam:1921`) is accepted, and a slot of no season (`adam:2019`) is refused.
- e2e (`guide.spec.ts`), desktop and phone:
  - season 1 at episode 5, then the switch: 8 episodes, eras 2020/2053/1921, and no 1987, 1954 or Adam at episode 1;
  - 2053 shows the old Kahnwald house, and 1921 has no plant;
  - at episode 4, five eras, Adam in 1921 and the bunker in 2020;
  - the spoilers are not in the page until opened;
  - each season remembers its own episode;
  - no CSP or hydration errors.
- The admin photo test now finds the "1ª temporada · 2019" section. Screenshots checked: the phone season switch stays on one line.

## Addendum — movies are crowdfunded (2026-12-18)

- `tests/integration/movie-crowdfunding.test.ts` (10):
  - the single-payment route answers `MOVIE_CROWDFUNDED`;
  - a movie nobody contributed to shows the campaign it would open (R$ 29,90 → goal R$ 30);
  - the first contribution opens the campaign in its transaction (goal, 30 days, no opener, one `campaign.open`); the next ones share it through either route;
  - six first contributions at once: one campaign, four reserve, two get `AMOUNT_ABOVE_REMAINING`;
  - amount rules; series and drafts are 404; bad requests open nothing; a pending single-payment Pix blocks;
  - the goal makes the movie `SPONSORED`, a Fila entry by `fundedAt`, counted in the total goal and the queue card;
  - a passed deadline pauses it; extending reopens it;
  - booked whole with its runtime (capacity guard, unschedule gives the minutes back);
  - "Concluído" watches it on the live; "Desmarcar assistido" puts it back in the Fila as `SPONSORED`.
- `tests/integration/manual-orders.test.ts`: a movie's "Já pago" is a contribution that opens the campaign; part of the goal leaves it open and listed with what is left.
- `tests/integration/overlay-alerts.test.ts`: a movie's "Já pago" alert is a contribution.
- `tests/unit/movie-crowdfunding.test.ts` (3): the goal's rounding, the funded status per kind, the movie line's copy.
- The checkout tests keep creating single-payment movie orders through the old handler (`tests/support/checkout.ts`), since orders from before the change still settle through that code.
- e2e: the movie page's vaquinha panel on desktop and phone (`detail-layout`); the design-audit and viewport checks now look at `#contribuir`.

## Addendum — faster pages (2026-12-19)

- `tests/unit/public-cache.test.ts` (7): the lifetime, keys per argument and the Date bypass, one load for visitors arriving together, a copy per caller (Dates and Maps kept), failures not kept, an audited change empties it even during a load, and the per-render sharing with the cache off.
- `tests/integration/public-cache.test.ts` (2): against Postgres, a direct write waits for the lifetime while an audited change (a birthday) shows the new title at once on the list and the title page; a pinned clock reads the database.
- `tests/unit/ops-scripts.test.ts`: `slow-pages.sh` on a sample nginx log (grouping, percentiles, retried upstream times added, static files and streams left out, a bad period refused).
- Measurements: `scripts/perf/measure-pages.mjs` (per page, one visitor) and `scripts/perf/load-pages.mjs` (30 at once); the numbers are in README §74.

## Addendum — admin navegação nova (2026-12-19)

- `tests/unit/admin-nav.test.ts` (4): every `/admin` page is in exactly one group (Hoje apart), the seven group names, the cookie value (defaults, none, junk ignored), section search without accents or case, and the Hoje total.
- `tests/integration/admin-today.test.ts` (3): campaigns pausing within 3 days or paused are counted and listed; far ones aren't. The live that's on wins over the next planned one. The search finds titles (original title too) and people by `@username`.
- `tests/integration/authz.test.ts`: `GET /api/v1/admin/search` row.
- `tests/e2e/admin-nav.spec.ts`:
  - desktop: `/admin` → Hoje; groups fold, and stay folded after a reload; a page's group is open; the breadcrumb goes back to Hoje; Ctrl+K finds Pedidos by "pix" and a title, and Enter opens its editor;
  - live mode: the live and the chat, with no new-session form and no Fila;
  - phone: the bottom bar (44 px, no sideways scroll), and "Mais" opens every section, where Financeiro › Cupons navigates.
- `tests/e2e/chat.spec.ts`: the current page is now checked in the breadcrumb, since the phone menu lives in "Mais".

## Addendum — alert voice: ElevenLabs (2026-12-20)

- `tests/integration/overlay-alerts.test.ts` (4 new, 13 in all):
  - ElevenLabs is used first, with the key in a header (never the URL), the first voice of the account and the Multilingual model; Google isn't called.
  - A chosen voice and the Flash model (with `language_code: 'pt'`) are saved, audited and used by "Testar alerta"; a malformed voice id is refused (422).
  - Out of credits (`quota_exceeded`): Google reads the alert and the dashboard reports the ElevenLabs failure; with ElevenLabs alone the alert goes out with the chime only; the next success clears the notice.
  - The account's voices are listed with gender and accent, bad ids skipped, cached; a key without "Voices: read" reports `missing_permissions`.
  - The Google-failing case now also checks that the dashboard reports `http_429`.
- `tests/integration/authz.test.ts`: the alerts PUT body carries the new fields.
- e2e: the Overlays page passes the accessibility, layout and CSP checks on desktop and phone.

## Addendum — live mode notice (2026-12-20)

- `tests/e2e/admin-nav.spec.ts`: in Modo ao vivo, adding an event shows "Evento adicionado: feito." under the live card's items, in the card's column, and the "Atalhos da live" card keeps its place; the event is taken off again.

## Addendum — seasons beyond the goal (2026-12-20)

- `tests/integration/live-segments.test.ts`: a series whose goal covers 1 season books T2 · E1 (200, label "T2 · E1"); the old "season above the count → 422" assertion was removed.

## Addendum — home page: carousel or grid (2026-12-21)

- `tests/unit/home-view.test.ts` (4): what opens first (cookie, unknown values, filtered links), distance around the endless carousel, a copy's position and crop and the way back, what is on the screen.
- `tests/e2e/home-formats.spec.ts` (5, desktop and phone):
  - the switch swaps the formats without a single request, doesn't move by a pixel, adds no sideways scroll, leaves no copies behind, and the grid's posters are loaded when it lands; no CSP or hydration message;
  - the choice survives Back, a reload and is in the server's HTML;
  - four quick presses mid-flight end in the right format, with the carousel on the same movie;
  - keyboard and reduced motion change the format at once, with the focus kept;
  - at seven window sizes (780 to 3440 px) the switch doesn't touch the hero's text, the menu or the rail.
- Updated for the grid no longer sitting below the carousel (`openGrid` in `support/pages.ts`): community, community-catalog, premium-feel, premium-look, showcase, detail-layout and design-audit.

## Addendum — Cronograma columns (2026-12-21)

- `tests/e2e/community.spec.ts`: on desktop, the "Próximas temporadas" title and the first date share the same top, and so do its card and the first live's card.

## Addendum — Oscar "Categorias" (2026-12-21)

- `tests/e2e/oscars.spec.ts`: the title starts 44 px below the hero on a computer and 24 px on a phone.

## Addendum — filter buttons (2026-12-21)

- `tests/e2e/community-catalog.spec.ts`: the three menus are 44 px tall and equally wide, with the arrow 16 px from the right edge; at 820 px they stay on the search's line.

## Addendum — home spacing, payment panel, "Novo" (2026-12-21)

- `tests/unit/recap.test.ts`: the callout's last moment is 1 January 23:59:59 in São Paulo.
- `tests/integration/catalog.test.ts`: "Novo" for 30 days, not a minute more.
- `tests/e2e/home-formats.spec.ts`: 56 px between the blocks in both formats, and after the grid once the callout is gone.
- `tests/e2e/detail-layout.spec.ts`: the payment panel's place on a movie and a series at 2576, 1920 and 1280 px (28 px from the edge, level with the poster, "Gerar Pix" without scrolling on the two larger), and its own row at 1024 px; "Novo" in the carousel and the grid, gone after 30 days.

## Addendum — "Catálogo" tab (2026-12-22)

- `tests/e2e/catalog-tabs.spec.ts`: the sub-tabs move between the four pages with "Catálogo" lit in the menu; they fit beside the logo and the menu from 761 to 1920 px, and under the logo on phones, always above the page's content, with no sideways scroll.
- Updated for the shorter menu: community, design-match, viewports.

## Addendum — "Encha a sala" (2026-12-22)

- `tests/unit/seat-map.test.ts`: `previewSeats` (same proportion as the map, free seats only, a full room only when the goal closes) and `quickAmounts` (never above what is left, whole reais, no repeats).
- `tests/e2e/pay-panel.spec.ts`: seats per amount, "Outro" with a wrong and a right value, "Trocar" keeps the amount, the exact request sent, and a refused message opening its folded field.
- Updated: design-audit (missing fields, folded extras, 44 px targets), theater, detail-layout.

## Addendum — season's piece and the sub-tabs (2026-12-22)

- `tests/e2e/catalog-tabs.spec.ts`: with each of the four themes, at 360 to 1920 px, the piece next to the logo stays at least 6 px from the sub-tabs, and the menu stays on one line.

## Addendum — Início and the payment's second step (2026-12-22)

- `tests/unit/inicio.test.ts`: "Falta pouco" (every kind, order, empty with no money, never more than five), and the next live's words (São Paulo days, time left).
- `tests/integration/community.test.ts`: animes in the totals. `tests/integration/live-segments.test.ts`: `nextLive()` prefers the live on air and brings the posters' fields.
- `tests/e2e/community.spec.ts`: the big sentence says the same number as its details, which open and close; "Falta pouco" against the database, with no sideways scroll on phones (long titles stretched the page to 382 px on a 360 px phone while this was being built).
- `tests/e2e/{operations,home-formats}.spec.ts`: the next live's heading and links; 56 px between the new blocks in both formats.
- `tests/e2e/{pay-panel,design-audit}.spec.ts`: message open, hidden and shown again with its text kept; the button's width and position; the new note and its link.

## Addendum — Programação (2026-12-22)

- `tests/unit/inicio.test.ts`: `stillWaiting` (booked, watched in part, same slug in another kind, no lives) and the day words.
- `tests/e2e/programacao.spec.ts`: the parts in order, the next live's titles not repeated in the Fila, a later live with its note, no "Sem live", no sideways scroll, and the two redirects.
- `tests/integration/agenda-move-dayoff.test.ts`: days off are in the Agenda only.
- Updated for the new address and menu: community, community-catalog, operations, lights, showcase, design-audit, design-batch, design-match, film, carousel, agenda-move, appearance, premium-details.

## Addendum — the compact payment (2026-12-22)

- `tests/unit/seat-map.test.ts`: `seatBar` (raised, pending, the amount; full only at the goal).
- `tests/e2e/pay-panel.spec.ts`: a wrong amount doesn't open the window; every way of closing keeps the text; the exact request; the window whole on the screen; the phone's bar, also after a jump down the page.
- `tests/e2e/detail-layout.spec.ts`: the card at 2576, 1920, 1280 and 1200 px, beside the text at 1024 and 800, and whole above the menu at 360 and 390, with nothing past its padding.
- `tests/e2e/design-audit.spec.ts`: what is missing, 44 px targets, the lavender panel, through the window.

## Addendum — visitor data and blank posters (2026-12-23)

- `tests/integration/visitor-cache.test.ts`: with the shared memory on, a team member, a guest and a VIP get their own account and perk one after the other; a shared read that asks for the session fails with the memory on and off. All four fail on the code before this release.
- `tests/e2e/premium-feel.spec.ts`: with the images held back, every poster on screen fills its card while it loads and after, in the carousel and in the dashboard reached from "Painel". Before: "0 of 174" px in the carousel, 35 slots at 0 px in the dashboard (both screen sizes).

## Addendum — the new panel: Vida pessoal, Redes sociais, the rest of Site (2026-12-24)

- Unit: `personal`, `social`, `feeds`, `panel-site` (every admin endpoint has a place, every audit action has words, the list's filters, filling a live), `env` (`PERSONAL_DATA_KEY`).
- Integration: `personal` (ciphertext in the database, a row moved to another owner doesn't open, nobody reads another person's), `social`, `panel-site` (access held by the server, two changes at once, health, orders' search and sheet, history, giving a badge, the pause's words); every new endpoint in the authz matrix. **1,827 / 1,827.**
- Browser: `panel-areas.spec.ts`, and every new page in the accessibility, layout and CSP runs, desktop and phone. They found pages wider than a phone (screen-reader words outside their scrolling row) and a link told only by its colour; both fixed.
- CI's CSP run (production build) caught Análises asking for `eval`: Zod object schemas try `new Function` once in the browser. The constants the pages need moved to `src/lib/social/options.ts`, without Zod; a unit test keeps schema files out of client components.
- `moderation.test.ts`, "two moderators acting at once": both now hide. With one hiding and one dismissing, the result depended on which came first, and both are valid when the dismissal does.
- The outside lists are tested with recorded shapes. Agência Brasil, the FBI and Google Trends were seen answering from here; the others are only known to work once the server reads them.

## Addendum — the networks' own numbers (2026-12-24)

- `tests/integration/social-sync.test.ts`: connecting (encrypted, another person's or network's answer, half a permission, another account), each network against its documented answer shapes, a planned post going up, a renewed key, an ended one, a failure, two workers at once, the database's checks, and what was typed before becoming history.
- `tests/unit/social.test.ts`: the week, the people watching, one post on two networks, and which caption is which post; the typed fields are refused.
- `tests/e2e/panel-areas.spec.ts`: a moderator sees the numbers and nothing to type; the streamer can disconnect and set a goal.
- **Not tested with a real account:** that needs each network's app. The first connection of each one is the real test.

## Addendum — the panel's light theme (2026-12-25)

- `tests/unit/panel-theme.test.ts`: the cookie, one selector only for light, and 4.5:1 for every word colour on every surface.
- `tests/e2e/panel-theme.spec.ts`, desktop and phone: the switch, light from the server after a reload, the site and another person's panel still dark, the previews of the site, and axe's contrast rule on every page of the panel in light.
- By hand: every page of the panel photographed before and after in the dark theme, at 1440 px. The only differences are times, random test data and the switch itself.

## Addendum — the two calendars, tasks and notes (2026-12-30)

- `tests/unit/personal.test.ts`, `social.test.ts`: the daily repeat and its last day, tasks by day, what a note accepts, the post copied to Google.
- `tests/integration/personal.test.ts`: the rule sent to Google for each repeat (Google's answers are simulated).
- `tests/e2e/panel-notes.spec.ts`, desktop and phone: a daily appointment until a day, the tasks in both places, a post made and moved from the personal agenda, the personal agenda between the posts and absent for someone else, "Depois" by day, notes and lists after a reload and unreadable in the database.
- **Not tested with a real Google account:** repeating events were checked against the calendar's documented format only.

## Addendum — off air is not the queue (2026-12-31)

- `tests/integration/catalog.test.ts`: "Trazer de volta" on air, with the board full, for a watched title, and refused when the title isn't archived or changed meanwhile. `authz.test.ts`: the new endpoint.
- `tests/unit/panel-site.test.ts`: "Arquivados" only when asked for.
- `tests/e2e/dashboard.spec.ts`: off air, back, "Já pago", and the movie in the Fila of Programação.
