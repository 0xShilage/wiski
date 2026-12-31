# Wiskiflix — Phase 6 (Links page, progress block, suggestions, 20 series)

> Status: **built and tested** · 2026-10-31 · results [`test-report.md`](./test-report.md) · production packaging stays as in [Phase 5](../phase-5/README.md) (deployment is still pending).

Four changes requested on 2026-10-31:

1. A **Links** tab: a link-in-bio page with the streamer's social links. She edits it in the dashboard.
2. A **progress block** at the bottom of the home page.
3. A **Sugestões** tab, where signed-in viewers suggest titles.
4. **20 live slots for series** instead of 10.

Decisions taken with you before building:

| Question | Answer |
|---|---|
| Who suggests, who reads? | Signed-in viewers suggest. Only moderators and the streamer see the list (Admin › Sugestões) and accept or dismiss each one. Nothing is public, so nothing needs moderation. |
| 8 tabs on a 360 px phone? | Phones show **Filmes · Séries · Franquias · Cronograma · Perfil · Mais**. "Mais" opens Avaliações, Sugestões and Links. Desktop shows all eight tabs in the header. |
| What does the progress block count? | Totals for everything (movies, series, franchises), each with a per-kind split. |
| Franchises? | Stay at 10. Only series go to 20. |

## 1. What's in the box

| Area | Where | Notes |
|---|---|---|
| Data | `prisma/schema.prisma`: `SocialLink`, `Suggestion`, `SuggestionStatus`. Migrations `20261103120000_phase6_links_suggestions` and `20261103120100_phase6_constraints` (reviewed SQL) | **Live slots**: series slots now run 1–20, enforced by the slot-range CHECK and the `catalog_item_guard` trigger, which keeps its advisory lock. **Links**: https-only URL CHECK; positions 1–30, unique and deferred so a reorder commits in one go. **Suggestions**: lengths; a normalised `titleKey`; reviewer and time set exactly when decided; one waiting suggestion per viewer per title (partial unique). |
| Live limits | `src/lib/catalog/pricing.ts` `LIVE_LIMIT` = 35 / **20** / 10 (**50** movies since 2026-11-02, §9) | The dashboard's slot board and sidebar counter now read the same constant, so no copy of the limits is left in the UI. |
| Links | `src/lib/links.ts`, `src/server/links/links.ts`, `/admin/links` (streamer), `/links` (public) | **Address check**: the address is parsed with the WHATWG parser; only https is accepted, with no user name or password, no port and no IP address. A bare "twitch.tv/x" gets https:// added, and international host names are stored as punycode. **Display**: the platform name ("Twitch", "YouTube"…) comes from the host and is shown as text; no third-party logos are drawn. **Editing**: add, edit, show/hide, ↑/↓ reorder and delete; positions stay 1…n. Each change is audited with the field names only, never the values. Links open in the same tab with `rel="me noreferrer"`. |
| Progress | `src/server/catalog/progress.ts`, `src/components/live/ProgressBlock.tsx`, home page | **Watched**: titles with `watchedAt` set, including ones whose slot was later replaced. **Time**: the sum of those titles' catalog runtimes, not the measured stream time (the page says so). **Na fila**: paid movies (PAID or SCHEDULED) plus funded series and franchises (FUNDED or SCHEDULED), with or without a date. |
| Suggestions | `src/server/suggestions/suggestions.ts`, `/sugestoes`, `/admin/sugestoes` (moderators + streamer) | **Who can send**: signed in, username chosen, account active. **Limits**: 5 a day per account, 20 a day per IP, and at most 10 waiting per viewer. **Text**: title, year and note go through the plain-text sanitiser. **Same title twice**: refused while the first is still waiting. **Staff list**: shows "+N pessoas pediram" for the same title, and decisions (accept, dismiss, reopen) are compare-and-set on the status the moderator saw, then audited. **LGPD**: suggestions are in the data export and deleted on account erasure; decided ones are deleted by the worker after 12 months. |
| Navigation | `src/components/layout/{nav-items.ts,TabBar.tsx,NavLinks.tsx}`, `src/styles/layout.css` | Desktop: eight tabs, with the gap narrowed so they fit next to the logo from 761 px. Phone: "Mais" is a native `popover`, which gives light dismiss and Esc without extra script. The open menu is labelled, and the button announces "você está em Links" while you're on one of its pages. |
| API | `POST /api/v1/suggestions` (user) · `GET /api/v1/admin/suggestions`, `PATCH …/[id]` (moderator) · `GET/POST /api/v1/admin/links`, `PATCH/DELETE …/[id]`, `PUT …/order` (streamer) | All go through `route()` and are in the authz matrix. Admin routes need the second factor; the streamer-only ones answer 404 to moderators. |
| Dev seed | `scripts/seed-dev.ts` | 4 links and 2 suggestions, so the pages show something locally. |

## 2. Decisions and deviations

| # | Decision | Why |
|---|---|---|
| D1 | No public list or votes for suggestions | Your choice. It also keeps viewer text off the public site, so there's no new moderation queue. Accepting a suggestion **does not** create a catalog item: it's a note for the curation, and the moderator still adds the title in Catálogo. |
| D2 | Platform names as text, not brand icons | Third-party logos have their own usage rules; a generic chain icon and the name read just as well. |
| D3 | Links open in the same tab | Link-in-bio pages usually do. `noreferrer` keeps our URLs out of other sites' logs, and `me` lets platforms that support it verify the profile. |
| D4 | Progress time = catalog runtimes | The stream's real length isn't recorded per title. The page states what the number means. |
| D5 | `/links` and `/sugestoes` are server-rendered; the only public write is `POST /api/v1/suggestions` | Fewer endpoints. The pages read the database directly. |

## 3. How to use it

- **Links**: Dashboard › Streamer › **Links**. Add each button (name, https address, optional second line), order them with ↑/↓, and hide one without deleting it. The public page is `/links`.
- **Suggestions**: Dashboard › Operação › **Sugestões** (moderators too). The badge counts new ones. Use **Aceitar** for "we'll consider it" and **Dispensar** for "not this time"; the viewer sees "Aceita" or "Não desta vez" under *Suas sugestões*.
- **Series slots**: the Séries board now has 20 slots, and nothing else changes.

## 4. Profile pictures v2 (2026-10-31, later the same day)

Your hand-made round icons replace the 20 mascot × colour avatars: 30 at first, **40 since 2026-11-01** (§7).

| Area | Where | Notes |
|---|---|---|
| Registry | `src/lib/avatars.ts` | Keys `perfil-01` … `perfil-40`. The default (new accounts before onboarding, erased accounts) is `perfil-01`. Unknown or retired keys read from the database fall back to the default. |
| Images | `ASSETS/PROFILE_ICONS/01.png … 40.png` → `npm run avatars` (`scripts/avatars.ts`) → `public/avatars/perfil-NN-{128,256}.webp` | The originals are 1000 px and about 29 MB in total; they stay on your computer and out of git (`.gitignore`). The site uses WebP copies, about 8 KB at 128 px and 21 KB at 256 px, with metadata stripped and transparency kept. Avatars up to 64 CSS px use the 128 px file, larger ones the 256 px file. **To change an icon**, replace its PNG and run `npm run avatars`. |
| Existing accounts | migration `20261104120000_avatars_v2` (column default) + `20261104120100_avatars_v2_constraints` (reviewed SQL) | The old preset in position *n* becomes `perfil-n`, so profiles still look different from each other; anything else becomes the default. People can choose again in Perfil. |
| Picker | `src/components/account/AvatarPicker.tsx` | 40 options, 5 per row on phones and 8 from `sm` up. Each option's accessible name is "Avatar 1" … "Avatar 40". |
| Serving | `src/proxy.ts`, nginx template | `/avatars/*` skips the per-request CSP middleware like `/brand/`, and nginx caches it for a week (stable names). |
| Mascot art | `src/components/brand/Mascote.tsx` | The mascot line art stays for the site's own decoration (empty states, Links page); it is no longer tied to avatars. |

**Rights.** These icons show studio characters and photos of real actors. On 2026-10-31 the site owner confirmed they accept the copyright and image-rights risk of using them on a commercial site. If a takedown request arrives, replace that PNG and run `npm run avatars`; the key stays the same, so no migration is needed.

## 5. Dashboard images and "Adicionar texto?" (2026-10-31, night)

| Change | Where | Notes |
|---|---|---|
| Oversized uploads shrink in the browser | `src/lib/media-downscale.ts`, `MediaDrop.tsx` | **Sizes**: posters scale down to cover 1200 × 1800, backdrops 2560 × 1440, logos fit inside 1920 px. Posters and backdrops are re-encoded as JPEG 0.92, logos as PNG so they keep transparency. **Rules**: the server's checks are unchanged: 600 × 900 is the poster **minimum**, and 10 MB / 40 MP the caps. A file the browser can't decode is sent as it is. **Test**: a browser test uploads a 26 MB, 2400 × 3600 PNG. |
| Backdrop fades on the left | `src/styles/hero.css` | A mask on `.wf-hero__art` dissolves the image's left half into the page with eased stops, so there's no hard edge at any width (checked at 1432, 1920, 2560 and 3440 px). Phones are unchanged. |
| "Adicionar texto?" | `CatalogItem.posterTitle` (default on, migration `20261105120000_poster_title`), editor checkbox under the poster (movies), `HeroCarousel` | **On** (the default for every existing movie): the carousel card draws the movie's name over the poster, as before. **Off**: the card shows only the artwork, for posters with the title already printed on them; the card's accessible name still says the title. **History**: the setting is part of the content snapshot, so it reverts with the rest, and snapshots saved before it existed mean "on". Audit entries record the field name only. |

## 6. Cronograma posters, Assistidos, next seasons (2026-11-01)

| Change | Where | Notes |
|---|---|---|
| Posters on the Cronograma | `src/server/live/public.ts` (`cronograma`), Cronograma page | Each title on a live shows its poster as a small thumbnail. All the posters on the page come from one extra query. |
| **Assistidos** tab | `/assistidos` (`src/app/(site)/assistidos`), `watchedTitles()` in `src/server/catalog/read.ts` | Everything watched on stream, newest first: poster, kind, year and the day it was watched. The intro line gives the totals from the progress block. The filters (Todos · Filmes · Séries · Franquias) are plain links, so they work without JavaScript. Each card opens the title's page with its reviews. Titles whose slot was later replaced still count. |
| Navigation | `nav-items.ts`, `TabBar.tsx`, `layout.css` | **Desktop**: nine tabs, with Assistidos after Cronograma. Between 761 and 1080 px the header uses smaller labels, tighter gaps and a narrower side padding; tested at 761 to 1280 px. **Phones**: "Mais" now opens Assistidos, Avaliações, Sugestões and Links. |
| **Próximas temporadas** | `SeasonRelease` (migrations `20261106120000_season_releases` + `…_constraints`), `src/server/releases/releases.ts`, `/admin/estreias`, Cronograma side panel | **Who**: moderators and the streamer, in the new dashboard section **Estreias** (Operação). **What they enter**: the series (from the catalog, or any name), a season label ("Temporada 3"), the release day and an optional note ("Netflix · data a confirmar"). **Catalog link**: a linked catalog series shows its poster and links to its page, but only once it is public (a draft lends neither). **Window**: the Cronograma lists releases from 7 days ago onward, soonest first, up to 12, and marks past ones "Estreou". **Rules**: release days are calendar days (`DATE`, no time zone). The database checks the text lengths and the date range (2000–2100), and a trigger allows only SERIES items as links. Changes are audited with field names only. **Layout**: the panel sits beside the lives from 1100 px and below them on smaller screens. |

## 7. Links icons, one legal text, 40 profile pictures (2026-11-01, evening)

| Change | Where | Notes |
|---|---|---|
| **Icons on the Links page** | `src/components/links/PlatformIcon.tsx`, `platform-icons.generated.ts` (from `scripts/platform-icons.ts`), `platformOf()` in `src/lib/links.ts` | Each button shows the platform's icon in a round badge on the left. The platform comes from the link's **host** only (`twitch.tv`, `kick.com`, `amazon.com.br`…), never from the button's name, so a look-alike address gets the generic link icon. **Brand glyphs** (Instagram, Twitch, Discord, Steam, YouTube, Facebook, Letterboxd, Kick, TikTok, plus X, Threads, Bluesky, Spotify and WhatsApp) come from Simple Icons 16.36.0 (CC0), copied into the repo as path data by the script (the package is not a dependency). **Amazon** is no longer in Simple Icons (Amazon asked for its removal), so the wishlist gets a drawn gift box. **Cinefy** has no published glyph, so it gets a drawn clapperboard; its host is matched on `cinefy.app/.gg/.com/.com.br/.io/.tv/.me`. Any other site gets the link icon. |
| Links copy | `/links` | "Onde encontrar a Iara fora daqui." (also the page description). |
| **One legal text** | `src/content/legal/privacy.ts` (text), `src/lib/legal-text.ts` (parser), `src/components/layout/LegalDocument.tsx`, `/privacidade` | Your `ASSETS/TERMS_PRIVACY.docx` ("Política de Privacidade e Proteção de Dados", 17 sections) replaces the separate Termos de uso and Política de privacidade pages, word for word. The text is kept in a small markup (headings, lists, bold, links) and rendered as plain text nodes, so nothing in it can become HTML. Sections have stable anchors (`#secao-1`, `#secao-6-2`…) and a table of contents. **`/termos` redirects to `/privacidade` (308)**. The footer has one link, "Termos e privacidade"; "Canal de privacidade (LGPD)" points to section 1. Checkout, Perfil and Contato link to the same page. |
| Blanks in the text | `LEGAL_CONTROLLER` in `src/content/legal/privacy.ts` | Filled in: site name (Wiski) and domain (wiski.fun). **Still open** at the time: the controller, the contact e-mail and the person responsible (until set, those spots read "[a definir]" and the page says it is provisional). Filled in with the lawyer's final text on 2026-11-03 (§9.3). An e-mail value becomes a `mailto:` link. |
| Text vs. what the site does | for the lawyer (Q13) | The text was published as given. Points to check: §12 says accounts are deleted on request by e-mail, but Perfil also lets people delete their account themselves. §3.2/§4.1 mention the Google profile photo, which the site never stores (people choose a preset picture). The YouTube trailer player (loaded only after a click) and the contact form are not mentioned. |
| Checkout acceptance | unchanged | Checkout still records an acceptance for each of TERMS, PRIVACY and REFUND. When the final text is registered (Q13), the same version and hash go in as both TERMS and PRIVACY, and the API contract does not change. The refund policy (`/reembolso`) stays a separate page (its own text and version since 2026-11-03, §9.3). |
| **40 profile pictures** | `ASSETS/PROFILE_ICONS/01–40.png` → `npm run avatars`, `src/lib/avatars.ts`, `AvatarPicker` | The new set replaces the old pictures. Keys 01–30 keep their numbers, so accounts keep their number with its new picture; 31–40 are new choices. No data migration is needed (the column has no CHECK). The picker shows 8 per row from `sm` up. |

## 8. Release posters, year-only releases, "Meta total" overlay (2026-11-01, night)

| Change | Where | Notes |
|---|---|---|
| **Poster on a release** | `SeasonRelease.posterId` (migration `20261107120000_release_poster_year` + `…_constraints`), `src/server/releases/releases.ts`, Admin › Estreias | Each release can have its own 2:3 poster, uploaded through the media pipeline (the same drop zone as the catalog). It wins over the linked series' poster and also works for series that are only a name. Without one, a linked series lends its poster once it is public, as before. A trigger allows only POSTER assets; removing the poster brings the series' poster back. |
| **Only the year** | `SeasonRelease.yearOnly`, the "Só sei o ano" box in the form | The form swaps the date for "Ano previsto" (2000–2100). The Cronograma and the dashboard show "Previsão: 2027". The release is stored on 31 December of that year, so it sorts after releases with a known day in the same year and stays listed until the year is over. It reads "Estreou" from 1 January, for the usual 7 days. A CHECK keeps year-only rows on 31 December. The API takes `releaseDate` **or** `releaseYear` (both, or neither on create, is refused), and edits can switch between them. |
| **"Meta total" overlay** | widget `meta-total` (`src/server/overlay/events.ts`, `state.ts`, `src/server/goals/total.ts`), `/overlay/meta-total`, Admin › Overlays (OBS) | All the current goals added together: every movie on the Filmes board (its price; met once sponsored), plus every series and franchise (its campaign goal and what it raised, capped at the goal; without a campaign yet, the formula goal with nothing raised). Watched titles and drafts are left out. **On stream**: a big percentage, "N de M títulos garantidos", and one bar per board (Filmes, Séries, Franquias) with its own percentage and count. Like every revenue goal on stream (Q19), no amount ever leaves the server; the event schema has no money field. **Updates**: anything that refreshes "Meta" refreshes it too (payments, refunds, order changes), and so do catalog changes (publishing, replacing a title, editing a title, opening a campaign, lowering a goal). Overlay keys can now hold all five widgets (the database CHECK was widened). |


### 8.1 Overlays in OBS with more than one key (2026-11-01, late)

OBS shares one cookie jar between all its browser sources, but the overlay cookie remembered only the last key exchanged. So a source opened with an older key (without "Meta total") replaced the grant of the newer key, and `/overlay/meta-total` showed "Overlay sem acesso". Now the cookie (`src/server/overlay/keys.ts`) keeps a grant per key, up to 8 and newest first. Each stream picks a grant that lists the widget for a key that is still active, so revoking one key closes only its widgets. Cookies in the old one-key format are still read. The overlay page (`OverlayClient.tsx`) now says what is wrong instead of a generic message: "Chave inválida ou revogada", "Esta chave não inclui “Meta total”", "Sem acesso a …" (no key in the address and none in the cookie), "Sem conexão com o site; tentando de novo…" or "Muitas conexões agora". It retries on its own: after a few seconds when the site is unreachable (for example while `npm run dev` restarts), and every minute when access is refused. Before, it gave up after the first failure.

### 8.2 OBS on `npm run dev`, poster glow, reviews side by side (2026-11-01, late)

| Change | Where | Notes |
|---|---|---|
| **Overlays in OBS over http://localhost** | `overlayCookieSpec()` in `src/server/overlay/keys.ts` | OBS's built-in browser is an older Chromium that drops `__Host-` cookies on `http://localhost` (Chrome only allowed them there later). The key exchange succeeded, but OBS never kept the cookie, so every widget said "Sem acesso". Under `npm run dev` over http (NODE_ENV=development and an `http://` APP_ORIGIN), the overlay cookie is now `wf_overlay_dev`: not Secure, still HttpOnly and SameSite=Strict. Tests and production (https only, enforced by `env.ts`) keep `__Host-wf_overlay`. Checked against `next dev` over http: the exchange sets `wf_overlay_dev`, and the stream answers with the "Meta total" data. |
| Poster glow on Filmes | `.wf-rail--ring .wf-rail__track` in `hero.css` | The rail clips its contents and had 22 px of room above and below, while the active poster's glow reaches about 48 px, so it ended in a hard line. The rail now has 64 px of padding, taken back with negative margins, so the posters don't move. The transparent extra area ignores the pointer, so the text and buttons above stay clickable. |
| Reviews side by side | `.wf-reviews__list` in `reviews.css`, Avaliações page | Review lists (Avaliações, title pages, public profiles) show as many ~340 px columns as fit: three at 1280 px on Avaliações, one on phones. Cards in a row share their height, and the like/report row stays at the bottom. |

### 8.3 45 profile pictures, ordered by colour (2026-11-02)

Your new set: 21, 22 and 31 have new pictures, and 41–45 are new. `npm run avatars` rebuilt every WebP (90 files). A key is the file's number and never changes meaning, so every account keeps its number with that number's picture, and no data migration was needed. The picker no longer follows the file numbers: it shows `AVATAR_COLOR_ORDER` (`src/lib/avatars.ts`), grouped by background colour — white, light grey, beige, yellow, green, blue, purple, pink, red, brown, black — with lighter pictures first in each group. Nine per row from `sm` up (five rows) and five per row on phones. A unit test checks that the order lists every key exactly once, so **a new picture must be added to that list** as well as to `ASSETS/PROFILE_ICONS`.

## 9. Manual movie price, "Já pago", 50 movies, home page grid and Twitch (2026-11-02)

Migrations `20261108120000_manual_price_orders` (generated) and `20261108120100_manual_price_orders_constraints` (reviewed SQL). Run `npx prisma generate` and `npm run db:migrate`, then restart the dev server and the worker.

| Area | Where | Notes |
|---|---|---|
| 50 live movies | `LIVE_LIMIT.MOVIE`, `itemFieldsInput.slot`, reviewed SQL | The slot-range CHECK (movies 1–50) and the `catalog_item_guard` live-count trigger change together. The trigger keeps its advisory lock and its READ COMMITTED check. Series stay at 20, franchises at 10. |
| Manual movie price | `CatalogItem.manualPriceCents`, editor field "Preço manual (R$)" | **What it does**: replaces the runtime formula (base band + extra minutes), so it becomes the movie's base price. Add-ons, the moderator/VIP discount, vouchers and queue jumps still apply on top. Empty means automatic. **Range**: R$ 5 to R$ 2.000 (CHECK `ci_manual_price`, movies only). **Who**: only the streamer can change it. A moderator's save may resend the same value, and a moderator's revert keeps the current price. It is a snapshot field, so revisions and reverts carry it, and its change is audited by field name. **Where it shows**: the checkout quote and charge (`priceMovie` `baseOverrideCents`), public pages (the price line drops the per-minute explanation), the dashboard and the "Meta total" overlay. Pending Pix orders keep the amount they were created with. |
| "Já pago" | `src/server/checkout/admin.ts` `registerManualPayment` / `undoManualPayment`, `POST/GET /api/v1/admin/orders/manual`, `POST /api/v1/admin/orders/[id]/undo`, Admin › Pedidos | **Purpose**: the streamer registers money received outside the site (a Pix to her own key, a deal made on stream). **Effect**: the title enters the queue like a site sale, in one compare-and-set transaction. A movie goes ACTIVE → SPONSORED with a PAID order. A series or franchise gets a PAID contribution added to its campaign, which turns FUNDED when nothing is left or held. **Amounts**: the default is the movie's checkout price or what is left in the campaign. Any amount can be typed: up to R$ 10.000 for a movie, or up to what the campaign has free. Manual contributions may be under R$ 5 or not whole reais (relaxed `ord_contribution_fields` for `source = MANUAL` only). **What it never does**: create a `Payment` row, call Mercado Pago, send an e-mail, alert on stream or produce an order link. **Optional fields**: a public name and a stream message, both approved as typed. **Safety**: idempotent per form submit (409 `ALREADY_REGISTERED`). Streamer only, with Google step-up; audited as `order.manual` (amount and flags only, never the name). **Undo**: "Desfazer registro" cancels a manual order before it is watched. The movie returns to the catalogue, or the contribution leaves the campaign (a FUNDED campaign opens again). Site payments still go through the refund flow. CHECK `ord_manual`: a manual order is never pending and never keeps an IP key. |
| Home: "Filmes disponíveis" | `src/components/catalog/MovieGrid.tsx` | Just below the carousel: every movie that can be sponsored now (ACTIVE), with poster, year · runtime and price. Movies with a Pix in progress show "Reservado". Sponsored and watched movies leave the grid. |
| Home: "Ao vivo agora" | `src/components/live/TwitchLive.tsx`, `src/lib/twitch.ts`, `liveNow()` | **When it shows**: below "Nosso progresso", while a session is LIVE in Cronograma ("Começar live" → "Encerrar"). **Loading**: like the trailers, the Twitch player (`player.twitch.tv`, `parent` = the host of `APP_ORIGIN`, muted) is created only after "Assistir aqui", so opening the home page sends nothing to Twitch. There is also an "Abrir na Twitch" link. **Headers**: CSP `frame-src` and the nginx Permissions-Policy (autoplay, fullscreen) add `https://player.twitch.tv`. |

### 9.1 "Já pago" in the editor, ring-style goal overlays (2026-11-02, night)

- **"Já pago" in the catalog editor** (streamer only). The "No ar" panel of a movie, series or franchise has a "Já pago" button when it can still be registered: a free movie (not reserved, not sponsored), or a campaign that is open or paused and has room. The button opens an amount field (prefilled with the movie's price or what the campaign still needs) and an optional public name. It uses the same `POST /api/v1/admin/orders/manual` as Pedidos, so the rules are the same: step-up, idempotency, audit and "Desfazer registro" in Pedidos.
- **Goal overlays (`/overlay/meta`, `/overlay/meta-total`)**: a ring gauge drawn in-house in `src/components/overlay/GoalRing.tsx`. The style takes after a reference image; no artwork was copied from it.
  - **Ring**: a glowing lavender-to-pink ring around a dark disc with an icon. The icon follows the goal: a heart for sponsorship count, a clock for minutes watched, a sparkle for revenue or the total. The ring also has a bright knob at the end of the arc, twinkling sparkles and a small particle pop when the percentage changes.
  - **Labels**: pill-shaped, shown beside the ring. "Meta batida!" appears at 100 %.
  - **"Meta total"**: one small ring per board (film, TV, stack icons).
  - **CSP**: everything is SVG presentation attributes plus CSS in `ops.css`, so it stays CSP-clean (no inline styles, no `<style>`).
  - **Motion**: off under `prefers-reduced-motion`.
  - **Money**: revenue goals still show only the percentage.

### 9.2 Deploy helpers (2026-11-02, night)

- `worker --publish-legal` (`src/server/legal/publish.ts`): registers the one legal text (`src/content/legal/privacy.ts`, version `LEGAL_UPDATED`, SHA-256 of the exact text) as the current TERMS and PRIVACY document (and, since 2026-11-03, the refund terms as REFUND, §9.3), which opens checkout in production. Idempotent; the same version with a different text is refused (bump `LEGAL_UPDATED`); audited as `legal.publish`.
- `scripts/ops/compose.sh`: `docker compose` for the running release (reads the image digests from `releases/current.env`), for logs, `psql` and one-off commands. The phase-5 deploy guide uses it.
- CI drift check (2026-11-02): the deferred `UNIQUE (position)` on `SocialLink` is visible to Prisma, which cannot express `DEFERRABLE`, so `migrate diff --from-migrations --to-schema` reported a missing index. Migration `20261109120100_link_position_exclusion_constraints` (reviewed SQL) enforces the same rule as a deferred `EXCLUDE USING btree (position WITH =)`, like `ci_live_slot_unique`; a clash now raises SQLSTATE 23P01, which the links service maps to the same 409.
- Worker healthcheck (2026-11-02): Docker Compose's `up --wait` (used by `deploy.sh`, `rollback.sh`, `restore.sh` and the CI smoke test) now refuses a service whose healthcheck is disabled, which failed the first release build. The worker touches `/tmp/wf-worker-alive` after every job round (at most every 10 s) and its healthcheck passes while that file is less than 3 minutes old. `tests/unit/compose-prod.test.ts` requires a healthcheck on every long-running service.
- nginx tmpfs ownership (2026-11-02): the nginx master runs as root without `CAP_DAC_OVERRIDE`, so it cannot write into directories owned by uid 101. `conf.d`, `/var/run/nginx` and `/var/cache/nginx` are now root-owned tmpfs (0755); the master creates the temp directories and hands them to the `nginx` user (CHOWN). The CI smoke test prints the containers and their last log lines when it fails.
- Backups in compose mode (2026-11-02): `backup.sh` and `restore.sh` read the dump's table of contents with the `pg_restore` inside the postgres container (Postgres 17), not the host's (older, or not installed on the server: "unsupported version in file header"). Both take the image digests from the running release record (`releases/`) when the caller did not export them, so the nightly timer and a manual restore drill work after the first deploy.

### 9.3 Final legal texts (2026-11-03)

| What | Where | Notes |
|---|---|---|
| Privacy text, final | `src/content/legal/privacy.ts` | The lawyer's updated `TERMS_PRIVACY.docx`: controller **Strategol Security**, channel `strategol-security@pm.me` (a `mailto:` link), site Wiski / wiski.fun. The separate "Responsável pelo tratamento" line is gone (the controller answers on the channel), so `LEGAL_CONTROLLER` has no `dpo` key and no "[a definir]" or provisional notice is left. One wording fix from the docx ("são processadas pelo Mercado Pago"). The docx is still dated 1 Nov, so `LEGAL_UPDATED` stays `2026-11-01`; nothing was registered in production with that version yet. |
| Refund terms | `src/content/legal/refund.ts`, `/reembolso` | `TERMOS_REEMBOLSO.pdf` ("Termo de Reembolso, Estorno e Restituição de Contribuições Financeiras", 17 sections), word for word in the same markup, rendered by the same `LegalDocument` (`doc="refund"`), with its own table of contents and anchors. `REFUND_UPDATED` = `2026-11-03`. The e-mail is the shared `{email}` value. The signature footer is shown only under the privacy text (the refund terms carry their own closing block). The old placeholder page is removed. |
| Registration | `src/server/legal/publish.ts` | `worker --publish-legal` registers TERMS + PRIVACY with `LEGAL_UPDATED` and the privacy text's SHA-256, and REFUND with `REFUND_UPDATED` and the refund text's SHA-256. Audit `legal.publish` metadata: `{ version, refundVersion, types }`. A changed text needs its own date bumped. |
| Checkout wording | `src/components/checkout/BuyerFields.tsx` | The refund link reads "Termo de reembolso", and "(reembolso só nos casos previstos no termo)" replaces "(pagamentos não são reembolsáveis)", which the new terms contradict. |

### 9.4 Sponsor messages without prior approval (2026-11-03)

| What | Where | Notes |
|---|---|---|
| Shown at once | `src/server/checkout/orders.ts` | A new order's message is created **APPROVED**, so it shows on the "Agora" overlay when the movie plays without a moderator approving it first. It is still the same sanitised text (140 characters, text nodes only, `overlayEventSchema`). The guest **display name** is unchanged: it still waits for approval (Q10). |
| Hide / show again | `reviewTexts` in `src/server/checkout/admin.ts`, Admin › Pedidos | Moderators can hide a message at any time ("Ocultar mensagem" → REJECTED) and show it again ("Mostrar de novo"), as a compare-and-set on the status they saw; the overlays refresh and each change is audited (`order.texts`, the decision only, never the text). Orders created before this change keep "Aprovar mensagem". The buyer's order page says "(ocultada pela moderação)". |
| Checkout copy | `src/components/checkout/BuyerFields.tsx` | "Aparece na live quando o filme passar. A moderação pode ocultar mensagens ofensivas." |

### 9.5 Faster payment confirmation (2026-11-03)

`payment.reconcile` (`src/server/payments/jobs.ts`, `src/worker/main.ts`) now runs every **15 s** in every environment (it was 2 min in production, 20 s in development). A Pix that can still be paid (younger than its 31-minute expiry plus the 4-minute grace) is re-read from Mercado Pago when it was not synced in the last 15 s, so "Pago" reaches the order page within about 15 s even when Mercado Pago's webhook is late or missing. Open payments that are older, or in process / in mediation, keep the 2-minute pace. Cost: one `GET /v1/payments/{id}` per open order every 15 s, at most 50 per round. The webhook stays the fast path, and the order page still updates over SSE as soon as the worker syncs.

### 9.6 Links photo, room above "Nosso progresso" (2026-11-03)

- **Links page picture**: the mascot at the top of `/links` is replaced by Iara's photo, `ASSETS/LINKS_ICON.png` (400 × 400, round, with its own lavender glow). `npm run links-photo` (`scripts/links-photo.ts`) turns it into `public/brand/links-iara-256.webp` (metadata stripped, alpha kept), served from the static `/brand/` location and shown at 120 CSS px through `@/components/Img` with the alt text "Foto da Iara". The circle frame, padding and glow of `.wf-links__avatar` are gone, since the image carries its own.
- **Home spacing**: `.wf-movie-grid` ends with 23 px of padding (was 8 px), so "Nosso progresso" (or "Próximos na live") starts 15 px further below the last row of "Filmes disponíveis".

### 9.7 "Já pago" on a draft series or franchise (2026-11-03)

Until now "Já pago" for a series or franchise appeared only once its campaign was open ("No ar" panel, or Pedidos). A **draft** series or franchise now has it too, next to "Abrir campanha" (streamer only):

- The amount is prefilled with the goal the campaign would open with: the goal typed in the panel, otherwise the formula (seasons × the season price, or the sum of the franchise's films).
- "Abrir e registrar como pago" first opens the campaign (the same `POST /api/v1/admin/campaigns/[id]/open`, with the panel's goal and deadline), then registers the payment (the same `POST /api/v1/admin/orders/manual`). Paying the whole goal leaves it **Meta atingida** and in the queue; a smaller amount leaves the campaign open with that amount raised.
- The two existing endpoints keep their rules: Google step-up, idempotency key, audit, compare-and-set on the campaign's remaining amount, and "Desfazer registro" in Pedidos. If the campaign opens but the payment is refused, the editor shows the now-open campaign, whose own "Já pago" can retry.
- No server code changed.

### 9.8 Search on "Assistidos" (2026-11-03)

- **Search bar**: `/assistidos` has a search box ("Buscar…") above the kind filter: a light field inside a raised purple pill with a magnifier button on the right (styled after a reference the operator chose; drawn in CSS, `IconSearch` in `src/components/ui/icons.tsx`). It is a plain GET form (`?q=…`, with `tipo` kept), so it works without JavaScript and stays CSP-clean.
- **Matching**: `src/lib/search.ts`, used by `watchedTitles()` in `src/server/catalog/read.ts`.
  - Every word must appear in the title or the original title, ignoring case and accents: "cronicas bosque" finds "Crônicas do Bosque".
  - The whole watched history is searched (up to 2,000 titles), newest first, and up to 120 results are shown.
  - The query is capped at 60 characters and 8 words.
- **Page**: the result count ("3 resultados para “…”") is announced as a status. The kind links keep the search. "Limpar" clears it, and an empty result offers to "limpe a busca".

## 10. Subathon timer (2026-11-03)

A countdown that every contribution extends. The site keeps the timer (one source of truth), StreamElements feeds it from the stream, and an OBS widget shows it in the site's look.

### 10.1 What it does

| What | Where | Notes |
|---|---|---|
| **Timer** | `src/server/subathon/timer.ts`, tables `Subathon` + `SubathonEntry` (migration `20261110120000_subathon`, reviewed SQL `…_subathon_constraints`) | One subathon open at a time (`openSlot`, unique). States READY → RUNNING ⇄ PAUSED → ENDED. The clock is in one place: `endsAt` while running, `remainingSeconds` otherwise, so the widget counts down by itself and nothing ticks on the server. A worker job ends a running timer that reached zero (end time = the moment it hit zero). Status changes and setting changes are compare-and-sets on the version the streamer saw, and are audited (`subathon.create/update/status/adjust`). |
| **Value → time** | `src/lib/subathon.ts` | Everything is valued in R$ and converted with one rule: `secondsPerReal` seconds per R$ 1, **60 by default (R$ 1 = 1 minute)**. Stream events get an R$ value set by the streamer: 100 bits (default R$ 5), sub Tier 1/2/3 (R$ 10/20/50), Prime (R$ 10). Tips in US$ or € use two editable rates (US$ 1 = R$ 5,50, € 1 = R$ 6,00 by default); other currencies don't count. Optional cap (hours): time above it isn't added. Each source can be switched off. |
| **Ledger** | `SubathonEntry`, `applyEntry()` | Every change of time is one ledger row with a unique `externalId` per subathon (`order:<id>`, `refund:<id>`, `se:<activity id>`, `manual:<key>`), written in the same transaction as the clock. A repeated source (a re-delivered StreamElements event, the credit job running twice) is a no-op. The row keeps what was asked and what was applied (limited by the cap above, by zero below). Database CHECKs: one clock, ranges (≤ 90 days, 1–3600 s per R$), signs (a refund never adds time). |
| **Site payments** | `src/server/subathon/credits.ts`, worker job `subathon` (every 5 s) | Every order paid while a subathon is open — movie sponsorships, contributions, "Já pago" — adds its total. An order that later leaves the paid states (refunded, charged back, "Desfazer registro") takes back exactly the time it added. The job only reads orders; it never changes one. |
| **StreamElements** | `src/server/subathon/streamelements.ts`, `se-activity.ts` | The worker keeps one WebSocket to StreamElements' Astro gateway (`wss://astro.streamelements.com`), authenticated with the channel's JWT (`STREAMELEMENTS_JWT`, only in `app.env`), subscribed to `channel.activities` (room = the token's channel). **Tips, bits, new subs, resubs, Prime subs and gift subs** add time as they happen; OBS doesn't need to be open. Dashboard test alerts (`isMock`) don't count. Reconnects with StreamElements' reconnect token, or with back-off. Its state (connected / off / error, last event) is shown in Admin › Subathon. The token is never logged or sent to the browser, and the bundle check knows it. |
| **Gift subs** | `GiftLedger` | A community gift ("sub bomb") arrives as one purchase event with the count plus one event per recipient. Each gift is counted once whichever order they arrive in: a purchase of N after k recipients adds N − k, and the remaining recipients are skipped. |
| **OBS widget** | `/overlay/subathon`, `src/components/overlay/SubathonTimer.tsx` | A new widget in Admin › Overlays ("Subathon (timer)"), opened with an overlay key like the others. It shows the title, the clock in the display face with the lavender glow, a state ("Começa em breve", "Pausado", "Fim do subathon!") and a "+5:00 · Sub de …" pop for each contribution (above the clock; the widget sits at the bottom-left of the source, like the others). It counts down from `endsAt` with the server's clock, so a wrong clock on the streaming PC doesn't shift it. Text nodes only; the payload is sanitised and checked against `overlayEventSchema`. |
| **Dashboard** | `/admin/subathon` (streamer only) | Create (name, starting time, R$ rule, cap, event values, what counts), start / pause / resume / end, +5/+10/+30 min or any amount added or removed by hand, the StreamElements status, and the log of everything that entered the timer. |

### 10.2 Setting it up in production

1. **StreamElements token**: StreamElements dashboard → your avatar → **Account** → **Channels** → **Show secrets** → copy the **JWT Token** of the Twitch channel. On the server, add one line to `/etc/wiskiflix/app.env`: `STREAMELEMENTS_JWT=<token>`. Then deploy (or `scripts/ops/compose.sh up -d worker`) so the worker reads it. Admin › Subathon should say **Conectado**. Treat the token like a password: it gives access to the StreamElements account; if it leaks, regenerate it there.
2. **OBS**: Admin › Overlays → new key with **Subathon (timer)** → copy the address into an OBS browser source (about 640 × 360, transparent).
3. **Create the subathon** in Admin › Subathon; contributions already add time while it is READY; press **Iniciar timer** when the live starts.

### 10.3 Chat commands (2026-11-04)

`!pausar`, `!retomar` (moderators) and `!tempo` (everyone) in the StreamElements chatbot, built with StreamElements' `customapi` variable: the command's response is `$(customapi https://wiski.fun/api/v1/subathon/command?a=pausar&k=<key>)`, StreamElements fetches it (GET, no headers) and posts the answer in chat ("⏸️ Timer pausado: faltam 03:12:44.").

| What | Where | Notes |
|---|---|---|
| Key | Admin › Subathon → "Comandos no chat" → **Criar comandos** (`POST/DELETE /api/v1/admin/subathon/command-key`, streamer) | `wfc_` + 256 bits, shown **once** together with the three ready responses to paste into StreamElements (Chatbot → Commands → Custom commands); only its SHA-256 is stored (AppSetting `subathon.commandKey`). **Trocar chave** replaces it (the old commands stop working), **Desligar** removes it. Audited (`subathon.command-key`). |
| Endpoint | `GET /api/v1/subathon/command?a=&k=`, `src/server/subathon/command.ts` | `a` = `pausar`/`pause`, `retomar`/`resume`, `tempo`/`status`; strict query; 30 requests/min per IP. The key is compared in constant time; a wrong, revoked or malformed key is 401 (one answer for all). Answers are one line of plain text (StreamElements keeps 400 bytes). Pausing what isn't running, or resuming what isn't paused, answers politely and changes nothing. Changes go through the same `changeStatus` (compare-and-set) and are audited with `via: "command"` and no actor. |
| Who may use it | the command's **user level** in StreamElements | Moderator for `!pausar` / `!retomar`, Everyone for `!tempo`. The site can't see who typed the command; StreamElements checks that. |
| Logs | nginx logs `$uri` (no query string), the app logs the path only | the key never lands in a log on our side. |

### 10.4 Limits

- Events that happen while the worker is disconnected from StreamElements aren't replayed (Astro has no backlog). The dashboard shows the outage; add the time by hand.
- StreamElements doesn't publish every activity field for Astro, so the parser reads them defensively; the worker logs the field names (never the values) of the first activities so the parsing can be checked after the first live.


## 11. Roleta, the daily wheel of fortune (2026-11-04)

A new public tab, **Roleta** (`/roleta`; on phones under "Mais"), and **Admin › Roleta** for moderators and the streamer.

### 11.1 Rules

- A signed-in viewer with a username has **5 spins per period**. A period starts every day at **17:00 BRT**; unused spins don't carry over (`src/lib/roleta.ts`: `roletaPeriod`, `nextRoletaReset`). Suspended accounts can't spin; signed-out visitors see the wheel, the odds and a sign-in link.
- The **server draws every spin** with `crypto.randomInt` over 15 000 values (the least common multiple of the odds), so the odds are exact: **Cupom de 30 %** 1 in 150, **Filme grátis** 1 in 500, **Dois filmes grátis** 1 in 1 000, **VIP na Twitch** 1 in 2 500, **Nada** the rest (98,99 %). The page only animates the wheel to the slice the server named. The wheel has nine equal slices (four prizes, five "Nada"); the page shows the real odds in a table and says the slices are the same size only for the look.
- The limit holds under parallel requests: each spin takes the next `n` (1 … 5) of its period, `(userId, period, n)` is unique and `n` is CHECKed to 1 … 5.

### 11.2 Prizes

- **Cupom de 30 %**: a personal voucher is created in the same transaction (`ROLETA-XXXXXXXX`, 30 % on one movie, one use, valid 30 days). The winner sees the code under "Seus prêmios" right away; it also appears in Admin › Cupons.
- **Filme grátis / Dois filmes grátis / VIP na Twitch**: given by hand. The winner types their Twitch login on the prize; Admin › Roleta lists it under "Para entregar". Staff create the "Já pago" order(s) for the movie(s) the viewer picks, or `/vip <login>` in the Twitch chat, then **Marcar como entregue** (compare-and-set on the status they saw; "Desfazer entrega" puts it back).
- The streamer can **cancel** a prize (duplicate accounts, abuse); a cancelled coupon's voucher is switched off. Nothing comes back from "Cancelado".
- Admin › Roleta never lists "Nada" spins. It shows today's spins and prizes, and (streamer) the switch **"Roleta aberta para o público"** (`AppSetting roleta.open`, default on, audited).

### 11.3 Data, audit and LGPD

- `RoletaSpin` (migrations `20261111120000_roleta`, `20261111120100_roleta_constraints`): the reviewed CHECKs tie each prize to its slice, give every prize (and only prizes) a delivery state, link coupons (and only coupons) to their voucher, and accept only valid Twitch logins on hand-delivered prizes.
- Audited: `roleta.win` (the prize only, never the coupon code), `roleta.status` (prize, from, to), `settings.update` for the switch. "Nada" spins aren't audited and the worker deletes them after 30 days; prizes stay.
- The data export lists the viewer's spins (with coupon codes); erasing the account deletes them and switches off their coupons.

### 11.4 Notes

- One account per person is the only anti-farming rule (prizes from duplicate accounts can be cancelled). If farming shows up, a minimum account age or a phone check are the next steps.
- Prize draws open to the public can fall under Brazil's rules on promotional distribution of prizes (Lei 5.768/1971); check with the lawyer before announcing the Roleta widely.

## 12. Badges, ranking, queue card, catalog filters and analytics (2026-11-04)

### 12.1 Privacy rule (badges and ranking)

Only facts already public under the viewer's username count: **movie sponsorships and campaign contributions that show the sponsor's name** (anonymous ones never), **visible reviews** and the **likes** they received. Orders count only while paid (refunded, cancelled or unpaid ones don't). **Amounts never appear.** Each viewer has a switch on /perfil — "Mostrar minhas conquistas no perfil público e no ranking" (`User.showAchievements`, default on, audited as `user.achievements.visibility`, included in the data export). Turned off, the badges stay visible to the viewer on /perfil only and they leave the ranking.

### 12.2 Badges

Thirteen badges in `src/lib/achievements.ts` (pure rules; the server only counts): Primeiro patrocínio / Patrocinador / Mecenas / Lenda da fila (1, 5, 10, 25 named sponsorships), Apoiador / Produtor (1, 5 named contributions), Primeira crítica / Crítico / Crítico de cinema (1, 10, 25 visible reviews), Boa de papo / Voz da galera (10, 50 likes received), Veterano (a year of account) and VIP. The public profile shows the earned ones; /perfil shows all thirteen with what's missing ("3 de 5").

### 12.3 Ranking (`/ranking`)

Three boards: **Patrocinadores** (named movie sponsorships) and **Críticos** (visible reviews), each for "Este mês" (the São Paulo calendar month) or "Desde sempre", and **Mais curtidos** (likes received, all time). Top 10, ties share a place (1, 2, 2, 4). Only active accounts with a username that didn't turn the ranking off; the streamer isn't ranked. Linked from the footer, the home progress block and the profiles (the header already holds ten tabs).

### 12.4 "Na fila" on a title page

A paid movie or funded series/franchise shows where it stands (`src/server/live/position.ts`, read-only): **waiting for a date** — its place in the queue (same order as Admin › Agenda: "Topo da fila", "Prioridade", then by payment) and a countdown to the next planned live; **booked on a live** — its place among that live's titles still to play and a rough start time (the live's start, or now once it's on, plus the runtimes before it), with a countdown; **on screen** — "Passando agora na live". Only facts the public Cronograma already shows.

### 12.5 Catalog filters and sort

"Filmes disponíveis" (home) and the campaign grids of Séries and Franquias get a search (title, original title, direction, cast; accents ignored), a genre, a duration (movies: até 1h30, 1h30–2h, mais de 2h) and an order (movies: price, length, year, A–Z; campaigns: closest to the goal, deadline, year, A–Z). The catalog is small (≤ 50 / 20 / 10), so the browser filters what the page already has; the choice is kept in the address (`?q=&genero=&duracao=&ordem=`), so a filtered list can be shared. Pure rules in `src/lib/catalog/filter.ts`.

### 12.6 Admin › Análise (streamer only)

`/admin/analise` with 7 / 30 / 90 days or 12 months: **revenue** (paid orders that weren't refunded, by payment day in São Paulo; split Pix vs "Já pago"; vs the previous period of the same length), paid orders, average ticket, **Pix paid / started** (checkout orders created in the period that got paid), refunds, new accounts, reviews, suggestions; a **revenue chart** by day, week or month; the **titles that raised the most**; the **Roleta** (spins, players, prizes by type, coupons used); the **latest subathons**. Read-only queries (`src/server/admin/analytics.ts`); no API route (the page renders on the server). Charts are SVG with presentation attributes only (the CSP has no `'unsafe-inline'`): one validated hue (`#9d7cf0` on the panel surface — lightness, chroma and contrast checked), 24 px columns with 4 px rounded tops, hairline grid, a hover/keyboard tooltip drawn inside the SVG, and a table view.

## 13. Sponsor names without approval, "Liberar pedidos" (2026-11-04)

Guest sponsor names go live with the order, like messages since 2026-11-03; Pedidos › "Nomes e mensagens" hides or shows either one again (compare-and-set, audited). Migration `20261113120000_texts_no_approval` showed the texts still waiting. Pessoas › **Liberar pedidos** (streamer) clears one account's checkout counters — the hourly caps per account, buyer and the IPs of its recent orders (at most 5), and the coupon cool-down — without changing any limit or cancelling any order; unpaid-order caps are reported back (`src/server/ratelimit/reset.ts`, audited as `user.unthrottle`).

## 14. Series by episode, franchises by film, custom events on a live (2026-11-04)

A live no longer carries a funded series or franchise as one block. `LiveSegment` (`src/server/live/segments.ts`) is a **part** — a season and an episode range of a series ("T1 · E1–E3") or one film of a franchise by position ("Filme 2: O Retorno") — or a custom **event** with a title ("Jogando com os Viewers"), a length and an optional public note.

- **Booking.** Admin › Agenda: a funded campaign in the queue gets "Agendar episódios" / "Agendar filme" with a session picker; the form proposes the episode after the last one booked (or the next film) and a length (episodes × the series' runtime per episode, or the film's runtime), all editable. Every session gets "Adicionar evento". Minutes count against the session's capacity with the same conditional update as a movie. "No começo da live" puts a segment before everything else on that live; otherwise segments follow the queue order by when they were added.
- **The campaign stays in the queue** (status FUNDED) with what was watched and what is booked, until a part is marked **"Concluído · fim da série/franquia"** during a live: that is when the campaign is WATCHED, the title WATCHED and its reviews open (`completeInTx`, the same path as a movie). Plain "Concluído" marks only that part. "Marcar como assistido" in the catalog also finishes it and drops parts still booked.
- **On a live.** "Agora assistindo" works on parts and events (one thing on screen per session — `live_segment_one_playing`; a movie taking over puts the segment back and vice versa). Ending a live: the segment on screen counts as shown, the ones that never came up are SKIPPED (a series part is simply booked again); cancelling a session skips them all.
- **Public.** "Próximos na live" and Cronograma list parts ("Série · T1 · E1–E3") and events (no title page, a star instead of a poster, "Na live"); the title page card shows the next part booked or the one on screen; the "Agora" and "Fila" overlays show them.
- **API.** Same endpoint, `POST /api/v1/admin/schedule`: `action: 'part' | 'event'`, and `target.kind: 'SEGMENT'` for `remove`, `now` and `complete` (`finish: true` = the last part). Audited as `segment.add/remove/now/complete`. Reviewed SQL: `20261114120100_live_segments_constraints` (part ⇔ campaign, episode range or film, lengths, done ⇔ doneAt).
- Whole-campaign booking still works for anything booked that way before (the dashboard no longer offers it for new bookings).

## 15. Overlays that keep working (2026-11-05)

"Novo patrocínio", "Agora assistindo" and "Próximos da fila" sometimes froze or stayed empty in OBS. Causes found and fixed:

1. **The page gave up after one failed reconnect.** Once a stream had opened, the page left reconnecting to the browser's EventSource, which gives up for good on any non-200 answer — a deploy's 502, a 429, an expired cookie. The overlay then showed its last state (or nothing) until OBS reloaded the source. Now the page always reconnects itself with a backoff (1 s, then up to 30 s), and a watchdog reconnects when the server's ping (every 20 s, now a visible `ping` event with the server time) stops for 50 s — a connection that died without closing.
2. **Stream slots leaked on every deploy.** The per-IP stream cap was a counter (+1 on connect, −1 on close). A restarting app never ran the −1, and every reconnect pushed the key's expiry forward, so after a deploy or two OBS sat at the cap and sources were refused ("busy"). Slots are now leases in a Redis sorted set, renewed by each heartbeat and dropped 60 s after the last one (`acquireStreamSlot`, also used by the order and campaign pages).
3. **Too few slots for an OBS with several scenes.** Every browser source is a stream; the cap was 8 per IP. Now 40 for overlays (key-gated), and the key exchange / stream rate limits fit 20–40 sources loading at once (60 and 240 per minute per IP).
4. **Alerts lost in a reconnect gap.** "Novo patrocínio" has no state to resync, so an alert published while the source was reconnecting never showed. Alerts now carry an id and the server time and are kept for 5 minutes (`wf:overlay:patrocinio:recent`, 20 at most); a reconnecting page sends `since` (the server time of the last thing it received) and gets the missed ones, each shown once.
5. **The alert never left with animations off.** With Windows animations off (reduced motion) the CSS animation is disabled and the alert stayed on screen forever; a timer now removes it after 8.5 s either way.
6. **The 12 h overlay cookie.** A source open longer than 12 hours lost access. The page keeps the key from its address in memory and signs in again on a 401.

## 16. "Agora assistindo" and "Próximos da fila" pop in; !agora and !fila (2026-11-06)

The two overlays no longer stay on screen. Each **shows for two minutes** when what it shows changes (a title starts playing, the queue changes, or the OBS source loads), then fades out. A reconnect with the same content doesn't bring it back.

Two **StreamElements chat commands** bring them back for two minutes and answer in chat — titles only, never a sponsor's name or message:

| Command | Response in StreamElements | Answer in chat |
|---|---|---|
| `!agora` | `$(customapi https://wiski.fun/api/v1/subathon/command?a=agora&k=<key>)` | 🎬 Agora na live: … / Nada passando agora na live. |
| `!fila` | `$(customapi https://wiski.fun/api/v1/subathon/command?a=fila&k=<key>)` | 📋 Próximos na live: 1. … · 2. … · 3. … / A fila está vazia por enquanto. |

Same endpoint and key as `!pausar`/`!retomar`/`!tempo` (Admin › Subathon › Comandos no chat lists all five when a key is created); they work with or without a subathon. Suggested StreamElements settings: everyone, 30-second cooldown. The command sets `wf:overlay:show:<widget>` in Redis for two minutes and publishes a `show` event; a source that connects meanwhile is shown for the time left (`pendingShow`). Code: `src/server/overlay/show.ts`, `OverlayClient` (`popIn`), `.wf-overlay__box.is-away`.

## 17. Moderators get almost every streamer permission (2026-11-08)

Requested by the streamer: the moderation team runs the channel day to day. Every admin endpoint that was `access: 'streamer'` is now `access: 'moderator'`, **except two**, which stay with the streamer:

- **Refunds** (`POST /api/v1/admin/orders/[id]/refund`): money leaving the Mercado Pago account.
- **Role changes** (`POST /api/v1/admin/users/[id]/role`): who is a moderator. Without this, a moderator could promote anyone or remove the others.

The streamer's own account stays protected (cannot be suspended, edited or erased from the dashboard), and a moderator must still be demoted before being suspended.

What moderators can do now: every dashboard section (Análise, Overlays, Metas, Subathon and chat commands, Media kit, Links, Contato, Cupons, Auditoria, Configurações), "Já pago" and its undo, accepting a NEEDS_ATTENTION order, opening campaigns / extending deadlines / lowering goals, the manual movie price, cancelling a planned session, VIP, "Liberar pedidos", suspensions of any length or until lifted (and lifting them), REMOVE on a review, cancelling a Roleta prize, and seeing contact e-mails and the MP payment id.

The step-up rules apply to the action, not the role: every route that had `stepUp: true` keeps it, so a moderator also confirms with a recent Google login (10 min) for money actions, overlay keys, coupons, settings, VIP, and suspensions longer than 7 days or without a date. The second factor (authenticator or passkey) is required as before. Every action stays audited with the actor.

The sidebar shows the former "Streamer" group as "Canal" to everyone on staff; the "Reembolsar" and "Tornar moderação / Tirar da moderação" buttons are shown to the streamer only.

## 18. Operations batch: 50 series, agenda order and clearing, event posters, "Desmarcar assistido", !proximo (2026-11-09)

- **50 live series** (was 20): `LIVE_LIMIT.SERIES`, the slot range CHECK and the live-count trigger change together (`20261115120100_agenda_order_event_poster_constraints`).
- **"Desmarcar assistido"** (Catálogo › title › No ar): `POST /api/v1/admin/catalog/items/[id]/unwatched` `{expectedVersion}` → `unmarkWatched` (catalog/service.ts) → `uncompleteInTx` (schedule.ts). A sponsored movie goes back to SPONSORED and its order from COMPLETED back to PAID (off any session, so it is in the queue again); a watched series/franchise goes back to FUNDED and its campaign to FUNDED; a movie watched without an order goes back to ACTIVE. The latest WatchEvent is deleted (reviews already written stay). Audited `catalog.unwatched`.
- **Agenda order** (↑/↓ on each row of a session): `POST /api/v1/admin/sessions/[id]/order` `{expectedVersion, entries: ["ORDER:<id>" | "CAMPAIGN:<id>" | "SEGMENT:<id>", …]}`. The keys must be entries of that session (otherwise SCHEDULE_CHANGED); stored in `StreamSession.entryOrder`. `sortEntries` puts listed entries first in that order and the rest after in queue order, so the Cronograma, "Próximos na live", the overlays and `!proximo` all follow it. Audited `session.reorder`.
- **"Limpar encerradas e canceladas"**: `POST /api/v1/admin/sessions/clear` sets `hiddenAt` on every DONE/CANCELLED session (CHECK: only those). Hidden sessions are left out of every session list; nothing is deleted, so what was watched (and the episodes of a series watched so far) stays. Audited `session.clear`.
- **Event posters**: the "Adicionar evento" form takes an optional 2:3 poster (same media pipeline as titles); "Pôster" / "Trocar pôster" on an event row changes or removes it (`action: 'event-poster'` on `/api/v1/admin/schedule`). `LiveSegment.posterId` (CHECK: EVENT only; the asset must be a POSTER). The Cronograma shows it instead of the ★.
- **!proximo**: `GET /api/v1/subathon/command?a=proximo&k=<key>` (same key as the other commands) answers "⏭️ Próximo na live: <title>" — during a live the first entry not done and not on screen, otherwise the first entry of the next planned live with its date. Titles only.

## 19. "Novo patrocínio": names, messages, chime, voice and a thank-you in chat (2026-11-09)

- **Who and what**: the alert carries the sponsor's public name — `@username` when logged in, the name a guest typed, null ("por Anônimo") when none was given or "Anônimo" was ticked — and the message. Both go through `src/lib/stream-safe.ts` first: links (also "site . com", "ponto com") are removed and a short list of swear words and slurs is masked (`***` on screen, left out of the voice); a name that is a swear word or a link is not shown. Ambiguous words (pau, veado, macaco, piranha…) are not on the list.
- **Every sponsorship**: site payments (movie and contribution, as before), "Já pago" orders and NEEDS_ATTENTION orders accepted as a sale are all announced (`announcePaidOrder`).
- **Chime**: three bell notes made with the Web Audio API in the overlay (no audio file). The alert now stays at least 8.5 s, longer while the voice reads it; alerts that arrive together play one after the other (at most 10 waiting).
- **Voice**: Google Cloud Text-to-Speech, pt-BR (`GOOGLE_TTS_API_KEY`, sent in the `x-goog-api-key` header, never to a browser). "Tia Lu patrocinou Duna! Que filme lindo." is made on the server when the alert is published, kept in Redis 10 minutes under the alert id, and fetched by the overlay at `GET /api/v1/overlay/tts?id=` with its overlay cookie (widget "patrocinio"). A retired voice name falls back to any pt-BR female voice; a failure or a slow answer (5 s) publishes the alert without voice.
- **Chat**: the StreamElements bot posts "{name} patrocinou {title}! Muito obrigada por seu apoio 🍿🎥" (`POST https://api.streamelements.com/kappa/v2/bot/<channel>/say` with `STREAMELEMENTS_JWT`; channel from the JWT's `channel` claim, else `GET /kappa/v2/channels/me`). Once per order (Redis `SET NX`, 24 h). A line never starts with `/`, `.`, `!` or `\`.
- **Switches** (Admin › Overlays › "Alerta de patrocínio"): voice on/off and which voice, chat on/off (`GET/PUT /api/v1/admin/alerts`, audited `alerts.update`), and "Testar alerta" (`POST /api/v1/admin/alerts/test`: a sample alert with voice, never in chat, audited `alerts.test`). The panel says when the Google key or the JWT is missing on the server.
- **OBS**: tick "Control audio via OBS" on the "Novo patrocínio" browser source so the chime and the voice go into the stream mix.

## 20. "Fila" tab: a paid title frees its slot; smooth tab transitions (2026-11-09)

- **Only titles open for sponsorship hold a slot.** `LIVE_STATUSES` (slot + limit) and `PUBLIC_STATUSES` (what Filmes / Séries / Franquias list) are now `['ACTIVE']`. A sponsored movie (SPONSORED) or a series/franchise with its goal reached (FUNDED) leaves its tab, frees its slot and is listed on **/fila**; a watched title (WATCHED) is on Assistidos. Title pages keep working for all of them; "Meta total" still counts the queue (`BOARD_STATUSES`).
- **Reviewed SQL** (`20261116120100_queue_frees_slot_constraints`): existing SPONSORED/FUNDED/WATCHED rows give their slot up; `ci_slot_state` (ACTIVE ⇒ slot; SPONSORED/FUNDED/WATCHED/ARCHIVED ⇒ no slot) and the slot exclusion (ACTIVE only) change; the guard trigger clears the slot when an item leaves ACTIVE for those states and, when one comes back to ACTIVE without a slot (refund, "Desfazer registro", "Desmarcar assistido", a campaign falling under its goal), gives it the lowest free slot under the per-kind lock — or, with the board full, makes it a DRAFT again (publishedAt kept) so a refund never fails. Publishing a draft onto a full board is still WF409.
- **/fila** (`publicQueue`): what is on screen first, then titles with a date (by date; a series by its next booked part), then the queue order (Topo da fila, Prioridade, by payment). Each card: position, poster, kind, "Fura-fila", the public sponsor (movies) or "Meta atingida · já vimos até T1 · E6" (series), and "Passando agora" / "Na live de …" / "Aguardando data na agenda". New tab "Fila" (desktop header; "Mais" on phones).
- **Dashboard**: the slot board lists "Na Fila — pagos, sem vaga" and "Assistidos" under the slots; "Substituir" works on a watched title (archive; the replacement takes the first free slot); a queued title can't be replaced.
- **Tab transitions**: `src/app/(site)/template.tsx` remounts on every navigation and wraps the page in `.wf-tab-enter` — a 0.32 s fade-and-rise on screens wider than 760 px, off with `prefers-reduced-motion`. No fill mode, so nothing stays applied (no stacking context or containing block left behind).

## 21. Animes and Jogos (2026-11-09)

- **Animes** (`ItemKind.ANIME`, `/animes`, `/animes/[slug]`, Admin › Catálogo › Animes): an anime works exactly like a series — season fields, a goal of R$ 100 per season (`seriesGoalCents`), crowdfunded contributions, a few episodes per live ("T1 · E1–E4"), "Concluído · fim do anime" — on its own tab with its own board of **20**. `isEpisodic(kind)` (`src/lib/catalog/kinds.ts`) replaces the `kind === 'SERIES'` checks. Reviewed SQL (`20261117120100_animes_games_constraints`): slot range 1…20 and the guard trigger's limit for ANIME, season fields allowed on ANIME, "Próximas temporadas" may link an anime. "Meta total" gets an "Animes" bar once there is an anime on the boards; the home progress block counts animes too; Assistidos has an "Animes" filter; viewers can suggest animes.
- **Jogos** (`Game`, `/jogos`, Admin › Jogos): a showcase of the games played on stream, nothing to sponsor. Moderators add a game by hand — name, 2:3 cover (media pipeline, must be a POSTER), platform, year, situation (Jogando / Zerado / Dropado), "Zerado em" / "Dropado em" (only for those), a note (≤ 140) and a VOD link (https Twitch or YouTube only, normalised with the URL parser, CHECK as backstop). `GET/POST /api/v1/admin/games`, `PATCH/DELETE /api/v1/admin/games/[id]` (`expectedVersion`), audited `game.create/update/delete`. The page lists Jogando first, then Zerado (newest first), then Dropado.
- **Navigation**: Animes and Jogos are new tabs (desktop header; "Mais" on phones, before Fila).

## 22. Mural de apoiadores (2026-11-09)

- **Opt-in**: checkout has "Quero aparecer no mural de apoiadores com meu nome" — unchecked by default, disabled while "Patrocinar anonimamente" is ticked (`wall` in the order input → `Order.wallOptIn`, never true together with anonymous). The "Já pago" form in Pedidos has the same choice ("A pessoa quer aparecer no mural", only with a name). Orders made before this have `wallOptIn = false`: nobody is listed without having ticked the box.
- **/apoiadores** (`supportersWall`): one card per title (poster, title, "Obrigada a quem patrocinou:" or, for a series/franchise, "…apoiou:") with the public names (@username or the guest name) of opted-in orders that still count (PAID, SCHEDULED, WATCHING, COMPLETED — refunded or cancelled ones drop off), newest support first, names through `streamSafeName` (no links or swear words), each name once per title.
- **Taking a name off**: Pedidos shows "No mural de apoiadores (a pessoa pediu)" with "Tirar do mural" (`POST /api/v1/admin/orders/[id]/texts` `{wall: false}`, audited in `order.texts`); a moderator can never put someone back (`wall: true` is refused).

## 23. "Mais" as a drawer (2026-11-09)

- The desktop "Mais ▾" opens a full-height drawer from the right edge (after HBO Max's menu, mirrored to where the button sits): the less used tabs in big type, a short line, then the footer pages (`INFO_LINKS` with `drawer: true`: Ranking, Termos e privacidade, Reembolso, Media kit, Contato) smaller. The active page is white and bold.
- It is still a native `popover` (`.wf-drawer`): Esc, a click on the veil or the ✕ (in the button's place: same row as the tabs, same right edge as the header via the inherited `--header-pad`) close it; a link closes it too. It and the veil (`::backdrop`, darkest at the right) fade and slide in with `@starting-style` and fade out with `transition-behavior: allow-discrete`; the links follow one after another. Reduced motion: no slide or stagger.
- Phones keep their own "Mais" sheet in the tab bar.

## 24. Design batch: "AO VIVO", neon logo, cinema ticket, popcorn, squirrel error pages (2026-11-10)

- **"AO VIVO" bar** (`LiveBar`, `liveStatus()`, `GET /api/v1/live` → `{live, now}`, public, `publicRead` limit): while a live is "Ao vivo" in Cronograma, a 36 px strip on top of every page — pulsing red dot, "AO VIVO", "Agora: <what is on screen>" (the playing segment or the session's title, like the overlays), "Assistir na Twitch" (new tab). The header renders the first state on the server; since the layout does not re-render on navigation, the bar asks again once a minute while the tab is visible and when it becomes visible. While it is shown (`:root:has(.wf-livebar)`), `--live-h` adds its height to `--header-top` and the hero top, the logo gets a pulsing dot and a stronger glow. Phones: no "Assistir na Twitch" label (the whole strip is the link).
- **Neon logo**: on a browser's first visit (no `__Host-wf_neon` cookie, value "1", no personal data, a year) the header logo carries `wf-logo--ignite` from the server, so it flickers on from the first paint (`wf-neon-on`, 1.9 s, no fill afterwards); `NeonIgnite` sets the cookie. Reduced motion: no flicker. Browser tests start with the cookie (playwright `storageState`) so screenshots see the logo lit.
- **Cinema ticket** (`ticketOf()` → `order.ticket` in `GET /api/v1/orders/[code]`, `Ticket.tsx`): for PAID, SCHEDULED, WATCHING and COMPLETED orders — poster, title, session ("Data a definir", the date, "Passando agora!", "Assistido ✓"), the public name as the site shows it (@username or the guest name unless rejected; anonymous → "Anônimo") and the stub "Fila NN" = the place in the Fila tab (a series/franchise: its campaign's place once funded; watched → ✓). "Compartilhar ingresso" draws a 1080×1920 PNG in the browser (`ticket-image.ts`: logo, poster, title, fields, seat, "Patrocine o próximo da live também 🍿" + the site's host — no order code) and opens the share sheet, or downloads it where sharing files isn't supported.
- **Popcorn** (`PopcornBurst`, CSS only — each piece's direction is in the stylesheet, not inline): a big burst over the ticket when the payment is approved while the order page is open (or was approved less than 2 minutes before it opened), a small one from the like button when a review is liked. Hidden from assistive tech; none with reduced motion.
- **Error pages** (`Oops`): 404 "Esse título saiu da fila…" (sitting squirrel, "Ver os filmes" / "Ver a Fila"), 500 "O esquilo tropeçou no cabo da live" (running squirrel, "Tentar de novo"), the last-resort one "O esquilo precisa de um minuto". The squirrel bobs over a spotlight in front of a big outlined code.

## 25. Seasonal themes, home pop-up, "Adiar" (2026-11-10)

- **Admin › Aparência** (`/admin/aparencia`, moderators and the streamer; `GET/PUT /api/v1/admin/season`, `GET/PUT /api/v1/admin/popup`, audited `season.update` / `popup.update`; settings in `AppSetting` "season" and "popup", `src/server/site/appearance.ts`).
- **Seasonal theme**: Nenhum / Natal / Halloween / Aniversário da Iara, with an optional last day (São Paulo). While on, the root layout sets `<html data-season>` and `styles/season.css` (unlayered, so the tokens win) swaps the glow tokens (`--glow*`, `--logo-glow`, `--text-glow`), lays a 260 px pattern tile on the page canvas (`public/seasonal/{natal,halloween,aniversario}.svg`: snowflakes and stars; bats and moons; confetti — low opacity, the body's own colour is cleared so the canvas shows), recolours the header logo and shows the season's piece next to it (`SeasonBadge`: Santa hat, jack-o'-lantern, balloons; plain SVG shapes; gentle sway unless reduced motion). OBS overlays keep their look (`:has(.wf-overlay)`). Colours stay decoration: text contrast doesn't change.
- **Home pop-up**: title, text, optional 16:9 image (BACKDROP upload), optional button (a site path or an https link), optional last day, on/off. Each time it is switched **on** (or "Mostrar de novo para todos" = `renew`) it gets a new id; editing it while on keeps the id. The home page renders `HomePopup`, a modal `<dialog>` that fades in after 0.7 s unless the browser's `localStorage["wf:popup-seen"]` holds that id; closing it in any way (✕, Fechar, Esc, outside, the button) stores the id. Only on `/`.
- **Adiar** (`postponeSessions()` in `live/schedule.ts`, `POST /api/v1/admin/sessions/[id]/postpone` `{expectedVersion, days 1–14, cascade}`, audited `session.postpone {days, cascade, sessions}`): in Agenda da live, a planned session's "Adiar" opens: days (1–7 or 14), "Esta e as seguintes (N lives)" (default) or "Só esta", and a preview of the new date. Every planned session from that one on moves by N × 24 h (same clock time — São Paulo has no DST), each compare-and-set in one transaction; booked titles move with their session (sponsors' own reschedules are not used up; their order pages are told); live, ended or cancelled sessions don't move.

## 26. mp3 chime, schedule-based "Próximos da fila", off-stream watched, "Já assistido" (2026-11-10)

- **Chime**: the "Novo patrocínio" alert now plays `public/sounds/chime.mp3` (served at `/sounds/chime.mp3`, `media-src 'self'`) instead of the Web Audio bells (`components/overlay/alert-sound.ts`). For OBS to put it in the stream, tick "Control audio via OBS" on the browser source; for **Iara to hear it herself**, set that source's Audio Monitoring to "Monitor and Output" (OBS → Advanced Audio Properties) — a monitoring setting, not something the site can do.
- **"Próximos da fila" follows the cronograma**: `queueSnapshot` (`server/overlay/state.ts`) now lists the titles scheduled on the agenda da live — the live session first, then the next planned sessions, in schedule order — and no longer pads with the unscheduled queue (the Fila tab). `!fila` and its overlay show the same.
- **Off-stream watched** (`registerWatchedOffStream`, `POST /api/v1/admin/catalog/items/[id]/watched-offstream` `{expectedVersion, watchedOn}`, moderator, audited `catalog.watched {offStream:true}`): in the catalog editor, a DRAFT shows "Já assistiu fora da live?" — an optional date and "Registrar como assistido". The title goes straight to Assistidos (status WATCHED, `offStream=true`, no slot, no order) tagged "Fora da live". New `CatalogItem.offStream` keeps these out of the home progress counts (`watchProgress`); they still carry reviews like any watched title.
- **Suggestions "Já assistido"**: new `SuggestionStatus.WATCHED`. Admin › Sugestões has a "Já assistido" button and a "Já assistidas" filter; the viewer's own list shows "Já assistida". Same compare-and-set and audit as accept/dismiss.
- Migration `20261119120000_offstream_and_suggestion_watched` (column `CatalogItem.offStream`, enum value `SuggestionStatus.WATCHED`).

## 27. Sort the Fila alphabetically (2026-11-10)

- **"Ordenar" on the agenda da live**: the Fila (Admin › Agenda) now has a select — "Ordem da fila" (default), "Título A → Z", "Título Z → A". It reorders only the display of the already-loaded queue; it does not touch the real booking order (Topo da fila, Prioridade, data de pagamento) nor the server.
- Pure helper `sortQueue(entries, mode)` (`lib/admin/agenda-sort.ts`): a pt-BR `Intl.Collator` with `sensitivity: 'base'` (ignores case and accents) and `numeric: true`; 'fila' returns the input untouched, 'az'/'za' return a new sorted array. Unit-tested (`tests/unit/agenda-sort.test.ts`); e2e asserts the control reorders the Fila (`tests/e2e/operations.spec.ts`).
- No new endpoint, migration or audit: client-side only.

## 28. Valentine theme, visible seasonal background, Jogos in Sugestões (2026-11-11)

- **Valentine's Day theme ("Dia dos Namorados")**: a fourth seasonal theme (`namorados` in `lib/season.ts`), switched like the others in Admin › Aparência. Pink hearts tile (`public/seasonal/valentine.svg`), pink/coral glow tokens, a heart `SeasonBadge` next to the logo. The `season.update` audit schema now derives its theme enum from `SEASONS`, so adding a theme no longer means editing the allow-list.
- **Seasonal background now shows on desktop**: it was painted on `<html>` with `background-attachment: fixed` and sat *under* the page's opaque surfaces (the hero and cards use `--color-ink`), so only the glow and logo changed. It is now a fixed layer behind the content — `html[data-season]:not(:has(.wf-overlay))::before` at `z-index: -1` — carrying the tile plus a per-season `--season-wash` colour tint, so it reads as the season in the gutters and gaps. OBS overlays are still excluded (`:not(:has(.wf-overlay))`); the appearance e2e asserts the tile on `::before`.
- **Jogos in Sugestões**: viewers can suggest games. `Suggestion.kind` moves from `ItemKind` to a new `SuggestionKind` enum (the catalog kinds **+ GAME**) — migration `20261120120000_suggestion_kind_game` (`CREATE TYPE` + `ALTER COLUMN … USING ::text::`). The public form and Admin › Sugestões gain the "Jogo" option; `suggestionInput.kind` accepts `GAME`. Jogos remain a separate model — this only widens what a suggestion can be labelled.

## 29. Showcase: poster tilt, Assistidos wall, "Em breve", membership card (2026-11-11)

- **3D poster tilt** (`components/fx/TiltLayer.tsx`, mounted once in the site layout): any element with `data-tilt` (optionally `data-tilt="5"` = max degrees, default 9) leans toward the mouse with a soft glare. One delegated `pointermove` listener, rAF-throttled. **CSP:** the angles go in as custom properties through the CSSOM (`el.style.setProperty('--tilt-rx', …)`), which `style-src 'self' 'nonce-…'` allows; a `style` *attribute* (`setAttribute('style', …)`) is refused and reported — verified both ways under the production policy, and the e2e fails on any CSP console error. Only for a mouse that can hover and without "reduce motion"; touch screens never tilt. At rest the cards have **no** transform (no GPU layer per card); `.is-tilting` adds the perspective transform, and leaving eases back. On: the catalog grids (`MovieGrid`, `CampaignGrid`), Avaliações, the wall, "Em breve" and the membership card.
- **Assistidos poster wall**: a dense, edge-to-edge mosaic under a "N títulos · X h juntos na live" headline (the on-stream totals). The header keeps the page width; the wall is its sibling in `<main>` so it spans the window with a small gutter (`width: 100%`, never `100vw`). Title, kind, date and "Fora da live" show over the poster on hover or keyboard focus; on touch screens the title is always on it. Keeps `.wf-seen__card` / `.wf-seen__title` (shared selectors and tests); Fila and Jogos keep their grid.
- **"Em breve" on the Cronograma** (`components/live/SoonTeaser.tsx`): the next live that hasn't started (not past, not on air) opens the page — its titles as poster cards with a gold "Em breve" ribbon and a countdown to its start (`SoonCountdown`, `role="timer"`, a minute-level sentence as its label). Hydration-safe: `cronogramaAt()` returns the clock the data was computed at, and the countdown's first render uses that same instant before ticking from the browser's clock. Nothing is shown when no live is planned. (The pre-existing `live/Countdown.tsx` used by the queue card is unchanged.)
- **Cinema membership card on /perfil** (`components/account/MemberCard.tsx`, `server/community/member-card.ts`, `lib/member-card.ts`): avatar with a tier-coloured ring, "Sócio desde", the tier, four numbers (films sponsored, contributions, minutes of live, reviews), a member number with a decorative barcode, an EMV-style chip, a foil sheen (none with "reduce motion"), and the tilt. Tiers follow the sponsor-badge steps on sponsorships + contributions: Espectador 0, Sócio 1, Prata 5, Ouro 10, Diamante 25; moderators and the streamer get their own card. "Faltam N … para <tier>" under it. Private page, so **anonymous** sponsorships count here (the public badges/ranking still count only named ones); refunded/unpaid orders don't; "minutos de live" = running time of sponsored films watched on stream (off-stream logs excluded). The member number is 8 digits from an FNV-1a hash of the account id — stable, and it can't be turned back into the id. The account buttons moved beside the card.
- Tests: `tests/unit/showcase.test.ts` (countdown, tiers, member number, barcode), `tests/integration/member-card.test.ts` (what counts), `tests/e2e/showcase.spec.ts` (each feature on both projects; tilt must not fire on touch; no CSP or hydration console errors). No migration, endpoint or audit.

## 30. Fixes: Assistidos back in the column, Apoiadores, public profile alignment (2026-11-11)

- **Apoiadores was broken by §29.** The Assistidos wall reused the class names `wf-wall` / `wf-wall__poster`, which already belonged to the supporters' wall (§ 2026-11-09, `ops.css`). The dense 120 px poster grid took over the supporters cards and squeezed the text into a sliver (one letter per line). The Assistidos wall now has its own prefix, `wf-fame`. CI didn't catch it because the dev seed has no sponsor who opted into the wall, so `/apoiadores` only ever rendered its empty state; a new e2e opts a seeded order in and checks the card layout (title column > 100 px, name chips run left to right).
- **Assistidos**: the poster wall sits inside the page column again (edge-to-edge didn't read well); the e2e checks it lines up with the title and never exceeds the column.
- **Public profile `/u/<name>`** and **`/bem-vindo`** used the generic Tailwind `container` with `py-10`, so they sat under the floating header (`.wf-header` is `position: absolute`) and off the site's grid. Both now use `wf-page wf-page--narrow`, the same column as `/perfil`; the e2e checks the profile card starts below the header.

## 31. Ken Burns backdrops and the campaign seat map (2026-11-11)

- **Ken Burns** (`styles/theater.css`): the backdrop on every title page (films, séries, franquias, animes — `ItemDetail`) pans and zooms very slowly, back and forth (34 s). Four pans; `ItemDetail` picks one from the slug (`data-kb` 1–4), so a title always moves the same way and neighbours differ. Scale never drops below 1.06 and each translate stays inside the overflow that scale buys, so no edge of the picture shows. Still with "reduce motion" (e2e checks both).
- **Seat map — "A sala"** (`components/catalog/SeatMap.tsx`, `lib/seat-map.ts`): in the "Campanha coletiva" panel, the goal is a full house of 6 × 10 seats with an aisle and a glowing screen. Money raised fills seats **best seats first** (middle rows, centre); the first centavo already takes a seat; a full house only when the goal is met or the campaign is funded/scheduled/watched. Contributions whose Pix is still pending show as **"reservado"** (goal − raised − remaining). A signed-in viewer with a **paid** contribution (`hasContributed`, `server/campaigns/seat.ts`) sees one gold **"seu lugar"** — always the same seat for them; nobody else's seat is ever marked and no seat carries a name. Seats are a proportion of the goal, not one per person; the panel still shows the supporters count. Inline SVG (attributes only; seats are `<use>` of one shape, coloured by class), `role="img"` with a sentence label; seats pop in in ten waves, "seu lugar" breathes (no motion with "reduce motion").
- Tests: `tests/unit/seat-map.test.ts`, `tests/integration/seat-map.test.ts` (paid vs pending/refunded/someone else's/other campaign), `tests/e2e/theater.spec.ts` (drawn seats = the label, caption, no "seu lugar" for a visitor; Ken Burns pan per title and none with reduce motion). No migration, endpoint or audit.

## 32. Ken Burns clipped to the backdrop (2026-11-11)

- Fix: the zoomed backdrop spilled past the bottom of `.wf-detail__art`, and the shade covers only that box, so an unshaded strip showed under the hero on title pages (reported on a série). `.wf-detail__art` now has `overflow: hidden` (`styles/theater.css`). The e2e Ken Burns test asserts the clip and saves a screenshot of the hero edge (`test-results/theater/kenburns-*.png`).

## 33. Cinema lights: ambient glow, ticket stubs, split-flap board, marquee lights (2026-11-11)

- **Ambient glow** (`components/catalog/AmbientGlow.tsx`, `lib/accent.ts`, `server/media/accent.ts`): a title page is lit in its poster's own colour, a halo behind the poster and a soft wash over the lower hero. The colour is worked out once from the re-encoded poster (a 24 × 36 thumbnail; the most vivid hue wins, pulled into a light band that reads on the ink background; no real colour → brand lavender) and stored in `MediaAsset.accent` (migration `20261121120000_media_accent`; reviewed CHECK `media_accent_hex` in `20261121120100_media_accent_constraints`: only a lowercase `#rrggbb`). New posters get it at upload; older ones the first time their page is opened (`ensureAccent`, from the smallest WebP on disk, stored only while still null; any failure = no glow, never an error). The colour reaches the page only as an SVG `stop-color` attribute (no style attribute, no `<style>`, CSP unchanged). Backdrops and logos get none.
- **Ticket stubs** (`components/account/TicketStubs.tsx`): Perfil › "Meus patrocínios e contribuições" lists each order as a cinema ticket (poster, title, status; a perforated stub with "Admite 1", the amount and the code). A valid ticket's stub tears off a little on hover; a watched one is stamped "Assistido"; pending says "Aguardando"; expired, cancelled and refunded ones are greyed out with a stamp. Each opens the order page. `myOrders` (also `GET /api/v1/me/orders`) now carries the poster.
- **Split-flap board** (`components/live/FlapBoard.tsx`, `lib/live/flapboard.ts`): Cronograma › "Painel de sessões", below "Em breve": the next unwatched titles (at most 8) as a departures board — day, time, title (18 cells), status (AO VIVO / PRÓXIMA / AGENDADO). The server sends the final letters; when the board scrolls into view every cell flips through letters and settles, row after row (`data-flap` idle → running → done; nothing moves with "reduce motion"). Screen readers get one sentence per row. On narrow screens the title goes to a second line. The "Em breve" countdown digits are flaps too.
- **Marquee lights** (`lib/marquee.ts`, `TwitchLive`): while a live is on, the home player is framed by theatre-marquee bulbs (SVG circles in a 3% border, so the player stays 16:9) with the light running around clockwise; the count is a multiple of 3 so the chase has no seam. Steady with "reduce motion".
- Tests: `tests/unit/lights.test.ts`, `tests/integration/ambient.test.ts` (CHECK, accent at upload, backfill once, missing file), `tests/e2e/lights.spec.ts` (all four, desktop and phone, no CSP or hydration errors). No new endpoint or audit action.

## 34. Chat da live: write to the Twitch chat as the StreamElements bot (2026-11-11)

- **Admin › Chat da live** (`/admin/chat`, moderators and the streamer, second factor as every admin page): a composer with a live counter (Twitch's 500 characters) and a preview of the line as it will show; placeholders `{site}`, `{agora}` (what is marked "Agora assistindo") and `{proxima}` (the next planned live) filled in when it is sent — a message whose placeholder has no value right now is not sent. "Mensagens prontas" (at most 20; five defaults until the team saves its own) send in one click or go to the composer; "Enviadas daqui" lists the last 30 messages with who sent them and whether they got through. Ctrl/⌘ + Enter sends; the page refreshes every 30 s.
- Server: `src/server/chat/bot.ts` (the StreamElements `POST /kappa/v2/bot/{channel}/say` call, now shared with the sponsorship thank-you in `overlay/alerts.ts`), `src/server/chat/say.ts`, `src/lib/chat.ts` (rules shared with the panel). `GET`/`POST /api/v1/admin/chat`, `PUT /api/v1/admin/chat/presets` (in the authz matrix). Messages are one line (no control characters), refused when empty, longer than 500 or starting with `/` or `.` (Twitch commands; the bot is a moderator). The same text twice within 15 s is refused as a double click; a failed message can be retried at once. Rate limit `chat-say`: 12 per minute per person.
- Audit: `chat.say` (the line as sent, ok, failure reason and HTTP status) for every attempt, sent or not; `chat.presets.update` (count). The history is read from the audit log, so it is the same record the Auditoria page shows.
- Uses the StreamElements JWT the server already has for the subathon and the thank-you, and needs the StreamElements bot joined to the channel. Without the JWT the page says so and nothing is sent.
- Tests: `tests/unit/chat.test.ts`, `tests/integration/chat.test.ts` (send, placeholders, commands, duplicate, refusal and retry, no JWT, viewers, saved messages), `tests/e2e/chat.spec.ts` (desktop and phone).

## 35. Guia de Winden: Dark, season 1, without spoilers (2026-11-11)

- **`/guias/dark`** (public): an illustrated map of Winden (our own SVG drawing, not to scale: forest, river, town, the power plant's cooling towers, a building site in 1953, rain), the eras and the four families of the first season of "Dark". The viewer picks "Já assisti até o episódio N" (1–10); the map, the era tabs and the family cards show only what the series has shown up to there, and no text explains a mystery. Other eras are not even named before they open ("Mais coisas aparecem conforme você assiste"). Tapping a place shows what it is in that era and who appears there; tapping a person lights their places on the map. The episode is remembered in the browser and kept in the address (`?ep=N`), so a link in the chat opens at the same point.
- Data: `src/lib/guides/dark-s1.ts` (static; places, people and their versions per era, each with the episode it may show from). The gates are deliberately late (one episode late costs nothing, one early is a spoiler): 1986 from episode 3, 1953 from episode 8, per the official episode synopses; names, places and relations only, descriptions in our own words, episode titles in the original German. No images of the series or its cast.
- The title page of a series called "Dark" shows a "Guia de Winden" panel linking to the guide (`src/lib/guides/index.ts`, matched by kind and title, so it appears once the series is in the catalog).
- Tests: `tests/unit/dark-guide.test.ts` (no item before its era, links to real places, going back never shows more, episode-1 view), `tests/e2e/guide.spec.ts` (desktop and phone: episode 1 has only 2019 and never names another year; 1986 at episode 3; 1953 building site at episode 8; remembered episode; `?ep=`; going back hides; no CSP or hydration errors).

## 36. Security round (2026-11-11)

Full white-box review plus active testing against the production stack (the report is kept privately, outside this public repo). No critical/high/medium finding. Fixed in this round: invisible characters in front of a chat command (Chat da live and every bot line), Google step-up on the Roleta switch, pages read-only at nginx (GET/HEAD only), and `/.well-known/security.txt`.

## 37. Guia de Winden: character photos and a spoiler section (2026-11-12)

- **Photos.** Admin › Guia de Winden (`/admin/guias`, moderators and the streamer) has a photo slot per character version — "<person>:<era>", since each era has its own actor (45 slots). A dropped image goes through the media pipeline as a new `PORTRAIT` role (3:4, at least 300 × 400; AVIF + WebP at 160/320/640) and is put in the slot with `PUT /api/v1/admin/guides/{guide}/portraits` (`{slot, assetId}`, `assetId: null` removes; only guides and slots that exist in the code; the asset must be a PORTRAIT; audited `guide.portrait.set` / `guide.portrait.remove`). Table `GuidePortrait` (migration `20261122120000_guide_portraits`; reviewed CHECKs on the guide and slot shapes in `20261122120100_guide_portraits_constraints`; the asset can't be deleted while in use). The public guide shows a photo only together with its person, so photos follow the same spoiler gates; without one, the character shows initials in the family colour. The team uses images it has the right to use; the site never fetches photos itself.
- **Spoilers.** "Com spoilers", at the end of the guide, behind a "Mostrar spoilers" button (`aria-expanded`): the big revelations of the whole first season. Closed on every visit, and the text isn't in the page until opened. A unit test checks the revelations never appear in the spoiler-free data.
- Tests: `tests/unit/dark-guide.test.ts`, `tests/integration/guide-portraits.test.ts` (fill/replace/remove + audit, unknown slot/guide, wrong role, viewers, CHECKs, asset in use), authz matrix row, `tests/e2e/guide.spec.ts` (spoilers closed by default and not in the HTML; a moderator uploads Jonas's photo and it shows on the guide).

## 38. Emblemas: time-limited event badges (2026-11-12)

- **`/emblemas`** (public; in the "Mais" menu): event badges with their own art (a marathon, a special session, a date of the live). Open ones first, each with the claim button while its window is open; the coming ones show "?" until they open (the art stays hidden); then the past ones, greyed out unless they are yours. A badge can ask for the **palavra do evento**, said on stream: accents, case, spaces and punctuation don't matter ("Abóbora!" = "abobora"), and the server keeps only its SHA-256 (compared in constant time). An optional **limite de resgates** ("restam N", then "esgotado"). Claiming needs a signed-in, active account with a username; claiming twice is harmless. The card lights up on a claim; the claimed badge goes to the viewer's collection.
- **Where it shows**: "Emblemas" on `/perfil` (the collection, newest first, with the month) and on `/u/[username]` (only when the viewer shows their conquistas — the same switch, now "Mostrar minhas conquistas e emblemas…"); a callout on the home page while a badge is open ("Resgate até…", linking to `/emblemas`).
- **Admin › Emblemas** (`/admin/emblemas`, moderators and the streamer): create with art, name (≤ 40), story (≤ 200), the window in Brasília time, the optional word and limit; edit (the address never changes; the word is kept unless replaced or removed), "Encerrar agora" (closes the window at once), "Apagar" only while nobody has claimed it. `POST /api/v1/admin/badges`, `PATCH`/`DELETE /api/v1/admin/badges/{id}`, `POST /api/v1/admin/badges/{id}/end`, `POST /api/v1/badges/{slug}/claim` (`{code?}`; rate limit `badge-claim`, 10 per minute per person); all in the authz matrix. Audit: `badge.create`, `badge.update` (whether there is a word, the limit, the window in minutes — never the word), `badge.end` (claims), `badge.delete`.
- **Art: PNG, GIF and WebM.** A new media role `BADGE` (square, at least 128 × 128; served at 128 and 256 px, never upscaled). PNG keeps its transparency (AVIF + WebP). A GIF (accepted for this role only) stays animated: it is re-encoded as an **animated WebP** (≤ 150 frames), plus a **still first frame** (AVIF + WebP under its own hash) that the `<picture>` serves to people who asked for reduced motion. **WebM** is decoded in the moderator's browser (no video parser on the server): up to 8 s at 12 fps, centre-cropped to 256 px squares, laid out 8 per row in one WebP image, uploaded with `frames`, `fps` and `cols`; the server checks the grid and rebuilds the animation as an animated WebP the same way. CSP `media-src 'self' blob:` for that local decoding (threat model updated).
- Database (migration `20261123120000_badges`; reviewed `20261123120100_badges_constraints`): `Badge` (slug, name, description, art → `MediaAsset` RESTRICT, window, `codeHash` 32 bytes or null, `maxClaims` 1…1 000 000 or null; CHECKs on every shape, end after start) and `BadgeClaim` (badge + user, the claim time set by the database). A trigger locks the badge row and refuses a claim outside the window (`WF410`) or past the limit (`WF411`), so a rush of claims can't exceed it; claims are never updated. LGPD: the export lists the badges with the claim time; erasing the account removes the claims.
- Tests: `tests/integration/badges.test.ts` (create/claim/collection/home list, word normalisation and hash, window before/after/ended early and in the database, limit under 8 concurrent claims, suspended/no username/guest/unknown slug, edit keeps or removes the word, delete refused with claims, validation, CHECKs, LGPD; `normalizeCode`, `badgeSlug`), `tests/integration/media-badge.test.ts` (PNG, animated GIF with still, sprite → 10 frames at 100 ms looping, refusals), the authz matrix, `tests/e2e/emblemas.spec.ts` (a moderator creates a badge with PNG art and a word; a WebM recorded in the browser becomes an 8-column 256 px grid with no CSP violation; a viewer is refused with the wrong word, claims with "ABÓBORA!", sees it on the home callout, `/perfil` and `/u`), CSP and a11y pages `emblemas`, `emblemas-logado`, `emblemas-admin`.

## 39. Seu ano na Wiskiflix: the yearly recap (2026-11-12)

- **`/retrospectiva`** (signed-in viewers; guests are asked to sign in; not indexed): the viewer's year as story cards, Stories-style. Cards, each only when it has something to say: abertura (avatar, @username) → "A live em {ano}" (titles watched on stream that year, films / series and animes / lives, hours of film, a wall of the latest posters) → "Você patrocinou" (films, posters, hours of live that happened because of them) → "Nas vaquinhas" (seats taken in the campaigns) → "Sua crítica" (reviews, average stars, likes received from others, the most-liked one) → "Suas sugestões" (sent, taken by the live) → "Na Roleta" (spins, prizes) → "Você estava lá" (badges claimed that year) → "Seu papel na live" (a role from what they did most: Quem banca a sessão, Mão na vaquinha, Voz da crítica, Faro para sugestões, Caça-emblemas, Sorte na roleta; Primeira fila for everyone else) → the summary with up to six numbers.
- **The player**: thin bars on top; each card runs 7 s (a CSS animation whose end moves on, so there is no timer); tap the right side or → for the next card, the left third or ← for the previous one; hold or press Space to pause; "Anterior / Pausar / Próximo" buttons; the card number is announced. With reduced motion nothing moves by itself and the text says to use the buttons. A bar that ends while paused does not move on.
- **Sharing**: "Compartilhar imagem" draws a 1080×1920 PNG in the browser (logo, year, avatar, @username, the role, the numbers, up to four posters; no amounts, no e-mail; same-origin images only, like the ticket) and opens the share sheet, or downloads it where files can't be shared.
- **Years** follow São Paulo's calendar (`yearBounds`); the page opens on the current year (last year during January); `?ano=` from 2026 up to now, with links to other years once there are any. The home page shows a "Seu ano na Wiskiflix" callout in December and January; `/perfil` always links to it.
- **Counting** (`src/server/recap/recap.ts`, rules in `src/lib/recap.ts`): paid orders by `paidAt` in the year (PAID, SCHEDULED, WATCHING, COMPLETED; anonymous ones included, since the page is the viewer's own; refunded or unpaid ones not); the live's titles from `WatchEvent` in the year (off-stream logs excluded); visible reviews written in the year; likes from other people in the year; suggestions, Roleta spins and badge claims in the year. Never an amount.
- Tests: `tests/unit/recap.test.ts` (São Paulo year and January default, `?ano=` range, season, hours, role choice and ties), `tests/integration/recap.test.ts` (São Paulo year bounds; a full year against another person's and a late-2025 order; off-stream; likes from others only; cards, role and numbers; no money in the payload; a quiet year), `tests/e2e/retrospectiva.spec.ts` (guest; a viewer with a sponsorship, a review and a suggestion: 7 cards, moving on by itself, pause, tap right/left, arrow keys, buttons, the role, the numbers, the 1080×1920 PNG on desktop, "Ver de novo", reduced motion not moving on; no CSP or hydration errors), CSP and a11y pages `retrospectiva-entrar`, `retrospectiva`.

## 40. Desenvolvedor (role `SUPER_MODERATOR`, 2026-11-13)

- A new role, **`SUPER_MODERATOR`** ("Desenvolvedor"), with the streamer's powers: it passes every `streamer` access check (`ROLE_RANK` 2), so refunds, role changes, VIP, long suspensions, campaigns, permanent review removals, settings and the rest of the dashboard work the same. Same sessions as the streamer (idle 8 h / absolute 24 h), the same second factor and Google step-up rules, and the moderator price perk.
- **What sets it apart** (`src/lib/roles.ts`, enforced in `src/server/users/admin.ts`):
  - only the **streamer** names a Desenvolvedor, or takes the role away (`403 STREAMER_ONLY` for anyone else); a Desenvolvedor moves people between USER and MODERATOR;
  - a Desenvolvedor's account (role, VIP, suspension) is the streamer's to change: another Desenvolvedor gets `409 PROTECTED_ACCOUNT`, as everyone does for the streamer's;
  - its own name and look: an amber "</> Desenvolvedor" tag in the dashboard (sidebar, Pessoas) and an amber membership card on `/perfil`. It still appears in the rankings (only the streamer is left out) and can export or erase its own account (only the streamer's can't be erased there).
- **Pessoas**: the streamer sees "Tornar Desenvolvedor" on people and moderators, and "Voltar para moderação" / "Tirar da moderação" on a Desenvolvedor; a Desenvolvedor sees no account buttons on a peer. Every change ends the person's sessions and is audited (`user.role`, `{from, to}`).
- Database: migration `20261124120000_super_moderator` adds the enum value. To name the first one, the streamer uses Pessoas (no SQL needed).
- Tests: `tests/unit/rules.test.ts` (ranks, `canActOn`, `assignableRoles`), `tests/unit/showcase.test.ts` (card), `tests/integration/users-admin.test.ts` (naming, powers, the limits, audit, sessions), the authz matrix with a `SUPER_MODERATOR` column (same as the streamer on every route), `tests/e2e/super-moderador.spec.ts`, CSP and a11y pages `pessoas-super`, `pedidos-super`.

**Renamed (2026-11-13):** the role is shown as **"Desenvolvedor"** (tag `</> Desenvolvedor`, buttons "Tornar Desenvolvedor", the card, messages). Only the name changed. The stored value stays `SUPER_MODERATOR`, because each audit-log row's hash includes the actor's role, and renaming the value would break the chain for rows already written. `ROLE_LABEL` in `src/lib/roles.ts` holds the name.

## 41. Keepsakes: clipping, poster palette, marathon trail, raffle tickets (2026-11-13)

- **Gazeta Wiski** (reviews on a watched title's page): the most-liked public review without spoilers (at least one like; ties go to the oldest, `topReview` in `src/server/reviews/read.ts`) shows above the list as a newspaper clipping: "Gazeta Wiski" masthead and date, "A crítica mais curtida", the stars, the review in a serif face (cut at 280 characters on a whole word, `src/lib/reviews/clipping.ts`), "— @autor · N curtidas", slightly crooked, with torn top and bottom edges. The full review is still in the list.
- **Paleta do filme** (title pages): up to five colours of the poster, most present first, as a strip of swatches under the title (`PosterPalette`). The colours reach the page only as SVG `fill` attributes, and only as `#rrggbb`. They're worked out at upload (POSTER only, `src/lib/palette.ts`: splits on the widest channel at mid-range, near-identical colours merged); older posters get them the first time their page is opened, like the accent. Database: `MediaAsset.palette` with the CHECK `media_palette` (at most five lower-case `#rrggbb`, posters only).
- **The poster's main colour on the page**: the existing accent (§33) now also lights the decorations: the neon buttons' glow and ring, and the panels' border. (A line under the title was tried first and removed the same day.) `TitleAccent` sets `--title-accent` through the CSSOM after hydration (no style attribute). Text keeps the site's colours, because an accent can be too dark to read on ink.
- **Trilha da maratona** (series, animes, franchises): the title page shows a board-game route that follows the lives themselves. It's built from the title's parts on the Agenda (`LiveSegment` PART, `src/server/live/segments.ts`: "T1 · E1–E4", "Filme 2: …"), so it moves on its own as the streamer marks parts done; there's nothing extra to click. **Series and animes**: one stop per part shown on stream, in the order they were done, then the next part booked (or "Próximos episódios"), then the finish line ("Fim da série" / "Fim do anime"). The summary counts episodes ("8 de 24 episódios em 3 lives") when the episode count is known. **Franchises**: one stop per film, filled in as its part is done. Done stops are filled with a check, and the next one pulses (`aria-current="step"`; no pulse under reduced motion). An amber "Você está aqui · dd/mm" pin marks the last part reached. Once the title is marked watched, everything is filled ("Maratona concluída"). The trail appears after the first part is done, skipped parts are left out, and the route scrolls sideways on phones. (The first version, in #88, used a manual "Temporada concluída" stepper in the dashboard; it was replaced the same day. Its columns `CatalogItem.partsWatched` / `partsWatchedAt` stay unused until a later migration drops them, and its audit action `catalog.progress` stays readable.)
- **Roleta prizes as raffle tickets**: each prize under "Seus prêmios" is a ticket. The main part (prize, status, date, coupon or Twitch form) and a stub ("Roleta Wiski", "Nº" plus the last six characters of the prize id, the date) are split by a perforated line. The stub has a torn right edge. A gold "Premiado" stamp lands with a small bounce (no motion under reduced motion); on phones it sits on the stub. Screen readers hear "Bilhete premiado nº …".
- Tests: `tests/unit/keepsakes.test.ts` (palette, trail, excerpt), `tests/integration/keepsakes.test.ts` (palette at upload and on first view, palette CHECK; progress route: steps, stale count, skips, movies, one season, past the end, viewer 404, audit, CHECK; the most-liked review), the authz matrix row, `tests/e2e/keepsakes.spec.ts` (clipping, palette and accent, trail, raffle ticket; screenshots in `test-results/keepsakes/`).

## 42. Anúncios automáticos no chat (2026-11-13)

- The StreamElements bot now speaks on its own at three moments, each switchable and rewordable in Admin › Chat da live › **Anúncios automáticos**, each with clickable placeholders and an example preview:
  - **Quando a live começa** ("Começar agora" on the Agenda): `🔴 A live começou! Hoje tem: {programa}. Agenda em {site}/cronograma`. `{programa}` lists up to three things booked on the live ("Aftersun, Dark (T1 · E1–E3) e mais 2").
  - **Quando algo entra na tela** ("Agora assistindo" on a film, a campaign or a part/event): `🎬 Agora na tela: {titulo} {credito}`. `{credito}` reads "· patrocinado por @fulano 💜" when the sponsor chose to show their name, "· vaquinha de N apoiadores 💜" for a campaign, and nothing otherwise.
  - **Quando um emblema abre** (worker, every minute): a badge open while a live is on is announced once (`Badge.announcedAt`). A badge that opened with no live is announced when the next live starts, if it's still open. `{emblema}`, `{ate}`; the claim word is never in it.
- Best effort: the announcement runs after the action (`announceAfter` in the start and schedule routes) and never fails or slows it. The same moment is announced only once (Redis, 6 h). Nothing is tried without `STREAMELEMENTS_JWT`.
- Audit: each automatic message is a `chat.say` with no actor and `auto: start|now|badge`, so Chat da live's history (now "Enviadas") marks it "automático". Settings changes are `chat.announce.update` (`{start, now, badge}` on/off). Settings live in AppSetting `chat.announce`; templates are checked on save (unknown placeholder, Twitch command, 500 characters).
- `PUT /api/v1/admin/chat/announce` (moderators; in the authz matrix). Migration `20261126120000_badge_announced`.
- Tests: `tests/integration/announce.test.ts` (live start once, sponsor named or not, series part + vaquinha, switched off/reworded, bad placeholder, viewer 404, badge once without its word, no bot), `tests/e2e/chat.spec.ts` (the panel: placeholders, preview, error, switch, save, reload).

## 43. Mover entre lives e Dias sem live (2026-11-13)

- **Mover entre lives.** On the Agenda, anything scheduled that hasn't started (a paid movie, a whole campaign, a series part or an event) goes straight to another planned or live session. Drag its row onto the other live's card, or use **Mover para…** on the row (same move, no mouse). The picker greys out lives it doesn't fit in, and dragging over a full live outlines it in red and doesn't drop.
  - Server: `moveEntry` in `src/server/live/schedule.ts`, action `move` on `POST /api/v1/admin/schedule` (`{target, sessionId}`).
  - The target's capacity uses the same compare-and-set as scheduling. The old session gets the minutes back and drops the entry from its hand-made order (`entryOrder`). Both sessions' versions move, so a reorder sent from a stale screen fails.
  - A staff move never counts against the sponsor's two reschedules. The order page is told (SSE) and the Fila overlay refreshes.
  - Refused: on screen or watched (409 `INVALID_STATE`), the same session, a cancelled or ended target, a full target (409 `SESSION_FULL`), a stale version (409 `SCHEDULE_CHANGED`).
  - Audit: `schedule.move` `{from, to, kind, minutes}`.
- **Dias sem live.** A card in the Agenda marks one day, or up to 31 in a row, as **Folga**, **Viagem** or **Outro** ("Sem live"), with an optional public note (≤ 140).
  - On the Cronograma it sits among the lives on its first day (or today, for a stretch already under way), as a dashed "fechado" card: "Sem live · Viagem", "de qui, 03/12 a dom, 06/12 (4 dias)", and the note. Shown up to 60 days ahead.
  - Lives already planned on those days are left alone. The Agenda flags the clash on both sides ("Tem live planejada: …" on the day off, "Marcado como folga neste dia" on the live), and Iara decides.
  - Model `LiveDayOff` (São Paulo calendar days as `DATE`, inclusive). Migrations `20261127120000_live_day_off` and `20261127120100_live_day_off_constraints`: one to 31 days, note length, and no two stretches overlapping (an exclusion constraint on the date range, mapped to 409 `DAY_OFF_OVERLAP`).
  - `POST /api/v1/admin/days-off`, `DELETE /api/v1/admin/days-off/[id]` (moderators; in the authz matrix). `GET /api/v1/admin/live` also answers `daysOff`.
  - Audit: `dayoff.create` `{reason, days, note}` and `dayoff.delete` `{reason}`.
- Tests: `tests/integration/agenda-move-dayoff.test.ts`, `tests/e2e/agenda-move.spec.ts` (drag and picker on desktop; the dashboard card; the Cronograma card on both projects). Screenshots `test-results/agenda-move/`.

## 44. Fita quebrada e carregamento em quadros (2026-11-14)

- **Fita quebrada.** The error pages (404, the error boundary and the last-resort one, `Oops`) draw their code on the last frame of a film strip (`src/components/brand/FilmBreak.tsx`, styles in `src/styles/film.css`).
  - The strip runs through the gate (countdown leader 3, 2, then the code), stops, burns through the middle frame and snaps in two. The halves hang from the ends, the burnt edge keeps smouldering, and the squirrel sits under the hole. About 2.7 s, once.
  - Pure SVG with classes. The resting rules are the last picture, so reduced motion shows the broken strip still, straight away. The film is drawn three times (whole while it runs, then the two clipped halves) instead of `<use>`, whose copies don't animate reliably in every browser.
  - The strip runs off both sides of the screen without making the page scroll sideways.
- **Carregamento em quadros.** `src/components/fx/FilmLoader.tsx`: film frames with sprocket holes, a projector light passing over them, a scratch and a flicker (still with reduced motion), in a polite live region.
  - `inline`: three small frames beside the label. Used on the order page ("Carregando pedido…", "Carregando sessões…").
  - `page`: a title card, a strip of poster frames and caption lines. Used between pages by `src/components/fx/RouteLoader.tsx`, mounted once in the site layout.
  - How `RouteLoader` works: a click on an internal link to another address starts a 220 ms timer. If the new address hasn't landed by then, the frames cover the old page under the header and the tab bar until it does. Fast pages never flash it, going back doesn't bring it back, and it gives up after 20 s.
  - Why not route `loading.tsx`: the links don't prefetch (NavLinks), and nginx buffers page responses, so a loading boundary would never show. It would also start the response before the page runs, turning the title pages' real 404s into 200s.
- Tests: `tests/e2e/film.spec.ts` covers the strip's stages and final state on both projects, reduced motion, a missing title still answering 404, frames only on a slow navigation and not after going back, and the order page's inline strip. Screenshots `test-results/film/`.

## 45. Mais fundos para filmes (2026-11-14)

- **What.** A movie can have up to five backgrounds: the main one (`backdropId`, still the one used for sharing and lists) plus up to four more. Its title page fades from one to the next.
- **Dashboard.** In the movie editor, "Mais fundos" sits under the main background. "+ Adicionar fundo" adds one (until there are four), each can be swapped or removed, and "← Antes" moves one earlier. It only appears once the main background exists, and only for movies.
- **Title page.** `BackdropFade` (`src/components/catalog/BackdropFade.tsx`):
  - Each image holds for 7 s, then the next fades in over it in 1.8 s with no dip to black. The old one steps back once covered, and the cycle wraps to the main one.
  - The first image is the page's eager LCP image. The others load one at a time, only the next one ahead, and a fade starts only once that image has loaded.
  - It pauses while the tab is hidden. With reduced motion it stays on the main image.
  - Each image keeps the title's Ken Burns pan.
  - Series, animes and franchises (and movies with one background) keep the single image as before.
- **Data.**
  - `CatalogItemBackdrop` holds `(itemId, position 1–4, assetId)`: assets are restricted from deletion, and rows go with the item.
  - Migrations `20261128120000_movie_backdrops` and `20261128120100_movie_backdrops_constraints`. The constraints: position 1–4 (CHECK), the same image at most once per movie (unique), and a trigger allowing only movies and BACKDROP assets.
  - The service checks the same first, in Portuguese: "Só para filmes.", "Cada imagem de fundo só pode entrar uma vez.", and the role.
  - Field `extraBackdropIds` (ordered) on create and save. Saves that leave it out keep the current set; `[]` clears it.
- **Revisions.** The snapshot carries `extraBackdropIds` (older snapshots mean none), so revert restores them. `catalog.save` audits the field name `extraBackdropIds`.
- **Tests.**
  - `tests/integration/movie-backdrops.test.ts`: order, public page, reorder/remove, revert, old snapshots, refusals, database floor.
  - `tests/e2e/backdrops.spec.ts`: dashboard upload and reorder, the page fading 0 → 1 → 2 → 0, reduced motion on both projects. Screenshots `test-results/backdrops/`.

## 46. Sensação premium — Feel (2026-11-14)

- **Instant navigation.** `src/components/fx/IntentPrefetch.tsx`, mounted once in the site layout.
  - It fetches a link's whole next page, data included (`router.prefetch(href, { kind: 'full' })`), when someone shows intent: the mouse rests on it for 70 ms, a finger touches it, or the keyboard focuses it.
  - Same-origin pages only. Never `/api`, `/media`, `/admin`, another tab, a download, or the page already open; `data-no-prefetch` opts a link out.
  - At most once per address per 25 s, and 8 per 10 s, far from nginx's per-IP burst. That burst is why the links themselves still don't prefetch on sight.
  - A fetched page is reused for 30 s (`experimental.staleTimes.static`, down from 5 min), so nothing shown is older than that.
  - A press answers at once: buttons, cards and chips scale to 0.97 while held.
- **Blur-up images.** Posters, backgrounds and portraits get `MediaAsset.lqip`: a 24 px WebP as a data URI.
  - Made at upload (`src/server/media/lqip.ts`). Older assets are filled in by the worker job `media.lqip`, 25 a minute, newest first, with `''` when the file can't be read.
  - CHECK `media_asset_lqip` (migrations `20261129120000_media_lqip` and `_constraints`) allows only a base64 WebP data URI of at most 3000 characters, or `''`.
  - `pictureFrom` passes on only a well-formed one, and `MediaPicture` puts it in `data-lqip`.
  - `ImageFader` (site layout) paints it, stretched and blurred on a `::before` layer, behind any image still loading. It uses a CSS variable set through the CSSOM, which the CSP allows. The image then fades and sharpens in over 0.6 s; already-loaded images are left alone.
  - Reduced motion: the image just replaces it.
- **One way of moving.** Motion tokens in `globals.css`: `--ease-out`, `--ease-in-out`, `--ease-spring`, `--dur-press` (120 ms), `--dur-hover` (220 ms), `--dur-enter` (420 ms) and `--dur-fade` (600 ms). Every hover and press transition in `src/styles` now uses them.
  - The signature moment: a poster in the movie and campaign grids morphs into the title page's poster. React `<ViewTransition name="poster-<id>" share="wf-morph">`, styled in `src/styles/premium.css`.
  - It plays when the page was fetched on intent, which is the usual case now. The rest of the page crossfades in 0.22 s.
  - Reduced motion turns every view transition off.
- **Tests.**
  - `tests/integration/media-lqip.test.ts`: made at upload for opaque roles only; worker backfill and give-up; malformed ones never reach a picture; the CHECK.
  - `tests/e2e/premium-feel.spec.ts`: hover fetches the page before the click, the click lands in under 1.5 s with a view transition; a slow image shows its placeholder and fades in; no CSP violations. Screenshots `test-results/premium/`.

## 47. Sensação premium — Look (2026-11-14)

- **Typography.**
  - Headings balance their lines (`text-wrap: balance`), and paragraphs, list items and definitions avoid orphans (`pretty`).
  - Big titles are set tighter (`--tracking-tight`, line-height 0.96).
  - Prices, counts, ranks, times and countdowns use tabular figures.
  - Kerning and antialiasing are set on `body`.
- **Scales.**
  - Text sizes collapse to one scale: 10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 36, 48, 64 px, plus the few big display sizes. Half-pixel and in-between sizes were mapped to the nearest step, e.g. 15 → 16 and 22 → 24.
  - Letter-spacing collapses to four tokens: `--tracking-tight` 0.005em, `--tracking-normal` 0.02em, `--tracking-wide` 0.08em and `--tracking-label` 0.14em.
  - The film art (`film.css`) keeps its own numbers.
  - UI copy uses real quotes (“ ”).
- **More room and fewer pills.**
  - The big blocks of a page sit on one rhythm (56–88 px apart; a utility margin still wins), and pages end with more space.
  - Status pills and chips lose their outline for a soft tinted label.
  - A campaign's facts (days left, supporters, minimum, extended deadline) are a quiet line with dividers instead of a row of outlined chips.
- **Material: none.** A film grain over the whole site, a soft light following the mouse (both #95, out in #97) and a velvet texture on panels, reviews, the drawer and the footer (#95, out on 2026-11-15) were all taken out: the owner didn't like the result, and the velvet read as a stain. Don't bring any of them back.
- **Tests.** `tests/e2e/premium-look.spec.ts` covers balanced titles, tabular prices and the quiet campaign facts. It also checks that none of the three textures is back: no grain or mouse light on the page, even after the mouse moves, and plain panels and footer. Screenshots `test-results/premium-look/`.

## 48. Sensação premium — Details (2026-11-14)

- **Focus, selection, scrollbar.**
  - Keyboard focus is a 2 px lavender ring 3 px out with a soft halo. The halo is in `@layer base`, so a component's own glow wins.
  - Selected text is lavender at 38%.
  - The scrollbar is thin, violet on ink (`scrollbar-color`, plus `::-webkit-scrollbar`).
- **Live favicon.** While a live is on, the tab's icon shows a red dot (`public/fx/icon-live.png`).
  - `LiveBar`, which already asks `/api/v1/live` every minute while the tab is visible, points the page's icon links at it, and back to their own (kept in `data-wf-href`) when the live ends.
  - File-based icons (`src/app/icon.png`, `favicon.ico`) stay the default.
- **A share image per title.** `src/app/(site)/{filmes,series,animes,franquias}/[slug]/opengraph-image.tsx` → `src/server/og/title-image.tsx` (next/og), 1200×630.
  - The image: the title's background blurred and darkened, its poster glowing on the left, the kind, the title in Escargoth, year · runtime or seasons · two genres. Then a line: "Patrocine na live por R$ X" for a movie open to sponsorship, otherwise the synopsis, cut at 120 characters. Then the Wiski wordmark and WISKI.FUN.
  - Images are the title's own re-encoded WebPs read from the media folder (safe names only) and turned into PNG with sharp.
  - Fonts are TrueType subsets in `src/server/og/fonts`, now also written by `npm run brand:fonts`, and shipped in standalone via `outputFileTracingIncludes`.
  - An unknown or hidden title gets the site's card, never an error.
  - The pages' `generateMetadata` no longer points `og:image` at the raw background.
- **Tests.** `tests/e2e/premium-details.spec.ts`:
  - The share image: 200, PNG, 1200×630, the title's art, and a card for an unknown title.
  - The red-dot icon during a live.
  - Focus ring, selection colour and thin scrollbar.
  - Screenshots `test-results/premium-details/`.

## 49. O brilho do pôster sem corte (2026-11-15)

- **The problem.** On a title page, the glow in the poster's colour (§33, the halo behind the poster) could reach past the bottom of the page's content. `.wf-detail` had `overflow: hidden`, so the glow was cut off in a straight line: a band across the page under the title. It was most visible with strong colours and a tall poster, when the title has no side panel.
- **The fix.** `.wf-detail` now clips sideways only (`overflow-x: clip`, which still prevents horizontal scrolling), so the glow fades out on its own edges. The footer sits above it (`position: relative; z-index: 1`) and keeps its own line.
- **Tests.** `tests/e2e/premium-look.spec.ts` checks the title page's overflow (clip sideways, visible downwards).


## 50. Publicar mais rápido: Wikidata, Adicionar vários, sugestão → rascunho, agendamento (2026-11-15)

Adding a movie used to mean typing about a dozen fields by hand. Four helpers now do most of it. The images and the synopsis stay with Iara.

- **Why Wikidata.** TMDB's commercial licence was too expensive. Wikidata, the database behind Wikipedia, is CC0 (public domain): free, commercial use allowed, no attribution needed. It has no posters (movie art is copyrighted everywhere), so images are still uploaded by hand.
- **Preencher com o Wikidata** (editor, drafts only). Iara searches a title and picks the right one, and the form fills in:
  - Portuguese title and original title (P1476), year (earliest P577) and runtime (P2047, in any unit).
  - ClassInd rating (P3216), genres in the catalog's words ("filme de ficção científica" → "Ficção científica"), up to 3 directors and 6 cast members.
  - The trailer (P1651): one marked as a trailer, a Portuguese one first; never a video marked as the whole film.
  - Seasons and episodes for a series or anime, with total runtime = episode × episodes. A franchise's films with their year and runtime (P527, release order).
  - Fields Wikidata doesn't have keep what was typed. "Desfazer" restores the form from before the fill.
  - The Portuguese Wikipedia's summary appears beside the synopsis as a reference. It is CC BY-SA, so it is never copied into the field.
  - The draft keeps its Wikidata id (`CatalogItem.wikidataId`, not part of revisions); it is used to spot duplicates.
- **Adicionar vários** (catalog board). One title per line, with "(2001)" or ", 2001" to pick the right version (a year inside a title, like "Blade Runner 2049", stays in the title). Up to 20 lines per round.
  - Each line is one `POST /api/v1/admin/catalog/quick-add`, so each line shows how it went: filled, "Confira: …" for what Wikidata lacked, "Já está no catálogo" (same Wikidata item, or the same title and year) or "não encontrado".
  - The pick: the exact title, then the given year. A year no result matches means not found, because a remake is a different film.
  - If Wikidata has no runtime, the draft gets a placeholder (movie 120 min) and the line says so. If Wikidata is down or the title isn't found, the draft keeps just the title and says so.
- **Criar rascunho** (Admin › Sugestões). Makes the same filled draft from a viewer's suggestion and accepts it. Every waiting suggestion of the same title is accepted and linked too (`Suggestion.itemId`).
  - The card then shows "Abrir rascunho". Running it again returns the same draft. A title already in the catalog is linked, not duplicated. Games are refused.
- **Agendar publicação** (movie drafts). Iara picks a Brasília date and time, between 2 minutes and 90 days ahead; the draft must already be complete. "Cancelar agendamento" undoes it. Scheduling isn't an edit, so the version doesn't change.
  - The worker job `catalog.scheduled` (every 30 s) publishes due drafts in order: in the planned slot if free, else the first free one. The audit row has no actor and `scheduled: true`.
  - A draft that can't go live is unscheduled, with the reason shown in the editor (`publishError`) and audited as `catalog.scheduleFailed`. That happens when it became incomplete after an edit or the catalog is full. A draft being saved at that very moment waits for the next round.
  - The board shows a scheduled draft as "Agendado".
- **Security.**
  - Only two fixed hosts are called (www.wikidata.org, pt.wikipedia.org), from the server only, with a 7 s timeout, a 12 MB cap and redirects refused.
  - Wikimedia's User-Agent rule is followed.
  - Ids are validated as `Q` + digits, and every string is sanitised and clipped to the catalog's limits. Nothing reaches the browser except through the admin API.
  - Lookups have their own rate limit (`RL.wikidata`, 60/min).
  - Tests point both hosts at a local fixture server with `WIKI_TEST_ORIGIN`, which accepts a loopback origin only.
- **Database** (`20261130120000_publishing_helpers` + reviewed `_constraints`):
  - `wikidataId` must be `^Q[1-9][0-9]{0,11}$`.
  - `publishAt` and `publishError` exist on movie drafts only, and `publishError` is at most 300 characters.
  - A trigger clears both whenever an item leaves DRAFT, whatever path it took.
- **Endpoints** (moderator + second factor, all in the authz matrix):
  - `GET /api/v1/admin/catalog/lookup?kind=&q=` or `&id=`
  - `POST /api/v1/admin/catalog/quick-add`
  - `PUT /api/v1/admin/catalog/items/[id]/schedule`
  - `POST /api/v1/admin/suggestions/[id]/draft`
- **Tests.**
  - `tests/unit/wikidata-parse.test.ts`: the fill on fixtures, and the picker.
  - `tests/integration/publishing-helpers.test.ts`: the routes, the worker and the database floor.
  - `tests/e2e/publishing.spec.ts`: fill and undo, bulk add, suggestion → draft, schedule and cancel. Screenshots `test-results/publishing/`.
  - Also fixed: `tests/integration/announce.test.ts` used a badge end date that is now in the past.

## 51. Emblema ao lado do nome (2026-11-15)

Like a Twitch chat badge: each viewer can pick one small badge that appears next to their @username across the site.

- **What can be picked** (on `/perfil`, in "Emblema ao lado do nome", saved as soon as it's chosen, with a preview of the name):
  - an event badge they claimed (its art; next to a name it uses the still first frame, so lists stay calm);
  - a conquista they earned (the earned ring with its icon);
  - for the team, their role ("Streamer", "Desenvolvedor", "Moderação", each with its own colour);
  - or "Nenhum".
- **Where it shows:** review cards (title pages, `/avaliacoes`, profiles), the "crítica mais curtida" clipping, `/ranking`, the `/u/[username]` heading and the member card on `/perfil`. Name and kind show on hover (`title`) and to screen readers. It shows only while the viewer shows conquistas and emblemas: the existing switch now reads "…no perfil público, no ranking e ao lado do meu nome".
- **Rules:**
  - Only badges the viewer has: someone else's event badge, an unearned conquista or a role a viewer doesn't hold are refused with `NAME_BADGE_UNAVAILABLE`.
  - One badge at a time.
  - A conquista can stop being earned (a refunded sponsorship, a removed review). The worker job `users.nameBadges` (every 6 h) takes it off, audited with no actor and `reason: not-earned`.
- **API:** `PUT /api/v1/me/name-badge` `{choice: {kind: none | role | emblem (slug) | achievement (id)}}` (user access, CSRF, `profile-write` rate limit; in the authz matrix). Audit `user.nameBadge` `{kind}`.
- **Database** (`20261201120000_name_badge` + reviewed `_constraints`):
  - `User.nameBadgeEmblemId` (FK to `Badge`, set null when the badge is deleted), `nameBadgeAchievement` and `nameBadgeRole`.
  - CHECKs: at most one is set; the conquista id's shape; the role badge for staff only.
  - Trigger `user_name_badge_guard`: the event badge must be claimed by this user (SQLSTATE `WF412`), and losing the staff role switches the role badge off in the same write.
  - Trigger `badge_claim_clear_name_badge`: removing a claim takes the badge off.
- **LGPD:** the export includes the choice; erasing the account clears it.
- **Tests:**
  - `tests/integration/name-badge.test.ts` (7 tests): pick and show in reviews and profile; refusals; conquista and role, one at a time, "Nenhum"; ranking, and hidden when conquistas are hidden; the worker clean-up; database floor; LGPD.
  - The authz matrix.
  - `tests/e2e/name-badge.spec.ts`: a badge created in the dashboard, claimed, picked on `/perfil`, seen on the review, the public profile and the member card, then removed; a moderator picks the role on a phone. Screenshots `test-results/name-badge/`.

## 52. Alerts say how much was given (2026-11-16)

Every sponsorship alert now shows the amount paid (the order's `totalCents`, after any discount). This covers a whole movie and a share of a series, franchise or anime campaign, including orders registered as "Já pago".

- **Overlay ("Novo patrocínio").** Under "por Fulano", a new line reads "patrocinou com **R$ 30,00**" for a movie or "contribuiu com **R$ 25,50**" for a campaign share. The figure is large and white.
- **Voice.** "Fulano patrocinou Duna com 30 reais!" or "Fulano contribuiu com 25 reais e 50 centavos para Dark!", spelled the way it should be read.
- **Chat (StreamElements bot).** "Fulano patrocinou Duna com R$ 30,00! Muito obrigada por seu apoio 🍿🎥" or "Fulano contribuiu com R$ 25,00 para Dark! …".
- **Test alert.** "Testar alerta" shows a R$ 30,00 sample.
- **Event schema.** The `new-sponsorship` event gains `amountCents` (integer, 1 to 100,000,000, or null) and `contribution` (boolean). An alert without an amount, from before this change or replayed after a reconnect, simply shows none.
- **Tests:**
  - `tests/integration/overlay-alerts.test.ts`:
    - movie amounts on stream, in the voice and in chat;
    - a campaign share;
    - "Já pago";
    - the test alert;
    - formatting: centavos, "1 real", thousands.
  - `tests/integration/overlay.test.ts`: the exact event.
  - `tests/e2e/operations.spec.ts`: a movie, a campaign share, and an old alert without an amount, one after the other. Screenshot `test-results/alert-amount-*.png`.

## 53. Bingo da live (2026-11-16)

A daily bingo about things that happen in the live chat and on stream. Signed-in viewers only.

- **The card.** On `/bingo` (menu "Mais"), a viewer with a username and an active account presses "Pegar minha cartela". The server draws 9 of the 18 items (crypto RNG, Fisher–Yates) onto a 3×3 card. One card per viewer per day; asking again returns the same card.
- **The day.** Cards and calls renew every day at **16:00 America/Sao_Paulo** (`bingoDay` in `src/lib/bingo.ts`, the same fixed −03:00 rule as the Roleta).
- **Calling items.** Only the team marks items, in **Admin › Bingo**: one button per item; press it when it happens, press again to take it back. A call that already completed someone's line can't be taken back (`BINGO_CALL_IN_WIN`). Calling twice changes nothing. Every call is audited (`bingo.call`).
- **Bingo.** A row, column or diagonal of called items. The server checks every card that has the called item, at the call. A card taken after some calls counts them, so it can win at once. One bingo per viewer per day. Places (1º, 2º…) follow the order of completion; cards completed by the same call are ordered by when they were taken. Calls and new cards update the day's `BingoRound` row first, so places are handed out one at a time.
- **Announcements.**
  - The overlay's "Novo patrocínio" widget shows a "BINGO!" alert (new `bingo` event: `@username` and place; replayed after a reconnect like sponsorships).
  - The StreamElements bot posts "BINGO! @fulano completou uma linha e é o 1º lugar de hoje! 🎉" when chat alerts are on in Overlays (once per viewer and day).
  - Only the first 3 winners of one call get their own alert; the rest are summed up in one chat line.
- **The page.** The card stamps called items and makes the winning line glow. Next to it: what was called today, and today's winners with their name badge. The page asks the server every 15 s while the tab is visible. Guests see the calls and winners and a sign-in button.
- **Ranking and conquistas.** A new "Bingo" board on `/ranking` (this month / all time), and two conquistas: "Bingo!" (1) and "Rei do bingo" (10), which can also be shown next to the name.
- **The items.** The 18 texts are placeholders ("Item N (a definir)") until the team writes them in Admin › Bingo (up to 80 characters, plain text; audited as `bingo.items`). A changed text applies to every card at once, since cards store positions.
- **Data.**
  - Tables: `BingoItem` (18 rows, seeded), `BingoRound`, `BingoCard`, `BingoCall`, `BingoWin`.
  - Migrations: `20261202120000_bingo` and `20261202120100_bingo_constraints`. The constraints keep cards to 9 distinct positions in 1…18, lines to 3, and places at 1 or more.
  - LGPD: the export includes cards and wins, and erasing the account deletes them.
- **Endpoints:**
  - `GET /api/v1/bingo` and `POST /api/v1/bingo/card` (user);
  - `GET /api/v1/admin/bingo`, `POST /api/v1/admin/bingo/calls` and `PUT /api/v1/admin/bingo/items` (moderator, second factor).

## 54. Assistidos: "Vistos fora da live" (2026-11-17)

Titles Iara watched by herself (the "Já assistiu fora da live?" button in the item editor, §42) used to be mixed with the ones watched on stream. Now they come last.

- **Order.** `/assistidos` is still one poster wall. All the titles watched on stream come first, newest first, then the off-stream ones (tagged "Fora da live"), newest first. This also applies inside each kind filter and to search results. `watchedTitles` sorts by `offStream` and then `watchedAt`. (#112 first put them in a separate section; on 2026-11-17 Iara asked for one wall.)
- **Filter.** A sixth choice, "Vistos fora da live" (`?tipo=fora-da-live`), shows only the off-stream titles, of every kind.
- **Phones.** On narrow screens (≤ 720 px) the six choices wrap onto more lines inside the control instead of scrolling.
- **Counts.** The headline count and hours still count only what was watched on stream.

## 55. Reviews on titles watched off stream (2026-11-17)

Titles Iara registered as watched off stream ("Já assistiu fora da live?", §42) have no `WatchEvent`, so their reviews were closed. They now open like any watched title: viewers can rate and review them on the title page, and their reviews show everywhere reviews do. `reviewableItem` (`src/server/reviews/read.ts`) accepts a watched title (WATCHED or ARCHIVED) that either has a `WatchEvent` or is `offStream`. A title never watched stays closed. The sign-in prompt on these pages says "Já assistiu?" instead of "Assistiu com a gente?".

## 56. Audit gate with an expiring allowlist (2026-11-17)

On 2026-11-17 a new "high" advisory for `picomatch` (GHSA-fc5q-39xc-vjpf, ReDoS on crafted extglobs) was published. It affects every version and has no fix yet, and it failed the full `npm audit --audit-level=high` step on every PR. `picomatch` is only used by build and test tooling (ESLint, Vitest, Tailwind) matching our own globs. The production audit (`--omit=dev --audit-level=low`) was clean.

- **The gate.** CI's full audit now runs `npm run audit:all` (`scripts/audit-all.mjs`). Like before, it fails on any advisory at high or critical, dev tools included, except the ones listed in `scripts/audit-allowlist.json`.
- **The allowlist.** Each entry names one advisory id and its package, says why, and has an `expires` date. After that date the advisory counts again and CI fails until it is fixed or renewed on purpose.
- **First entry.** GHSA-fc5q-39xc-vjpf (picomatch), until 2026-12-01. Remove it once Dependabot brings a fixed `picomatch`.
- **Production.** The production audit is unchanged: what ships in the image must have no advisory at all.

## 57. Editor "Ações", off-stream for published movies, live Bingo (2026-11-18)

- **Ações panel.** The movie/series editor in Admin › Catálogo now opens with an **Ações** panel above the fields. It starts with the title's state in one line ("Rascunho: ainda não está no site", "No ar · vaga 05", "Patrocinado: na fila da live"…), then lists only the actions that apply:
  - Marcar/Desmarcar assistido and "Já pago", as buttons;
  - Agendar publicação, Abrir campanha, Substituir ou liberar a vaga and "Já assistiu fora da live?", each opening in place (native `<details>`);
  - the campaign line with Prorrogar prazo / Baixar meta;
  - Excluir rascunho.

  When an action doesn't apply, its row says why instead of disappearing (e.g. "Já foi patrocinado: marque como assistido quando passar na live."). An unsaved new title shows a line saying the actions appear once it's saved. Messages from these actions show inside the panel; messages from saving still show under the form. The sections that used to sit below the form are gone.
- **Off stream, published movies.** "Já assistiu fora da live?" also works on a published movie that nobody is paying for. It leaves its slot and goes straight to Assistidos, tagged "fora da live".
  - The rule is `offStreamBlock` in `src/server/catalog/offstream.ts`, shared by the editor (`getAdmin().offStreamBlock`) and the action. A draft is always allowed. A published movie is allowed when there is no Pix pending and no order other than expired, cancelled or refunded ones. Published series, franchises and animes (they have a campaign) and anything sponsored, funded, watched or archived are refused with a reason.
  - The update is a compare-and-set on version, status and a free reservation (the same row checkout's hold updates), so a Pix started at the same moment either wins or makes this fail cleanly.
  - The date can't be before the movie went on the site. "Meta total" refreshes.
- **Bingo updates live.** Every call, bingo or item-text change publishes a small public event on Redis (`wf:bingo`: day, items called, winners). `GET /api/v1/bingo/events` (SSE, public, ≤ 5 streams per IP shared with the other public streams) passes it on.
  - `/bingo` listens while the tab is visible and re-reads `/api/v1/bingo` at once (the viewer's own card stays behind that user-only endpoint). It closes the stream when the tab is hidden.
  - Admin › Bingo listens too.
  - The poll stays as a fallback, now every 60 s.

## 59. Admin › Assistidos: "Visto em live" / "Visto fora da live" (2026-11-22)

`/admin/assistidos` lists every watched title (WATCHED, or ARCHIVED with a watch date), newest first. Each row has a two-way selector: **Visto em live** / **Visto fora da live**. It's for fixing a title that was logged the wrong way.
- **Saving.** A change saves immediately (`PUT /api/v1/admin/catalog/items/[id]/watched-place`, moderator). It is a compare-and-set on the title's version and is audited as `catalog.watchedPlace`. A failed save puts the old tag back and says why.
- **Filters.** By tag (with counts), by kind, and a search (same rules as /assistidos).
- **What changes.** Only the tag (`offStream`). The watch date, WatchEvents, sponsor and reviews stay. The live progress, member card and recap follow the tag.
- **Reviews.** `reviewableItem` now also accepts any title with a watch date, so a title moved from "fora da live" to "em live" (no WatchEvent) keeps its reviews open.

**Audit (same PR).** A new "high" advisory for `effect` (GHSA-7589-6fvf-x4pw, ReDoS in `Schema.TemplateLiteral`, versions ≤ 3.22.0) failed the full audit. `effect` only comes in through Prisma's CLI config loader (`@prisma/config`, which pins 3.20.0). An npm override now sets it to 3.22.5, the same major version; `prisma generate` and `prisma validate` work with it. The picomatch entry in `scripts/audit-allowlist.json` (§56) was removed, because the audit no longer reports that advisory. The allowlist is now empty.

## 60. Assistidos: the kind tabs show only titles watched on stream (2026-11-22)

On `/assistidos`, the Filmes, Séries, Franquias and Animes tabs now list only titles watched on stream. Titles tagged "Visto fora da live" appear only under "Vistos fora da live", and at the end of "Todos" (unchanged since §54). The headline count was already live-only.

## 61. Christmas pattern and Santa hat from Iara's references (2026-12-12)

- `public/seasonal/natal.svg` is traced from Iara's pattern (cookies, stockings, candy canes, snowflakes, stars and dots). It is one seamless repeat tile drawn as a single white path at `fill-opacity` 0.2, so it reads as a translucent white print on the dark background.
  - How it was made: the red shapes were masked, the repeat period was found by pixel difference, the seam was closed, and the result was vectorised with potrace.
  - The SVG has no `<style>`, so the CSP still holds.
- The Natal theme sets `--season-tile-size` (600 px wide, 380 px on phones). The other seasons keep the 260 px default through the `var()` fallback.
- The hat next to the logo is now Iara's picture, `public/seasonal/natal-gorro.png` (108×128, trimmed, no metadata), drawn by `SeasonBadge` through `@/components/Img`. The old inline SVG hat is gone.
- In the same release, `cross-spawn` is pinned to 7.1.2 through `overrides`. Three Windows advisories (one critical, two high) published for 7.0.x were failing the audit gate. It comes in only through ESLint and Prisma's dev tooling.

## 62. Title pages: full-window background, a wide sponsor panel, "Novo" tags (2026-12-12)

- **Background**: on every title page (movies, series, franchises, animes), `.wf-detail__art` and its shade are `position: fixed; inset: 0`. The background covers the whole window and stays put while the page scrolls. The shade is a little darker at the bottom, so text and the reviews below stay readable over it.
  - Both layers ignore the pointer. Whatever follows the article (the reviews) is `position: relative; z-index: 1`, like the footer, so it paints above the article's layer and isn't covered by the fixed shade. The reviews e2e caught it: the shade intercepted the clicks.
  - Title pages fade in without the 8 px rise (`.wf-tab-enter:has(> .wf-detail)`). A transform would make the template's wrapper the containing block of the fixed background, and the background would jump when the animation ends.
- **Sponsor panel** (the open Pix checkout only, `data-checkout="movie"` on the article):
  - From 1280 px the panel takes 42 % of the window and reaches out to 28 px from its right edge, past the page's usual margin. At 761–1279 px it gets a full row under the synopsis.
  - The panel is a size container (`sponsor`). `MovieCheckout` groups the form into the tiers, "sum" (cupom and total), "who" (order and message) and "pay" (choices, legal acceptance and the Pix button).
  - Layouts by panel width:
    - Under 480 px: one column, in the old order.
    - From 480 px: two by two (tiers | sum, then who | pay).
    - From 860 px: the tiers side by side across the top and three columns below. At 2560×935 the whole form, the Pix button included, fits in the window without scrolling.
  - `BuyerFields` is now `ContactFields`, `MessageField` and `ConsentFields`. The contribution form still uses all three in a single column.
- **"Novo"**: `PublicItem.isNew` is true for a week after `publishedAt` (`NEW_FOR_MS`, computed on the server). The movie grid shows a white tag with bold black "Novo" in the poster's top-left corner. A reserved movie shows "Reservado" instead.
- **Christmas pattern**: 10 % white (it was 20 %).
- **Browser tests**: the e2e stack now opens the checkout with obviously fake Mercado Pago settings, built at runtime and never contacted, so the panel's layout is tested. Cloudflare's script can't load there, so the panel shows the "verificação anti-robô" notice in the screenshots.

## 63. Design audit polish (2026-12-12)

A review with the design skills from Soares's article: impeccable (audit and polish playbooks), make-interfaces-feel-better, Vercel's Web Interface Guidelines, Emil Kowalski's break-ui, fix-layout-shift and review-animations, and revenue-centric-design for the checkout. The pinned versions, the house rules and the scores are in the private WSK project. Pages: Filmes, a title page with the checkout, Cronograma, Fila and Assistidos, on desktop and phone.

- **Hero arrows stay put.** On wiski.fun, "Próximo filme" moved by up to 80 px from slide to slide, because each slide's logo, title, synopsis and price had their own height. Pressing it twice missed the button. Now every slide has the same height:
  - the title box reserves the logo's height and sets the title at its bottom;
  - the synopsis keeps three lines (two on very short screens);
  - the meta row stays on one line and long genres end in "…";
  - the price line keeps two lines (three on phones).

  The extra space comes out of the gap above the arrows, so the hero still fits the first screen at every size `viewports.spec.ts` checks. The reserved title box also removes the shift when a logo loads late.
- **"Gerar Pix" says what is missing.** It used to stay grey until the e-mail, the terms and the anti-robot check were all done, and gave no reason. Now it is disabled only without a valid price or while a request is in flight.
  - On press, `missingBuyer` puts a message next to the e-mail ("Informe o e-mail…") and under the terms, and the focus moves to the first one. A message goes away when its field is fixed.
  - A pending anti-robot check gets its own line.
  - This applies to both the movie checkout and campaign contributions. The server still checks everything.
- **44 px touch targets on phones** (`pointer: coarse` or ≤ 760 px): `.wf-iconbtn`, `.wf-btn--sm`, `.wf-seg a`, and the filter menus (44 px everywhere). "Ver mais" gets an invisible 44 px hit area, so nothing moves.
- **Copy buttons keep their width.** `SwapLabel` stacks both labels in one grid cell ("Copiar código Pix" / "Copiado ✓"), with the unused one hidden.
- **Hover lift only under a mouse.** `.wf-btn--neon` and `.wf-links__btn` lift inside `(hover: hover) and (pointer: fine)`, so a tapped button doesn't stay raised on a phone.
- **Fields.** E-mail and coupon have `spellcheck` off, and the inputs have `name` attributes (email, nickname, message, coupon, legal) for autofill.

## 64. Look changes from the design audit (2026-12-12)

Iara chose all five look changes the audit suggested:

- **No small all-caps labels above headings.**
  - Removed "FILME" (and the kind on series, franchise and anime pages), "CAMPANHA EM DESTAQUE" and "PALETA". The swatches keep their `aria-label`.
  - Cronograma's "PRÓXIMA LIVE" became plain text in the date line ("Próxima live: sábado, …").
  - The order page's "PATROCÍNIO · CODE" label moved under the title in sentence case (`.wf-order__ref`).
  - `.wf-kicker`, `.wf-soon__eyebrow` and `.wf-palette__label` are gone.
- **No glow on heading text:** `.wf-h1`, the hero title, Em breve, the profile name, the 404 title, the pop-up title and the recap headings. Glows on buttons, panels, the logo, the active nav item and numbers stay.
- **Drawn icons instead of glyphs:**
  - new `IconFlag` and `IconLock`, plus `IconCheck` and `IconClose`;
  - they replace "Meta atingida ✓", the marathon trail's ✓ and 🏁, "Copiado ✓" and the pop-up's ✕;
  - `.wf-ico` sizes an icon to the text;
  - the pop-up's close button is now 44 px.
- **Payment line:** a padlock and "Pagamento via Pix pelo Mercado Pago" under "Gerar Pix", in both checkout forms.
- **Optional fields folded:**
  - `ExtrasFields` puts "Seu nome na live" (guests) and the message behind "Adicionar nome e mensagem (opcional)", or "Adicionar mensagem para a live" when signed in.
  - It opens on its own when either field has a value or an error, and opening moves the focus to the first field.
  - `NameField` is split out of `ContactFields`.

## 65. The payment panels stay lavender (2026-12-12)

Iara: the whole payment section keeps the house purple, whatever colours the page. Under Christmas, "Gerar Pix" had a red ring and glow, and the panel a red border, from the poster's main colour on "A Epidemia".

- `.wf-panel--pay` marks the sponsor panel, the contribution panel and both panels of the order page.
- Season glows: the panel sets the glow tokens (`--glow-sm`, `--glow`, `--glow-strong`, `--text-glow`) back to the house lavender (`--glow-brand*` in `tokens.css`). Everything inside follows: the Pix button, the selected tier and the panel itself.
- Poster colour: the title-accent rules in `keepsakes.css` skip `.wf-panel--pay`. The panel border and the Pix button stay lavender, while the poster's colour still tints the rest of the title page.

## 66. The Oscar page (2026-12-12)

Iara asked for an Oscar countdown tab using her statuette picture, with a board below it listing every category and its contenders, styled like her reference slide (black cards with a thin gold edge, a golden statuette, the category name in caps).

- **Page `/oscar`** (`src/app/(site)/oscar/page.tsx`, `src/styles/oscars.css`):
  - The hero is her picture (`public/oscars/hero.webp`, re-encoded from 2560×1440).
  - It shows "Oscar 2027", the 99th ceremony on Sunday, 14 March 2027 at 20h Brasília (19h ET = 23:00 UTC, because US daylight time starts that day), and the countdown (`SoonCountdown`, in gold).
  - While no category has contenders, it says when nominations come out (21 January).
  - After the start time, the countdown is replaced by "A cerimônia já começou. Confira os vencedores abaixo."
- **Board:**
  - "Categorias" with a gold gradient line, a short lead text, and a grid of 24 category cards (5 / 4 / 3 / 2 columns).
  - Each card shows the golden statuette (`public/oscars/estatueta-dourada.webp`, from the PNG Iara sent on 2026-12-12, with alpha), the category name, an optional note, and the contenders ("Name" and "Work").
  - The winner is in gold with a "Vencedor" tag.
  - A card with no contenders says "Indicados em 21 de janeiro".
- **Data** (`src/lib/oscars.ts`, `src/server/site/oscars.ts`):
  - The board is stored in the AppSetting `oscars`; the defaults cover the 24 categories of the 99th edition.
  - Text is sanitised by `plainText`, and a category has at most one winner.
  - Saves are a compare-and-set on `updatedAt`. A stale save answers 409 `OSCARS_CHANGED`.
  - Saves are audited as `oscars.update` with counts only.
- **Admin › Oscar** (`/admin/oscar`, `OscarsPanel`, `GET`/`PUT /api/v1/admin/oscars`, moderator with the second factor):
  - The ceremony date and time (Brasília), the nominations day, and per category the name, a note, and one contender per line ("Nome — Filme"), with a leading `*` for the winner.
  - Shortlists come out on 15 December 2026 and nominations on 21 January 2027; they are filled in here.
- **Tab:**
  - "Oscar" (trophy icon) sits in the header bar after Cronograma until 15 March 2027 15:00 UTC (`OSCARS_BAR_UNTIL`), then moves into "Mais".
  - On phones it is in "Mais".

## 67. Fila search, aligned rows, the new statuette (2026-12-12)

- **Agenda da Live › Fila:**
  - Rows now put the session picker and the button in two fixed columns (`.wf-ops-actions--queue`), so they line up from row to row whatever the button says ("Agendar", "Agendar episódios", "Agendar filme"). A "Topo da fila" / "Prioridade" pill sits on its own line above them.
  - A search box beside "Ordenar" filters the Fila. Every word must appear, ignoring case and accents, in the title, the sponsor's name, the order code or the message (`searchQueue`, `src/lib/admin/agenda-sort.ts`).
  - When nothing matches, the Fila says "Nada na fila com “…”".
- **Oscar:**
  - The category cards use the golden statuette PNG Iara sent (`public/oscars/estatueta-dourada.webp`; a new name, so caches pick it up).
  - The hero is taller (`clamp(520px, 80vh, 880px)`) and its bottom fade starts later, so the whole statuette and its base show.

## 68. A minimal live player, the Twitch button, Oscar save in the dates row (2026-12-12)

- **"Ao vivo agora"** (`TwitchLive.tsx`, `ops.css`):
  - The marquee lights are gone (`src/lib/marquee.ts` and its styles removed).
  - The player has a thin lavender edge and a soft lavender glow. The live dot is lavender too.
  - Season themes leave it alone: `.wf-twitch` pins `--glow*` to the house lavender (`--glow-brand*`), sets `--text-glow: none`, and the frame, play button and dot use fixed lavender values.
- **"Abrir na Twitch"** follows Iara's reference:
  - a lavender button (`#b3a1dd`) with rounded corners and a soft lavender glow;
  - white text;
  - the Twitch glyph in deep purple with a white bubble, reusing the Simple Icons path the Links page already uses.
- **Admin › Oscar:**
  - "Salvar quadro do Oscar" sits in the dates row on the right (`.wf-oscars-admin__top`). It fills the rest of the row, up to 28 rem.
  - It no longer follows the scroll (it was sticky).
  - On narrow screens it wraps under the dates.

## 69. Oscar guesses and their ranking (2026-12-13)

How many contenders: the Academy names 5 nominees in every category and 10 for Best Picture (24 categories at the 98th; the 99th keeps them). From the 99th, one actor can be nominated twice in the same category.

- **Nominee ids:**
  - Every nominee on the board has an id (`[a-z0-9]{1,16}`), and guesses point at it. Name and film are not enough, since one actor may appear twice.
  - Admin › Oscar keeps ids across edits (`assignNomineeIds`): the same name and film keep their id; if the list keeps its length, a changed line keeps the id of the line it replaced (a fixed typo); new lines get random ids.
  - Boards saved before ids get `n1`, `n2`… on read.
  - The save refuses repeated ids in a category.
- **Admin › Oscar:**
  - Each category shows "Indicados (x de 5)" (10 for Melhor filme).
  - A "Vencedor" select picks the winner. It writes the `*` into the list, and the `*` still works by hand.
- **Guesses** (`OscarGuess`, `src/server/oscars/guesses.ts`, `PUT /api/v1/oscar/guesses`, access `user`, rate limit `oscar-guess`):
  - A signed-in viewer with a username and an active account taps the nominee they think will win. Tapping another one changes the guess; tapping the same one takes it back.
  - There is one guess per viewer, category and edition.
  - Guesses open per category once it has nominees. They close for everyone when the ceremony starts (`ceremonyAt`), and for a category as soon as its winner is marked.
  - Refusals:
    - 409 `OSCAR_NO_NOMINEES`, `OSCAR_CATEGORY_DECIDED`, `OSCAR_GUESSES_CLOSED`;
    - 409 `ONBOARDING_REQUIRED`, 403 `ACCOUNT_SUSPENDED`;
    - 422 for a nominee from another category;
    - 404 for an unknown category.
  - The constraints migration checks the edition, the category key and the nominee id format.
  - The LGPD export lists the guesses, and account deletion erases them.
- **Page:**
  - A line above the board says how many categories you guessed, or asks a guest to sign in, or someone without a username to choose one.
  - The picked nominee is outlined in gold with "Seu palpite".
  - Once a category has a winner, the card says "Você acertou" or "Não foi dessa vez".
- **"Ranking dos palpites"** (below the board):
  - It shows nothing until the first winner is marked, only how many people guessed.
  - After that, each right guess is a point, and equal scores share a place (1, 1, 3). It shows the top 20 and "Você: n acertos · kº lugar".
  - It ranks the same people as /ranking: active, with a username, ranking not turned off in Perfil, not the streamer. Someone out of the ranking still sees their own score.

## 70. Watched titles on the right live; lives that never happened (2026-12-15)

Iara reported problems with Medo da Chuva, Fallout and Gatos de Rua: some were marked as watched but still in the Fila, and some gave an error when clicked. A read-only look at the production rows showed three causes.

- **"Marcar como assistido" kept the live it was booked on.** Medo da Chuva was booked on a 22 Nov live that nobody started or cancelled. Marked watched on 13 Dec, its order became COMPLETED *on that live*, so the agenda showed it as "Assistido" on a live that never happened, with its minutes still booked.
  - `completeInTx` now records a title marked watched in the dashboard on the live that is on now, or else on no live: the order and campaign move, and the WatchEvent follows.
  - It recomputes the booked minutes of the lives involved.
  - "Desmarcar assistido" frees the minutes of the live the order was on.
- **An open campaign broke the click.** "Marcar como assistido" accepted a series or franchise whose campaign was still open. That is the second Fallout: slot 13, nothing raised. The database's `camp_funded` check refused it, so the click ended in an error.
  - The server now answers 409 "A campanha deste título ainda não atingiu a meta…".
  - The title editor shows that line in place of the button.
- **Lives nobody started or cancelled vanished.** The agenda loads lives from three days ago on, so an older live still planned dropped out of sight with what was booked on it. Medo da Chuva was on the 22 Nov live; Fallout's leftover T1 · E8 is on the 23 Nov one. Neither could be reached from the Fila nor completed.
  - The admin agenda (page and `GET /api/v1/admin/live`) now also loads every planned live whose start has passed (`staleBefore`). Twelve hours after its start it is flagged (`stale`) with a note asking to cancel it if it did not happen.
  - Cancelling a live now also takes off it any watch history recorded on it: orders already COMPLETED, campaigns WATCHED, WatchEvents. Each title keeps its watch date, on no live.
- **Fila:** a funded series or franchise with episodes already watched gets "Já terminou? Marcar o fim". Before, a last part marked with plain "Concluído" (not "Concluído · fim da série") left it in the Fila with no way out there. That is the first Fallout: season 1 watched through E8 on 13 Dec, campaign still FUNDED.
- **Gatos de Rua** was consistent when checked: marked watched on 15 Dec at 01:26, campaign WATCHED, nothing left in the Fila.

## 71. Aniversários (2026-12-18)

- **What:** Iara's team marks viewers' birthdays, and the community sees the next ones.
- **Data:** only the day and the month, never the year. They are set and removed only by the team; people can't set their own (Iara's choice).
- **Admin › Aniversários** (`/admin/aniversarios`, moderators and up):
  - The team types `@nome`, the day and the month to set or replace a birthday ("Salvar aniversário"), and can take one off ("Tirar").
  - The list shows everyone with a birthday, next first: "hoje", "amanhã", "em n dias". Suspended accounts are marked as not shown.
  - API: `GET`/`PUT /api/v1/admin/birthdays`. `PUT {username, date: {month, day}}` sets; `date: null` removes.
  - Audited as `birthday.set {changed}` and `birthday.remove`, targeting the user.
  - A day that doesn't exist is refused (422; 29 February is fine), and so is an unknown username (404 `USER_NOT_FOUND`).
- **Public tab "Aniversários"** (`/aniversarios`, in "Mais" on desktop and phone, cake icon):
  - Today's birthdays come first, larger, under "Hoje". The rest follow month by month from now for a year: avatar, @nome with its badge, the date, and "amanhã" when it's tomorrow.
  - Only active accounts with a username are listed.
  - "Today" is in São Paulo time. 29 February counts on the 28th in years without it.
- **Data model:** table `Birthday` (`userId` PK, `month`, `day`), with a reviewed CHECK in `20261218120100_birthdays_constraints` that allows only real dates and has no year column. It is in the LGPD export and goes with the account.

## 72. Guia de Winden: the second season (2026-12-18)

- **`/guias/dark?t=2`:** a "1ª temporada | 2ª temporada" switch at the top of the guide.
  - Season 2 has its own 8 episodes (German titles) and its own eras, unlocked by episode: 2020, 2053 and 1921 from episode 1, 1987 from episode 2, 1954 from episode 3.
  - It adds new places: the church (1921, 1954), a psychiatric clinic (1987) and the bunker (2020, from episode 4).
  - It adds new people (Inspetor Clausen, Adam from episode 4, Hannah in 1954 from episode 7…), and its own "Com spoilers" list, closed and kept out of the page until opened.
  - It assumes the whole first season was watched, so first-season facts (the stranger is adult Jonas, Mikkel grew up as Michael) are fair game. Nothing of the second season shows before its episode.
- **Sources:** the gates follow the official episode synopses and are set late where sources disagree. Season 2 runs 21–27 June 2020 and the same days in 1921, 1954, 1987 and 2053.
- **Episode memory:** each season keeps its own episode in the browser. Season 1's key is unchanged; season 2's is `wf:guia:dark:t2:ep`. The address carries `?t=2&ep=N`.
- **Code:**
  - The gates moved to `src/lib/guides/dark-core.ts` (`seasonTools`), shared by `dark-s1.ts` (unchanged data and exports) and the new `dark-s2.ts`.
  - The map draws the plant as a building site in 1953 and 1954, leaves it out in 1921, and shows it cold and fenced, with no steam, in 2053.
  - New map icons: church and bunker.
- **Photos:** Admin › Guia de Winden lists both seasons' slots ("1ª temporada · 2019", …, "2ª temporada · 1921"). Season 2 years never clash with season 1's, so slots stay "<person>:<era>" and the database CHECK is unchanged.

## 73. Movies are crowdfunded (2026-12-18)

- **What:** a movie is no longer paid for by one person. Like a series, it has a campaign ("Vaquinha do filme"), anyone chips in any whole-real amount from R$ 5, and the movie enters the Fila when the goal is hit (Iara's choices: "like series", queue jumps dropped for movies).
- **The campaign opens with the first contribution**, not when the movie is published, so 50 movies don't all pause on the same day:
  - goal = the movie's price at that moment (by runtime, or the manual price), rounded up to whole reais (`movieGoalCents`) so whole-real contributions can reach it exactly;
  - deadline = 30 days from that contribution (`DEFAULT_CAMPAIGN_DAYS`);
  - it is created in the same transaction as the contribution's order (`openMovieCampaignInTx`, `INSERT … ON CONFLICT DO NOTHING` on the unique `itemId`, so two first contributions at once share one row; only the one that made it audits `campaign.open`). A Pix that then fails to be created leaves the campaign open with nothing raised.
  - `Campaign.openedById` is now nullable (migration `20261218130000_movie_campaigns`): a campaign opened by a viewer's contribution has no opener; a "Já pago" records the team member.
  - Before that, the movie's page shows the campaign it would open (`id: null`, the goal, nothing raised, "Faltam 30 dias").
- **Checkout:**
  - New route `POST /api/v1/movies/[id]/contributions` (same rules as a campaign contribution: guests, Turnstile, `Idempotency-Key`, never above what is left). `createContribution` takes `{ campaignId } | { movieId }`.
  - `POST /api/v1/sponsorships` answers **409 `MOVIE_CROWDFUNDED`**. `createMovieOrder` stays for Pix orders created before the change (they still settle, expire and refund the same way) and for the tests; the quote route stays too. The single-payment form (`MovieCheckout`) and its wide layout are gone.
  - A movie with a single-payment Pix still pending takes no contribution until it expires (`CAMPAIGN_CLOSED`).
  - Vouchers and queue jumps only ever applied to movie orders, so they no longer apply to anything new.
- **Goal hit:** the campaign becomes `FUNDED` and the movie `SPONSORED` (the `ci_status_kind` check keeps `FUNDED` for series and franchises; `fundedItemStatus(kind)` in `src/lib/catalog/kinds.ts`). Every place that funds a campaign (payment approval, "Já pago", accepting a NEEDS_ATTENTION order, lowering the goal) uses it, and every place that un-funds one (refund, undoing a "Já pago") reverts `FUNDED` or `SPONSORED` to `ACTIVE`.
- **Deadline:** a passed deadline pauses it ("Contribuições pausadas"); Iara extends it or lowers the goal in the movie's editor, as for a series.
- **"Já pago" for a movie** is a contribution now: up to what is left of the goal (the whole goal while nobody contributed, and it opens the campaign). Only the whole goal puts the movie in the Fila.
- **Fila and Agenda:**
  - A funded movie is a `CAMPAIGN` entry in the Fila, ordered by `fundedAt` (no tier).
  - It is booked whole ("Agendar", like a paid movie), not in parts: its runtime counts on the session (`campaignMinutes`, `bookedOn` includes `SCHEDULED`/`WATCHED` movie campaigns), with the same capacity guard; "Tirar da sessão", "Mover para outra live", "Agora assistindo" and "Concluído" work as for a paid movie.
  - `completeInTx`/`uncompleteInTx` take the campaign branch for a movie with a campaign; "Desmarcar assistido" puts it back as `SPONSORED`, with its campaign `FUNDED`, and gives the live its minutes back.
  - The public Fila, the title page's queue card, the progress block and "Meta total" count crowdfunded movies.
- **UI copy:** the movie button is "Contribuir" (→ `#contribuir`); the hero line reads "Vaquinha: meta de R$ 20,00 · qualquer valor a partir de R$ 5", then "R$ 12,00 de R$ 20,00 · …"; a funded movie shows "Meta atingida". Movies one sponsor paid before keep "Patrocinado por …". The quick-amount buttons are 44 px tall on phones.

## 74. Faster pages (2026-12-19)

Measured first on the production build with the dev seed (`scripts/perf/measure-pages.mjs`, `scripts/perf/load-pages.mjs`), then changed what the numbers pointed at.

- **What the numbers said:**
  - One visitor at a time, every public page already answered in 15–50 ms; each request cost 5–35 database round trips. Five of them came on every page from the header and layout (live status ×3, season ×2), and a title page read the title twice (metadata + page, about 13 queries each).
  - The time goes when visitors arrive together (a raid, a link in chat): 30 at once on the same page took 0.5–1.6 s each.
  - Every public query already has a usable index (checked with `EXPLAIN (GENERIC_PLAN)` and `enable_seqscan = off` for each query the pages send). The few that scan are on tables of a handful of rows (price rules, legal texts, goals, games), so **no index was added**.
  - Images were already AVIF + WebP at several widths, lazy below the fold, content-hashed and cached for a year. One leak: the Filmes hero warmed its neighbours' backdrops as WebP at the wrong width, a file the browser then never used.
  - A slower AVIF encoder (effort 5–7 instead of 3) saves only 2–8 % per file for 4–10× the upload time: kept at 3.
- **Public data cache** (`src/server/cache/public.ts`, `publicCached`):
  - The reads that are the same for every visitor stay in memory for `PUBLIC_CACHE_SECONDS` (unset: 5 s in production, off in development and tests). Wrapped: live status and schedule, Fila, Cronograma, releases, season and home popup, the catalog lists and title pages, watched titles and progress, rankings, ratings, open badges, the queue card, the checkout's shared part (§88), the total goal, links, the supporters' wall and the next birthdays.
  - One load per key at a time: visitors arriving together share one query.
  - Each caller gets its own copy (`structuredClone`), so nothing a page does to its data reaches the next visitor.
  - Failures are not kept. A call that pins the clock (a Date argument: tests, jobs) always reads the database.
  - **Every `audit()` empties it**, at once and again 1 s later (after the surrounding transaction commits). The team sees its own edits immediately; changes made by the worker (payment jobs, deadlines) show within the few seconds.
  - Within one render the same call is shared even with the cache off (React `cache`): a title page reads its title once.
  - Not cached: anything about the visitor (session, likes, own suggestions or bingo), and anything a write decides on (checkout reads its own rows).
  - The browser tests run with it off (`PUBLIC_CACHE_SECONDS=0`), since they edit the database and reload at once; `E2E_PUBLIC_CACHE_SECONDS` turns it on to measure.
- **Result** (same build, 30 visitors at once for 8 s on each page, straight to the app):

  | page | cache off | cache on (5 s) |
  |---|---|---|
  | Filmes `/` | 33 req/s, p95 1 599 ms | 74 req/s, p95 541 ms |
  | `/fila` | 52 req/s, p95 740 ms | 133 req/s, p95 342 ms |
  | `/cronograma` | 52 req/s, p95 767 ms | 115 req/s, p95 366 ms |
  | a title page | 55 req/s, p95 731 ms | 116 req/s, p95 356 ms |
  | `/ranking` | 48 req/s, p95 743 ms | 137 req/s, p95 297 ms |
  | `/avaliacoes` | 61 req/s, p95 641 ms | 86 req/s, p95 458 ms |

  Database round trips per request: Filmes 32 → 5, a title page 28 → 3, Cronograma 35 → 11, `/contato` 5 → 0 (measured over 5 requests, so one refill is spread over them).
- **Images:** the hero warms its neighbours with `<link rel="preload" as="image" type="image/avif">` at the hero's own `sizes` (`HERO_SIZES`), the file the next slide really shows; a browser without AVIF skips the hint.
- **nginx:**
  - `/fx/`, `/seasonal/`, `/oscars/` and `/sounds/` (decorations and sounds, answered by the app with `max-age=0`) now get one day of browser cache plus a week of stale-while-revalidate. Their names stay stable when the art changes, so not immutable.
  - The access log gains `"urt"`, the app's share of each request.
- **Measuring in production:** `sudo /opt/wiskiflix/scripts/ops/slow-pages.sh [24h|7d] [top]` reads nginx's log and prints, per route (slugs, usernames, order codes and ids grouped), requests, 5xx, p50, p95, max, the app's p95 and the average size. Static files, images and the live streams are left out. Docker keeps about 30 MB of nginx log, so "7d" means as far back as that goes.

## 75. Admin: navegação nova (2026-12-19)

Iara's request after the mockups on the WSK canvas ("Painel Wiski — navegação nova"): build them, with the money group named "Financeiro".

- **Menu grouped by task** (`src/lib/admin/nav.ts`, `AdminNav`): Hoje, then Live (Modo ao vivo, Agenda, Chat, Overlays, Roleta, Bingo, Subathon), Catálogo (Filmes, Séries, Franquias, Animes with their counts, Assistidos, Estreias, Guia de Winden), Financeiro (Pedidos, Cupons, Metas), Comunidade (Moderação, Sugestões, Pessoas, Aniversários, Emblemas, Contato), Eventos (Oscar, Jogos), Site (Aparência, Links, Media kit, Análise) and Sistema (Configurações, Auditoria).
  - Each group folds open and closed. A closed group shows its pending count, or what it holds. The group of the page you're on is always open.
  - Which groups are open is kept in the `__Host-wf-admin-nav` cookie (ids joined by `.`, `-` for none; no cookie: Live, Financeiro and Comunidade). The server reads it (`adminNavState`), so the menu renders the same way and nothing jumps.
  - Oscar leaves the menu 30 days after the ceremony (`ceremonyAt` of the Oscar board); search still finds it.
  - It replaces `OpsNav` and the separate catalogue list. Group names are buttons in sentence case: no small-caps labels.
  - A unit test fails if an `/admin` page is missing from the groups, or listed twice.
- **Hoje** (`/admin/hoje`; `/admin` now opens it):
  - "Precisa de você" lists what waits, with one button each: orders needing attention, campaigns about to pause (3 days or less) or paused, reviews to moderate, suggestions, Roleta prizes and unread contact messages.
  - Next to it: the live that's on, or the next one, with its booked time and titles, plus the Fila count and the oldest wait.
  - Read-only (`todayOverview`); every button opens the section that acts.
  - The new badge `campaigns` joins the others (`opsCounts`); the Hoje badge is their total.
- **Quick search** (`AdminSearch`, Ctrl+K or ⌘K, or the search button):
  - Sections by name, group or keyword, matched in the browser without accents.
  - Titles (original title too) and people by `@username`, from `GET /api/v1/admin/search?q=` (moderator, `RL.admin`, in the authz matrix).
  - Arrows choose, Enter opens. A title opens its editor (`/admin/catalogo?tipo=…&item=…`); a person opens Pessoas filtered (`/admin/pessoas?q=…`, new).
- **Modo ao vivo** (`/admin/ao-vivo`): the live that's on (else the next one) with the Agenda's own buttons (start, "Agora assistindo", "Concluído"…), the shortcuts (Roleta, Bingo, Overlays, Agenda) and the chat panel. `AgendaBoard liveOnly` hides the new-session form, the Fila and the days off.
- **The way back:** every page under the menu shows "Hoje › group › page" above its title.
- **Tablet and phone:**
  - Below 1200 px the sidebar becomes a bar (logo, search, "Menu"), and "Menu" opens every section in a side sheet.
  - At 760 px and below, a bar at the bottom holds Hoje, Agenda, Pedidos, Moderação (with their counts) and "Mais", which opens the same sheet. Buttons are 44 px tall.
- **Fix found on the way:** the catalogue counts had no Animes entry, so the menu read "/20". `adminCounts` now starts every kind at 0.
- **Not in this release:** searching orders by code (the Pedidos board has no code filter yet), and actions inside the search (like "Marcar como assistido", from the mockup), so nothing changes without the section's own confirmation.
- **Fix (2026-12-20):** in Modo ao vivo, a notice from the live card ("Agora na live: feito.") was a cell of its own in the page grid, so it took the left column and pushed the card right and the shortcuts down. The board is now one grid cell, and in live mode the notice shows under the card, so its buttons never move under the pointer.

## 76. Alert voice: ElevenLabs (2026-12-20)

The OBS alert voice went quiet after the Google Cloud refund. Cloud Text-to-Speech needs billing linked even inside the free tier, so Google answered with an error and only the chime played. The user asked to switch to ElevenLabs.

- **ElevenLabs first** (`src/server/overlay/alerts.ts`, `synthesize`): with `ELEVENLABS_API_KEY` set, the voice comes from `POST https://api.elevenlabs.io/v1/text-to-speech/{voice}` (`xi-api-key` header, MP3 44.1 kHz 128 kbps, 8 s timeout). Google (`GOOGLE_TTS_API_KEY`) becomes the fallback when ElevenLabs is unset or fails. Both unset: chime only, as before.
- **Voice and model** (Admin › Overlays, saved with the alert settings and audited):
  - The voice menu lists the voices in the ElevenLabs account (`elevenVoices`, `GET /v1/voices`, cached 10 minutes in Redis), so a Brazilian voice added under "My Voices" or made with Voice Design shows up. "Automática" uses the first voice of the account. On the free plan, Voice Library voices can't be used through the API.
  - Model: "Mais natural" (`eleven_multilingual_v2`, 1 credit per character, reads the language from the text) or "Econômica" (`eleven_flash_v2_5`, half the credits, sent with `language_code: 'pt'`).
  - The Google voice menu stays as "Voz reserva (Google)" when both keys are set.
  - Settings saved before this change get the defaults (automatic voice, Multilingual v2).
- **Why it went quiet:** the last failure (provider, ElevenLabs' own code such as `quota_exceeded`, or the HTTP status) is kept in Redis for 7 days and shown in pt-BR in Admin › Overlays. It also shows when Google read the alert instead. It clears when the first provider works again. Clear pt-BR messages (2026-12-20, #147) for the cases met while setting it up: `payment_required` (a Voice Library voice on the free plan), `api_key_id_used_as_api_key` (the key's ID pasted instead of the `sk_` key) and `missing_permissions` (which permission does what). The logs keep `tts failed` / `tts failed, fallback used` with the same fields.
- **Setup:** create an API key at elevenlabs.io (Developers → API keys) with "Text to Speech" access and "Voices: read". Put it in `/etc/wiskiflix/app.env` as `ELEVENLABS_API_KEY`, restart with `scripts/ops/compose.sh up -d`, choose the voice in Admin › Overlays and press "Testar alerta". The key stays on the server (`check:bundle-secrets` lists it).
- **Licensing:** ElevenLabs' free plan (10,000 credits a month) is non-commercial and needs attribution. Sponsor alerts on a monetized stream need a paid plan (Starter or above).

## 77. Seasons beyond the goal (2026-12-20)

The agenda used to refuse a season above the series' "Nº de temporadas (meta)" (Dark had 1, so T2 · E1 couldn't be booked). To keep the system simpler, the user asked for the agenda to accept any season:

- `src/server/live/segments.ts` no longer checks the season against `seasonCount` (the input still limits it to 1–99).
- In the agenda's "Agendar episódios" form, the season field goes up to 99. When the chosen season is above the goal's count, a hint says so ("A meta cobre 1 temporada. Esta vai além dela, e pode ser agendada normalmente.") without blocking.
- `seasonCount` still only feeds the goal formula when a campaign opens.

## 78. Home page: carousel or grid (2026-12-21)

The user asked for a button that switches the home page between its two formats with a smooth animation and no loading, approved the sketch (WSK, "Wiskiflix homepage view switch") and said to build it.

- **One format at a time** (`HomeFormats`): the hero carousel, or "Filmes disponíveis" (the grid used to sit below the carousel). The switch, "Carrossel | Grade", sits at the same place in both: under the header's right end; on phones, icons only, on the logo's row. Up to 1000 px wide it shows the icons only, so it never reaches the hero's text.
- **What opens first** (`initialHomeView`, `src/lib/catalog/home-view.ts`): the carousel; then the visitor's last choice, kept in the `__Host-wf_home_view` cookie (`carrossel` or `grade`, one year, nothing personal) and read by the server, so nothing flips after the page arrives. A link with a filter or sort (`/?genero=…`) always opens the grid.
- **The animation:** both formats are in the HTML. On a switch, copies of the posters fly from their place in one format to their place in the other (`transform` and `clip-path` only, 640 ms, leaving 22 ms apart from the current movie outwards), the rest cross-fades, and the real cards take over underneath. A movie that isn't on the rail comes from (or goes) just past its nearest edge. Pressing the switch mid-flight turns the posters around from where they are. The carousel keeps its movie. With reduced motion the format just changes.
- **No loading:** the other format's first posters (18 in the grid; the whole rail, the backdrop and the logo for the carousel) are fetched once the page is idle, or when the pointer or the focus reaches the switch if the visitor saves data. The grid's posters now ask for the same files as the carousel's (`sizes` 220 px), so most are already there. While the grid shows, the carousel doesn't fetch its big images early.
- **CSP:** styles go through the CSSOM and the Web Animations API; no `style` attributes.
- **Layout:** the grid uses the header's margins (up to `--stage`) and always two columns on phones.
- The Retrospectiva and emblem callouts stay after whichever format is showing.

## 79. Cronograma: columns aligned (2026-12-21)

"Próximas temporadas" was a box with its title inside, so it started level with the first date and about 40 px above the first live's card. It is now built like a day (title, then the card): on wide screens its title is level with the first date, and its card with the first live's.

## 80. Oscar: "Categorias" right under the hero (2026-12-21)

The category board used the normal page wrapper (`.wf-page`), whose top padding clears the site's header. In the middle of the page that was about 115 px of empty black. The board no longer has it: "Categorias" starts 44 px below the hero (24 px on phones).

## 81. Filter buttons (2026-12-21)

"Gênero", "Duração" and the sort menu (Filmes in "Grade", Séries, Franquias and Animes share `CatalogFilterBar`) used the browser's own arrow, which ignores the padding and stuck to the right edge, and each was as wide as its longest option. They now have the same width (184 px; 140 px on tablets, so they stay on one line), our own arrow 16 px from the edge, and a lighter border under the mouse. On phones the last menu fills its row: the empty results count no longer takes a gap.

## 82. Home spacing, Retrospectiva's last day, the payment panel and "Novo" (2026-12-21)

- **Home spacing:** the blocks under the hero (callouts, "Próximos na live", "Nosso progresso", Twitch) each had their own paddings, 24 px in one place and 56 px in the next. Each block now opens with the same 56 px. "Próximos na live" also uses the three columns of "Nosso progresso", and a short card's text starts at the top.
- **Retrospectiva:** the home callout shows in December and on 1 January (São Paulo), and is gone from 2 January (`isRecapSeason`). The page itself stays open from /perfil.
- **Payment panel:** the open contribution form (movies, series, franchises and animes) is back in the place the user marked, as in §62: from 1280 px wide it takes 42 % of the window, level with the poster and 28 px from the right edge (`data-pay="wide"`, `detail.css`). The panel is a size container (`checkout.css`, `.wf-paygrid`): campaign, amount and Pix in three columns from 860 px; the little cinema beside the campaign's text with the form in two columns from 480 px; one column on phones. From 761 to 1279 px it is a full row under the synopsis. A closed, funded or paused campaign keeps the narrow panel.
- **"Novo":** it was not broken, it had expired: the tag lasted 7 days and the newest movies on the site went in around 30 November. It now lasts 30 days after a movie is first published (`NEW_FOR_MS`). It also only existed in the grid; the carousel's cards, what most people see first since §78, wear it too. A movie that goes back to draft and is published again keeps its first date.

## 83. "Catálogo": four pages under one tab (2026-12-22)

From the redesign sketches the user picked "Catálogo": Filmes, Séries, Franquias and Animes under one tab, with each page's design kept as it is.

- **Menu:** one tab, "Catálogo" (`NAV_ITEMS`), lit on the four pages and on every title's page. On phones the bar is Catálogo · Fila · Cronograma · Perfil · Mais (Fila came out of "Mais").
- **Sub-tabs** (`CatalogTabs`, `CATALOG_TABS`): Filmes · Séries · Franquias · Animes, in the header next to the logo, in the room the old tabs left. On computers the pages below don't move. On phones they are a row under the logo, and the three campaign pages and the grid start a little lower.
- The addresses are the same (`/`, `/series`, `/franquias`, `/animes`), so links and shared pages keep working.

**With a season's theme (2026-12-22):** the hat, pumpkin, balloons or heart hangs outside the logo's box and sat on top of "Filmes". The sub-tabs now leave room for it from 761 px up (`season.css`); on phones they have their own row.

## 84. "Encha a sala": the payment in two short steps (2026-12-22)

The user found the payment panel had too much to read and asked for a simpler one, over the title's image (sketches 2 and 2b of the redesign canvas).

- **Step 1, the amount** (`PayPanel`): the campaign's little cinema, one sentence ("R$ 10 acende 30 lugares."), the amounts and "Continuar". The chosen amount lights its seats in gold (`previewSeats`). The buttons are R$ 5, R$ 10 and the amount that closes the goal when it is up to R$ 50 (else R$ 20), plus "Outro" (`quickAmounts`).
- **Step 2, the Pix:** the e-mail (guests; signed-in people see their account), one checkbox for the terms, "Gerar Pix de R$ 10", who handles the payment, and one line with the date and the no-refund rule. How the person shows up on the live is said in a line ("Você aparece na live como Anônimo."), and "Mudar" opens the name, the message, "anônimo" and the supporters' wall.
- **What left the panel:** the explanation of how a vaquinha works, the progress bar, the days and supporters (said twice), the seat legend and the hints under each field. The goal and the amount raised are at the top; the room shows the rest.
- **The image:** from 1280 px the page's shade opens on the panel's side and the panel is see-through, so the title's background is behind the payment.
- **Layout:** same place as §82. The room is on the left and the form on the right from 860 px of panel (about 2050 px of window); one column below that.
- Closed, paused and funded campaigns keep the old panel. The server's rules, limits and checks didn't change.

## 85. Início below the carousel, and the payment's second step (2026-12-22)

From the redesign sketches, approved by the user. The carousel and the "Carrossel / Grade" switch are as they were; what comes below them changed (`src/styles/inicio.css`), in this order after the callouts:

- **The next live** (`NextLiveBlock`, `nextLive()`): "Hoje, 20h", "Amanhã, 18h30" or "Sexta, 25/12, 20h", how long is left (`src/lib/live/next-live.ts`), up to four titles with their posters, "Abrir na Twitch" and "Ver o cronograma". While the live is on it says "Estamos ao vivo" (the Twitch block further down is "Ao vivo agora") and what is on screen. It replaces "Próximos na live", which listed four lives; the rest is in Cronograma. Hidden when no live is planned.
- **"Falta pouco"** (`AlmostThere`, `src/lib/catalog/almost.ts`): the five open vaquinhas missing the least money, with movies, series, franchises and animes together; the first one large. Only those with confirmed money count, and the whole block is hidden while none has any.
- **The big sentence** (`ProgressBlock`): "Já vimos 70 títulos juntos. São 289 horas de live.", with the way to Assistidos. "Ver detalhes" opens what "Nosso progresso" showed (watched, time and Fila, per kind).
- **Totals fixed:** `watchProgress()` left the animes out of its three totals (they were only in the per-kind lines). They count now, here and in the headline of Assistidos.

The payment's second step (§84):

- The message, the name, "anônimo" and the supporters' wall are open from the start, below the button, with "Esconder" to put them away ("Mostrar" brings them back; what was typed stays).
- "Continuar" and "Gerar Pix" are 384 px wide, centred (full width on phones).
- One column at every size, like the user's reference: the room, then the form.
- The note under the button is the user's wording, linking /reembolso: "Se a sala não encher no prazo, ele é prorrogado. Confira a seção de reembolsos para mais informações." The no-refund rule is in the terms the person accepts and on that page.

## 86. "Programação": Cronograma and Fila in one page (2026-12-22)

The last piece of the redesign sketches. The user chose one page under one tab, titles in the Fila only when no live has them, and which parts of Cronograma stay.

- **`/programacao`**, in order: the next live large (the home page's block, `full`: every title, with the rough time of each from the runtimes before it), "Painel de sessões" (now as wide as the page), "Próximas lives" as rows with "Próximas temporadas" beside them, "Na fila, esperando uma data" with big numbers, and "Acabou de passar" (lives that ended in the last two days).
- **The Fila part** (`src/lib/live/waiting.ts`) leaves out what a live listed on the page still has to show. It compares with the lives shown, not with the date in the database: a title booked on an old live nobody started stays in the Fila instead of vanishing. A series with episodes watched and nothing booked is in the Fila too ("Já vimos até T1 · E6").
- **Old addresses:** `/cronograma` and `/fila` redirect here (308; `/fila` to its part), so chat messages, the pop-up and shared links keep working. The bot's texts now say `/programacao`; a text saved in the dashboard with the old address goes through the redirect.
- **Menu:** Catálogo · Programação · Oscar · Perfil · Mais. On phones: Catálogo · Programação · Assistidos · Perfil · Mais (Assistidos came out of "Mais", the user's choice).
- **"Dias sem live"** left the public page (the user's choice). They still exist in Admin › Agenda, where they warn about a live planned on those days, and the card says only the team sees them.
- Gone with the old pages: the "Em breve" block with its flipping countdown (the digits stay on the Oscar page) and `SoonTeaser`.

## 87. The payment, compact: a small card and a window (2026-12-22)

On the user's screen (2576×935) the second step of §84 was 1,082×1,094 px: taller than the window. Four layouts were drawn; the user chose the mix of two ("D").

- **The card** (`PayPanel`, `PaySeats.tsx`): "Encha a sala", the campaign's little cinema drawn flat, the amounts and one button, "Contribuir com R$ 10". 390 px wide and about 320 tall, 28 px from the right edge from 1200 px; beside the text from 761 px.
- **The window** (native `<dialog>`, 440 px): the seats as one row (`seatBar`), message, name, "Ficar anônimo" and "Entrar no mural" (open, with "Esconder"), e-mail, terms, "Gerar Pix" and the user's note. Labels sit inside the fields. Esc, "Fechar" and a press outside close it and keep what was typed; selecting text past the edge doesn't close it. The focus goes to its title, so a phone's keyboard doesn't cover the form. The anti-robot check loads when it opens the first time.
- **Phones:** the poster sits beside the title and the card right under them, whole on the first screen (it was about 1,000 px down); the poster's palette goes under the card. The window is a sheet from the bottom. Once the card's button is scrolled past, a small bar above the menu shows the row of seats and the button.
- `ItemDetail` splits the text into `.wf-detail__head` and `.wf-detail__body` (grid areas), so phones can put the card between them; pages without an open payment look the same.
- With every remaining seat held by an unpaid Pix the card said "Faltam só R$ 0,00"; it now says they are reserved and may open again.
- The acceptance reads "Li e aceito os termos, a privacidade e o reembolso", with the same two links.

## 88. Visitor data out of the shared memory, and posters that collapsed (2026-12-23)

Two bugs the user reported.

**An e-mail shown to other people.** "Pedido na conta …" on a title page could show the e-mail of whoever had opened a title page up to 5 seconds before.

- Cause: §74's shared memory wrapped the whole of `checkoutProps`, and part of it is about the visitor (`signedIn.email` and the VIP/team perk). Every signed-in person could be affected, not one account. It ran from the release with #144 until this one.
- What it did not do: orders were never tied to the wrong account, and nobody got someone else's perk. The order route reads the session again. A guest who got the wrong card had no e-mail field, so their order was refused ("Informe um e-mail…").
- Fix (`src/server/checkout/page-props.ts`): only the shared part (open or closed, legal versions, tiers, minimum) is kept in memory. The session is read on every request.
- Lock (`src/server/cache/public.ts`, `refuseInSharedRead`): `getCurrentSession` throws when called at any depth inside a `publicCached` read, with the memory on or off. The mistake can't pass the tests again.
- Tests: `tests/integration/visitor-cache.test.ts` (a member of the team, a guest and a VIP one after the other, with the memory on; the lock with it on and off). All fail on the old code.

**Blank posters** in the carousel and in the dashboard's catalogue.

- Cause: while an image with a placeholder was on its way, `ImageFader` put a `style` attribute on its `<picture>`, and the CSS turned that into a positioned box. Where the image is placed in the card (`.wf-card`, `.wf-slot`, `.wf-drop`), it was now measured against a box with no height: 0 px, also after loading. The dashboard had it only when reached from "Painel" (no page load).
- Fix: the placeholder is the background of the `<img>` itself, so it can't change any box. The image comes into focus from the placeholder instead of fading in from nothing. No file was missing and nothing has to be uploaded again.
- Tests: `tests/e2e/premium-feel.spec.ts` holds the images back and measures them while they load and after, in both places.

No migration.

## 89. The panel's new frame, first delivery (2026-12-24)

The user approved a full sketch of a new panel in three areas (personal life, social media, site). This is the site area's structure; §90–92, in the same release, are the other two areas and the rest of the site's.

- **Seven places at the side, tabs inside** (`src/lib/admin/nav.ts`, `ADMIN_PLACES`): Hoje, Agenda, Live, Catálogo, Financeiro, Comunidade, Site. It replaces the seven folding groups of 2026-12-19 and their cookie. A tab that holds several pages shows them as chips (Brincadeiras: Roleta, Bingo, Subathon; OBS e chat; Especiais; Pessoas: Contas, Aniversários). Every page kept its address, components, endpoints and permissions.
- **Heading** (`AdminHead`): the place's name; the page's own name completes it for a screen reader ("Financeiro: Pedidos").
- **Two pages joined a neighbour:** Metas is under Cupons, Media kit under Links. `/admin/metas` and `/admin/media-kit` redirect to their part.
- **"Criar"** (a native popover) and **things to do in Ctrl+K** ("já pago", "criar cupom"): one list, `ADMIN_ACTIONS`. `?novo=1` opens an empty title or the "Já pago" form.
- **Financeiro › Vaquinhas** (`/admin/vaquinhas`, `src/server/admin/campaigns.ts`): every campaign on the site, the closest deadline first, with a longer deadline and a lower goal in place. Same endpoints and confirmation as the title's editor. The form says what range a goal can take, and that the lowest one closes the campaign. Hoje's "Vaquinha pausa em…" opens it.
- **Agenda › Mês** (`/admin/agenda-mes?mes=2026-12`, `src/server/admin/month.ts`): lives, days without one, campaign deadlines and season releases, by São Paulo day. On a phone, a list of the days that have something.
- **Phones:** the bar at the bottom has Hoje, Live, Catálogo, Financeiro and "Mais" (every page). From 761 px the side menu shows; the catalogue's editor goes under the board below 1024 px.
- Names that changed: Moderação → Avaliações, Contato → Mensagens, Análise → Números, Configurações → Ajustes, Auditoria → Histórico, Modo ao vivo → No ar, Overlays → Telas do OBS. The search still finds the old ones.

No migration and no new endpoint. Tests: `tests/unit/admin-nav.test.ts`, `tests/integration/admin-today.test.ts`, `tests/e2e/admin-nav.spec.ts`; the new pages are in the accessibility, layout and CSP runs (`tests/e2e/support/pages.ts`).

## 90. "Vida pessoal": one person's own planning, encrypted (2026-12-24)

Five pages for each person of the team, about their own life: Meu dia, Agenda (day, week, month), Finanças, Rotina, Planos. The user asked for a calendar connected to Google Calendário, a very customisable financial plan, and colours on every page, automatic and by hand.

- **Records** (`PersonalRecord`; `src/lib/personal/schema.ts` has one Zod schema per kind). `data` is AES-256-GCM ciphertext made with `PERSONAL_DATA_KEY`; the record's id, owner and kind are authenticated with it, so a row copied to someone else doesn't open. A backup or a look at the database shows how many records there are, their kind and dates, never what they say.
- **Only for the owner.** `/api/v1/admin/personal/**` reads and writes `user.id`'s rows only: there is no parameter for someone else, for any role. Nothing personal goes to the audit log. Records are in the owner's LGPD export and go with the account. What this does not do: whoever has the server's key and the database can decrypt them.
- **Losing the key loses the records.** `deploy.sh` creates it once and never changes it. Copy it to a password manager.
- **Google Calendário** (`src/server/personal/google-calendar.ts`): its own OAuth permission (PKCE, state in a sealed cookie), apart from the login; the refresh token is stored encrypted. Reads the chosen calendars; creates, changes and deletes events. Disconnecting revokes the permission at Google. Setup: deploy guide §3.1.
- **Colours** (`src/components/panel/Colors.tsx`): "Automáticas" colours by a choice of the page (area, priority, category, network…) and each value's colour can be changed; "À mão" paints one item at a time and wins over the rule. Kept per person and page.
- **"Personalizar"** (`Blocks.tsx`): each block goes earlier or later, wider or narrower, or hidden. No drag needed.
- **Weather** in Meu dia: MET Norway, only after the person accepts its terms; it gets the city's coordinates, from the server.

Migration: `20261224120000_panel_records` and its constraints (new tables only).

## 91. "Redes sociais" and the lists from outside (2026-12-24)

- **Pages:** Visão geral, Calendário (month, stages, list), Criar (posts with script, slides and caption; ideas), Em alta, Notícias, Plataformas. Instagram, TikTok, YouTube and Twitch.
- **Records** (`PanelRecord`, `src/lib/social/schema.ts`): the team's, readable in the database, audited by kind and id without their text. The numbers come from the networks (§93).
- **Nothing is published by the site.** "Criar post" gives the text to copy and the slides as images made in the browser.
- **Notícias:** murders, disappearances and mysteries, half Brazil and half the world. RSS from Agência Brasil, g1, Metrópoles, CNN Brasil, BBC and CBS, and the FBI's list of missing people. `src/lib/feeds/classify.ts` keeps the headlines that are about a case. Only the headline, the source, the date and the link are kept, never the article. A case saved for a video has sources, a timeline and a list of checks (two sources, "suspeito" and never "culpado", no minor's name or face).
- **Reddit is not read automatically:** it refuses servers without an approved account. The page links to the week's top posts of the main subreddits, and a pasted link becomes a case.
- **Em alta and Site › Análises:** Google Trends, Wikipedia's most read (typed with Wikidata) and Netflix's weekly Top 10, in Brasil and Mundo. Análises says which titles are already on the site.
- **How they are read** (`src/server/feeds`): the worker reads one list a minute when it is due, from fixed addresses, with a time and size limit. A failure keeps the last good list and the page says so.

## 92. The rest of Site (2026-12-24)

- **"Quem pode o quê"** (Ajustes; `src/lib/admin/access.ts`): for each moderator, each place is "Vê e muda", "Só vê" or "Não vê". The Streamer and the Desenvolvedor change it, with step-up. `route()` enforces it for every admin endpoint (404 or 403 `VIEW_ONLY`), the pages too. **A new folder under `/api/v1/admin` needs a line in `API_ACCESS`**; a unit test fails without it. A stored table that can't be read refuses moderators.
- **"Saúde do site"**: database, Redis, worker, Mercado Pago notices, chat bot, StreamElements, the audit check, the outside lists and the personal key, in words. No address, key or version.
- **The pause's words** can be written by the team (`orders.closedText`).
- **Histórico in words** (`src/lib/admin/history.ts`): filters by person and area, one block a day; the exact record is under "Detalhes". A new audit action needs words there (unit test).
- **Hoje:** "Feito pela equipe" and the month so far.
- **Pedidos:** search by code, person or title, and a month's spreadsheet (public names, no e-mails).
- **Catálogo › "Ver como lista"** (`?ver=lista`): every kind together, by type, situation and what is missing; several titles at once get 7 more days, a lower goal, or are archived. Each is the editor's own request.
- **Agenda › "Encher com a Fila"**: puts in a live what fits, in the queue's order. Series and franchises are skipped: someone chooses their part.
- **Mensagens:** ready answers. The site has no mailbox, so "Responder" opens the person's e-mail app.
- **Emblemas › "Dar a uma pessoa"**, while the badge is open and within its limit.
- **Previews:** a theme on the open tab only, the pop-up as it is typed, the Links page as a phone shows it.

New audit actions: `team.access`, `orders.export`, `badge.give`, `social.*`.

## 93. "Redes sociais" reads its own numbers (2026-12-24)

Nobody types a number any more. Each network is connected once, in **Plataformas**, and the worker reads it every hour. Setup of the apps and keys: `docs/phase-5/deploy-guide.md` §3.2.

| Network | How | Followers | Views | Posts |
|---|---|---|---|---|
| Instagram | "Instagram API with Instagram Login"; the account must be professional | from the day it is connected | by day, four weeks back | the newest 50; views and shares hourly for two weeks, then daily |
| TikTok | Login Kit + Display API, in the app's Sandbox | from the day it is connected | TikTok tells only each video's total: a day's views are what the videos gained between readings, so they start with the second one | the newest 100 |
| YouTube | Data + Analytics APIs, with the site's Google client and a permission of its own | three months back, counted from today's number | by day, three months back; YouTube closes a day 2 or 3 days later | the newest 50 public ones; up to 3 minutes counts as a short |
| Twitch | the app's own key; the channel is the site's (`src/lib/twitch.ts`), so it connects by itself | from the day it is connected | none by day; the people watching are counted every 2 minutes during a live | the recorded lives |

- **Code:** `src/server/social/networks/*` (one file a network, fixed hosts, timeout, size limit, no redirects), `accounts.ts` (connecting), `sync.ts` (the worker's rounds: `social.sync`, `social.viewers`), `numbers.ts` (what the pages get).
- **Who connects:** the Streamer and the Desenvolvedor (`streamer` access). Moderators see the numbers.
- **Keys:** encrypted with `PERSONAL_DATA_KEY` in `SocialAccount.tokens`, tied to their network. They renew themselves. Never in a page, a log or the history: an error keeps only a short code, since Instagram's addresses carry the token.
- **A failure keeps every number.** The page says when it was last read; it tries again in 15 minutes. Only an ended permission needs a person: the page, Visão geral and "Saúde do site" say "Conectar de novo".
- **Disconnecting** erases the key here and gives it back there; the numbers stay. Connecting **another** account of the same network erases that network's history.
- **A planned post goes up by itself** (`src/lib/social/match.ts`): when a network shows a post whose text begins like the caption in the calendar (or with the post's name), within two weeks of its day, it moves to "Publicado" with the real day and time. The post's window shows its numbers on each network.
- **The same video on two networks** counts as one post in Visão geral, with the views of both. Recorded lives are not posts.
- **Unknown is never zero:** a number a network doesn't give shows "–".
- **Gone:** "Digitar os números", the views, likes, comments and link typed in a post, the account's name and address. The API refuses them (`metric` and `account` are no longer kinds). What was typed before becomes history, and the goals stay (now `goal`).
- **Not read:** Stories (they are gone in 24 hours) and the media kit's own table (Site › Media kit), which is still typed.

Migrations: `20261225120000_social_accounts` and its constraints (new tables; the old rows are only copied). New audit actions: `social.connect`, `social.disconnect`.

## 94. The panel's light theme (2026-12-25)

The user asked for a light and dark switch that changes only the panel, saw three sketches and chose A ("Claro"): a very light lilac page, white blocks, a deep purple logo without glow. Dark stays the default and looks the same as before. (§93 is the social numbers' own release.)

- **The switch** (`src/components/admin/PanelTheme.tsx`) is in the top bar, before the name; on a phone it is in "Mais". The choice is this browser's: a cookie, `__Host-wf_painel`, that holds "claro" and nothing else. The server reads it, so a page never shows dark first.
- **Where it reaches:** `styles/panel-theme.css` turns light on only while the page's `<main>` is the panel's and says `data-tema="claro"`. No page of the site has it.
- **Colours have names.** The panel's styles used about 250 fixed colours; they now use the names listed at the top of `panel-theme.css`, each worth its old colour in the dark theme. A new panel style uses those names, or it will be wrong in one of the themes.
- **Pieces that show the site stay dark** inside the light panel, with `data-tema="escuro"`: "Como fica no celular", the pop-up's preview, "Ver como visitante". Posters keep their dark strip on the catalogue's board. While a season is seen in Aparência ("Ver nesta aba"), the light theme steps aside.
- A season that is on for the site doesn't change the light panel.

No migration and no new endpoint.

## 95. The two calendars, tasks in the Agenda, notes (2026-12-30)

Five requests of the user for "Vida pessoal" and "Redes sociais".

- **Agenda › Tarefas:** the same tasks as Rotina's, under "Google Calendário": the closest day first, tick, open, add one for today. The first eight; the rest is in Rotina.
- **"Todo dia" until a day:** an appointment repeats daily, weekly, monthly or yearly, with an optional last day that counts too. A new appointment in Google Calendário repeats as well: `rrule()` writes the rule, and a month without the 29th, 30th or 31st uses its last day, as in the panel. For a Google event that repeats, a change is for one day; deleting can take every day.
- **The two calendars:**
  - The personal Agenda has "Redes sociais" among its calendars. A post opens in its own window there, and "Marcar compromisso" can make one ("Post, em Redes sociais").
  - The posts' calendar shows the person's own agenda, Google's included, with a line around it. The switch "Mostrar a minha agenda" is the person's. A press opens that day in the Agenda (`?dia=`).
  - The page asks for `user.id`'s appointments only: nobody else of the team receives them. A moderator who can't open "Redes sociais" doesn't get its posts in Agenda or in Meu dia.
  - A post copied to Google ("Pôr também no meu Google Calendário") shows once.
- **Rotina › "Depois"** is split by day, the closest first and "Sem data" last. The other columns follow the calendar too.
- **Notes** (`note`, a new kind of personal record; `src/components/personal/Notes.tsx`): "Anotações" under the tasks in Rotina, and "Listas e anotações" in Criar, beside the post. They keep themselves a moment after the last key and are encrypted, only their owner's, in the LGPD export like the rest. The ones in Criar are the person's, not the post's: they stay whatever post is open.

No migration and no new endpoint; `POST personal-calendar` takes `repeat` and `until`.

## 96. Off air is not the queue (2026-12-31)

Two movies "didn't show in the Fila". They had never been paid: seconds after publishing each one, "Substituir ou liberar a vaga" archived it, and an archived title was listed nowhere in the panel and couldn't come back. A paid title does free its slot, so "liberar a vaga" read as "send it to the queue".

- **Words:** the action is "Tirar do ar ou substituir"; its confirmation says the title does not enter the queue and points to "Já pago". The list's "Arquivar" is "Tirar do ar" too.
- **Archived titles are listed:** under the board ("Arquivados") and in the list's "Arquivados" filter; "Tudo" leaves them out.
- **"Trazer de volta"** (`POST /api/v1/admin/catalog/items/[id]/restore` `{expectedVersion}`, moderator, audited `catalog.restore`): a watched title goes back to Assistidos, any other on air in the first free slot, or to the drafts when the board is full. A title whose campaign is already open waits for a free slot.

No migration.
