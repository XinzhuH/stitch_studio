# Ravelry API investigation for Yarn Search & Add to Stash

Measured December 11, 2026, using Stitch Studio's configured read-only Basic Authentication. All catalog requests went directly to `https://api.ravelry.com`. The benchmark exercised only reads, bypassed the Stitch Studio gateway and its other providers, and did not retain raw responses or photo files. Ravelry's [signed-in API reference](https://www.ravelry.com/api) was checked against the live responses.

## What the API supports

| Purpose | Verified call or field | Result |
| --- | --- | --- |
| Search | `GET /yarns/search.json?query=Malabrigo+Rios&page_size=10` | `200`, top-level `yarns[]` and `paginator`. The reference documents full-text search, `page`, `page_size`, and `sort=best`. |
| Product detail | `GET /yarns/62569.json` | `200`, top-level `yarn`, including `photos[]`, fibers, needles, attributes and provenance. |
| Colorway catalog | `GET /yarns/62569.json?include=colorways` | `200` with the same `yarn` object and a **top-level `colorways[]` sibling**. The reference also documents an optional `availability` include. It is unnecessary for adding yarn to Stash. |
| Generic color reference | `GET /color_families.json` | `200`, 20 `color_families` entries with `color`, `id`, `name`, `permalink`, and `spectrum_order`. The sampled colorways do not carry a family ID, so this taxonomy cannot drive a product's swatches. |
| Product thumbnail and gallery | Search `yarns[].first_photo`, detail `yarn.photos[]` | All five products had both. One thumbnail URL per product returned `200 image/jpeg` to an unauthenticated HTTPS CDN HEAD request. |
| Individual colorway photos | Enriched detail `colorways[]` | None of the **612** colorway objects returned an image, photo ID, or photo URL. Product photo objects carried no colorway ID or code. All five product galleries had empty or null captions. |

The numeric yarn ID is the lookup key. Keep the displayed yarn name, company and permalink to distinguish similar names such as Rios and Rios Chunky. The Rios search response returned `paginator: {page_count: 1, page: 1, page_size: 10, results: 2, last_page: 1}`. An independent `query=rios&page_size=3&page=2` call returned page 2 of 79 and reported 235 matches.

For Rios, the exploratory paths `/yarns/62569/colorways.json`, `/yarns/62569/colors.json`, `/yarns/62569/photos.json`, `/yarns/62569/colorway_search.json` and `/yarns/62569/stashes.json` returned `404`. `/colorways/search.json?query=Aries` returned `302` to `/account/login` and no JSON colorway catalog. The supported catalog implementation should use the documented `include=colorways` option. [Ravelry API reference](https://www.ravelry.com/api)

### Observed response shape

The examples below project selected fields from the actual responses. Photo URLs, user identifiers and unneeded catalog fields are omitted.

```json
{
  "yarns": [
    {
      "id": 62569,
      "name": "Rios",
      "permalink": "malabrigo-yarn-rios",
      "yarn_company_name": "Malabrigo Yarn",
      "grams": 100,
      "yardage": 210,
      "yarn_weight": {"id": 12, "name": "Worsted"},
      "first_photo": {"id": 13248231}
    }
  ],
  "paginator": {"page_count": 1, "page": 1, "page_size": 10, "results": 2, "last_page": 1}
}
```

```json
{
  "yarn": {
    "id": 62569,
    "name": "Rios",
    "permalink": "malabrigo-yarn-rios",
    "yarn_company": {"id": 95, "name": "Malabrigo Yarn"},
    "yarn_weight": {"id": 12, "name": "Worsted"},
    "grams": 100,
    "yardage": 210,
    "min_gauge": 18.0,
    "max_gauge": 22.0,
    "gauge_divisor": 4,
    "machine_washable": true,
    "min_needle_size": {"metric": 4.0},
    "max_needle_size": {"metric": 5.0},
    "yarn_fibers": [{"percentage": 100, "fiber_type": {"id": 24, "name": "Merino"}}],
    "photos": [{"id": 13248231, "sort_order": 1}]
  },
  "colorways": [
    {"id": 2971726, "yarn_id": 62569, "name": "Aniversario", "code": "5", "projects_count": 445, "stashes_count": 849}
  ]
}
```

- Search rows use `yarn_company_name`. Detail uses `yarn_company.name`. Both use the nested `yarn_weight.name`. The existing gateway assumes flat fields for brand or weight in several cases and therefore drops real detail fields.
- `yarn_fibers[]` has `percentage`, `fiber_type`, and `fiber_category`. `yarn_attributes[]` has `name`, `permalink`, and `yarn_attribute_group`. In the sample, `Care` group entries supplied more specific guidance than the nullable `machine_washable` field. `notes_html` is optional free-form content. Keep it separate from structured care and never loosen a known restriction based on missing data.
- All five records supplied `yardage` and `grams`. They had no meter field. Convert using `yd × 0.9144`, retain the source yardage, and format rounded meters for display. Gauge uses `min_gauge`, `max_gauge`, and `gauge_divisor`. Preserve a missing bound and the source divisor, which was `4` for all five. Needle and hook fields are nullable objects with a `metric` value when present. Both hook bounds were null for all five.
- Search cover and detail photo objects contain URLs for several sizes, including `thumbnail_url`, `small_url`, `medium_url`, and `square_url`. Detail also returned keys for `caption`, `caption_html`, `copyright_holder`, `user_id`, `aspect_ratio`, and `flickr_url` or `shelved_url`. Credit was populated on 6 of the 41 Rios gallery records and on none of the other four galleries. A blank credit field leaves ownership unconfirmed.
- Colorways have only `id`, `yarn_id`, `name`, `code`, `projects_count`, and `stashes_count` in this sample. Code and name can each be missing. Keep codes as strings, and preserve the source representation. Ravelry's Rios code `"5"` illustrates why matching a manufacturer SKU by numeric guess can give the wrong result. Counts indicate recorded usage, with no availability or catalog completeness guarantee. In particular, a product gallery image or a color word in its filename is insufficient evidence to assign it to a colorway.

## Five-product field coverage

A dash denotes a missing bound or an unreported fact. The meter values below are rounded conversions from the returned yardage. Gauge values are the raw stitch counts with a divisor of 4.

| Yarn | ID | Category | Skein | Fiber composition | Gauge | Needle mm | Machine washable | Care attributes |
| --- | ---: | --- | --- | --- | --- | --- | --- | --- |
| [Malabrigo Rios](https://www.ravelry.com/yarns/library/malabrigo-yarn-rios) | 62569 | Worsted | 100 g, 210 yd (~192 m) | 100% Merino | 18–22 | 4.0–5.0 | true | Superwash, Machine Wash, Dry Flat |
| [Sandnes Garn Peer Gynt](https://www.ravelry.com/yarns/library/sandnes-garn-peer-gynt) | 887 | DK | 50 g, 100 yd (~91 m) | 100% Wool | min 22 | 3.5–3.75 | null | Hand Wash Cold, Dry Flat |
| [Knitting for Olive Heavy Merino](https://www.ravelry.com/yarns/library/knitting-for-olive-heavy-merino) | 155575 | Worsted | 50 g, 137 yd (~125 m) | 100% Merino | 18–20 | min 4.5 | null | — |
| [DROPS Kid-Silk](https://www.ravelry.com/yarns/library/garnstudio-drops-kid-silk) | 24537 | Lace | 25 g, 230 yd (~210 m) | 25% Silk, 75% Mohair | min 23 | min 3.5 | null | Dry Flat, Hand Wash Cold |
| [Cardiff Cashmere Classic](https://www.ravelry.com/yarns/library/cardiff-cashmere-classic) | 141320 | Sport | 25 g, 122 yd (~112 m) | 100% Cashmere | min 24 | 3.5–4.5 | null | Hand Wash, Dry Flat |

| Yarn | Gallery photos | Colorways | With a name | With a code | With photo or photo link |
| --- | ---: | ---: | ---: | ---: | ---: |
| Rios | 41 | 187 | 187 | 156 | 0 |
| Peer Gynt | 4 | 152 | 106 | 149 | 0 |
| Heavy Merino | 5 | 79 | 79 | 0 | 0 |
| DROPS Kid-Silk | 12 | 103 | 100 | 77 | 0 |
| Classic | 129 | 91 | 89 | 91 | 0 |

## Latency and autocomplete behavior

Each measurement set used three sequential GETs per product per endpoint. Wall time includes connection setup and reading the full body, with no image transfer or UI rendering. Requests started at least 650 ms apart in the search and plain-detail run, and 800 ms apart in the enriched run. All 45 timed responses were HTTP 200. These are local client measurements from one session and one network, with no production percentile inferred.

| Yarn | Search ms, three runs | Detail ms, three runs | Detail + colorways ms, three runs | JSON bytes, search / detail / enriched |
| --- | --- | --- | --- | --- |
| Rios | 227, 209, 187 | 308, 300, 320 | 512, 425, 395 | 2,871 / 40,990 / 60,136 |
| Peer Gynt | 209, 213, 247 | 218, 220, 223 | 293, 298, 371 | 3,044 / 6,553 / 21,503 |
| Heavy Merino | 212, 208, 208 | 209, 261, 213 | 270, 290, 267 | 1,537 / 7,279 / 15,509 |
| DROPS Kid-Silk | 189, 203, 193 | 222, 220, 275 | 284, 295, 334 | 2,858 / 14,471 / 25,002 |
| Classic | 191, 206, 184 | 456, 445, 443 | 483, 508, 545 | 2,964 / 136,334 / 145,465 |
| Overall min / median / max | **184 / 208 / 247** | **209 / 261 / 456** | **267 / 334 / 545** | 15 requests per endpoint |

Full brand-and-product queries returned the correct product first for all five. `malabrigo rio` returned Rios first. `sandnes peer gy`, `knitting for olive heavy mer`, `drops kid sil` and `cardiff cashmere clas` each returned an empty page. Removing the final unfinished token restored the target at rank 1 for `sandnes peer`, `knitting for olive heavy` and `drops kid`, and rank 2 for `cardiff cashmere`. Live input needs explicit handling for unfinished words.

## Rate limits, caching and photo permissions

- **Rate limits.** The signed-in reference documents HTTP 429 and points to limits for individual methods. The yarn search and detail method entries reviewed did not publish a numeric allowance. The paced requests returned no 429s and exposed no quota or retry headers. This establishes success under the tested workload only. The app-specific allowance and whether conditional requests count against it remain unverified. [API reference](https://www.ravelry.com/api)
- **HTTP caching.** Search, detail and detail with colorways returned `Cache-Control: private, max-age=0, must-revalidate` and weak ETags. An immediate `If-None-Match` replay for the same Rios search, plain detail and enriched detail returned `304` with zero body bytes at 198, 276 and 276 ms respectively. Ravelry documents reusing the cached response after successful revalidation. Scope any cache to the same credential and exact request, including query parameters. Freshness is zero and revalidation is necessary. Longer retention, offline catalog use and any separate developer agreement limits were not verified. [Ravelry ETag documentation](https://www.ravelry.com/api#etags)
- **Images.** The API exposes technically reachable product photo URLs and some credits. The public terms describe the rights of contributors and rights holders, and the signed-in reference did not establish permission for Stitch Studio to embed, download, rehost, retain or export these photos. A read-only credential, a CDN response, or a missing credit cannot establish usage permission. Keep Ravelry imagery disabled in the proposed integration until the applicable developer terms or written permissions confirm the intended use, attribution and retention. Product links and licensed manufacturer colorway images can serve the workflow in the meantime. [Ravelry Terms of Service](https://www.ravelry.com/about/terms) · [Ravelry developer portal](https://www.ravelry.com/pro/developer)

## Implementation plan and delivered behavior

1. **Live autocomplete.** Use a Ravelry-only suggestion route backed by `GET /yarns/search.json`. Debounce about 350 ms after at least three characters, keep at most one in-flight search per input, ignore superseded responses, and coalesce identical upstream calls. Render local Stash matches immediately. For an empty online result, try at most one broader query based on completed tokens and filter or rank the first page locally against the full input. Preserve keyboard navigation and explicit loading, empty and retry states. Give the backend a configurable conservative request budget, back off on 429, and honor `Retry-After` if supplied. These are application settings and do not assert a provider quota.
2. **Product selection.** On selection, fetch `/yarns/{id}.json?include=colorways` once and validate that the returned yarn and colorway IDs match the selected product. Use the actual nested fields and map source facts to editable specs, including grams, yardage converted to meters, fibers, needles and care. Prepopulate what the source supports, preserve source provenance, and keep nullable values empty. Do not fetch every search result's detail. Keep search usable when one product's detail fails.
3. **Visual colorway selection.** Build the primary picker using Ravelry colorway IDs and display the returned name or exact code. Add colorway thumbnails from authorized manufacturer catalogs or verified provider mappings. Preserve the existing Malabrigo integration and use explicit product-level and variant-level matches. Confirm mappings when source codes differ, and show a named or coded placeholder for missing images. Never assign a gallery photo to a shade by order, filename or popularity. Offer manual color entry and a user-owned photo when the referenced shade is absent. A product thumbnail, if separately licensed, belongs in the product header.
4. **Add to Stitch Studio Stash.** Show the selected colorway and source, let the user confirm specs and enter dye lot, quantity and notes, and atomically create or reuse the local product, colorway, lot and initial ledger entry. A read-only Ravelry credential supports the catalog lookup. The purchase stays in Stitch Studio. Preserve local edits and make retry or duplicate submission safe. Store only the selected data that the app is permitted to retain. Do not put third-party image copies, account identifiers, or raw catalog responses into backups.
5. **Acceptance.** Use all five benchmark cases and cover code-only and name-only variants, a verified Malabrigo image match and a missing-image case, nullable care, partial-input fallback, a superseded query, and a repeated save. Measure browser input-to-suggestions and selection-to-usable-picker separately from API latency. Before enabling Ravelry images or broader private caching, confirm permission for thumbnail display, attribution, retention and backups, and confirm an application quota if the developer portal omits it.

### Implemented Web flow

Normal autocomplete now uses a 350 ms debounce and Ravelry only. Local results render on each input event. Product detail runs on selection and displays the structured colorways before image resolution begins. The picker supports name and code filtering, multiple independent weights and dye lots, manual entries and per-lot photo uploads. The Stash transaction can commit while the image lookup is still in flight. If that lookup later succeeds in the same workspace, the matched photo reference and provenance can be attached to the saved colorway without a new purchase entry.

The Ravelry client retains a bounded private in-process cache of up to 64 exact requests, revalidates on every reuse, and coalesces identical in-flight requests. It drops entries marked `no-store` and applies a provider-wide cooldown after 429. Ravelry photos are excluded from lookup results and from the resolver. Neither autocomplete nor image matching calls OpenAI or Brave.

### Manufacturer source investigation and live coverage

Coverage measures image URLs matched to current Ravelry colorway IDs on December 11, 2026. It does not count manufacturer-only shades and does not represent CDN availability for every photo. The browser loaded manufacturer thumbnails as part of validation. No unauthorized manufacturer API calls or image downloads were used for the five gated brands. Public catalog visibility and a platform's API capabilities do not establish catalog reuse permission.

| Brand and test product | Verified catalog structure and permissions | Matched image references |
| --- | --- | ---: |
| Malabrigo Rios | The existing adapter reads product-scoped color rows with official SKU, name and linked image from the page's published data. The site allowed requests to the tested public page. The integration preserves existing in-app remote references and does not copy the image files. General redistribution permission remains unverified. [Rios color card](https://malabrigoyarn.com/yarns/rios) | **130 / 187** |
| Malabrigo Arroyo | Same existing manufacturer source and image host. Verified the Ravelry identity independently and matched full colorway records using the Arroyo SKU format. [Arroyo color card](https://malabrigoyarn.com/yarns/arroyo) | **91 / 112** |
| Knitting for Olive Heavy Merino | The official Shopify collection lists shades as separate product pages. A single shade's Shopify variant payload would omit the rest of the range. A licensed collection feed or product-level structured catalog is the appropriate integration. The published terms reviewed did not establish automated retrieval and photo-display permission for Stitch Studio. [Official collection](https://knittingforolive.com/collections/knitting-for-olives-heavy-merino) · [Terms](https://knittingforolive.com/pages/terms-and-conditions) | **0 / 79**, gated |
| Sandnes Garn Peer Gynt | The manufacturer lists Peer Gynt separately from Tynn Peer Gynt and PetiteKnit Peer Gynt. A distributor shade chart shows four-digit color identifiers. The official per-product shade feed and image reuse permission could not be confirmed. The distributor chart was used only as a research reference. [Official yarn guide](https://www.sandnes-garn.com/media/productattach/s/g/sg_garnliste-med-strikkefasthet_engelsk_2022-okt.pdf#page=1) · [Distributor listing and shade chart](https://www.romniwools.ca/products/sandnesgarn-smart) | **0 / 152**, gated |
| DROPS Kid-Silk | The manufacturer showed a numbered 71-color product chart, with codes such as `01`. Its published photo terms discuss limited promotional use associated with DROPS products. They do not establish permission for automated catalog use in this Stash app. [Official color chart](https://www.garnstudio.com/yarn.php?cid=19&show=drops-kid-silk) · [DROPS photo terms](https://www.garnstudio.com/pattern.php?cid=19&id=5575&page=2) | **0 / 103**, gated |
| Cardiff Cashmere Classic | The official Shopify product has a numbered Color chooser with labels such as `501 NEVE`. It is a candidate for the Shopify adapter once variant-photo association, source code format and permission are confirmed. The published terms reviewed did not grant the required reuse. [Official Classic product](https://cardiffcashmere.it/en/products/classic) · [Terms](https://cardiffcashmere.it/en/policies/terms-of-service) | **0 / 91**, gated |
| Isager Highland Wool | The official product uses a shade selector, including literal alphanumeric names such as `E0`. A licensed structured variant catalog would preserve these values and pair them with photos. The published policy reviewed did not grant automated retrieval or image display. [Official Highland product](https://isagerstrik.dk/en/product/highland/?attribute_pa_color=chocolate-en) · [Published policy](https://isagerstrik.dk/en/shipping-and-refund/) | **0 / 53**, gated |

### Browser timing and acceptance

Three isolated headless Chrome sessions used `Malabrigo Rio` and selected Rios. Each includes real network activity and a fresh browser context. The local Python server was reused, so its ETag cache may have been warm. Image timings start when the picker is ready. The last column includes the first visible thumbnail's transfer and browser load event.

| Run | Input to online results, including debounce | Selection to usable picker | Picker to matched image response | Picker to first loaded thumbnail |
| --- | ---: | ---: | ---: | ---: |
| 1 | 590 ms | 307 ms | 1,299 ms | 1,446 ms |
| 2 | 578 ms | 405 ms | 1,243 ms | 1,386 ms |
| 3 | 607 ms | 313 ms | 1,245 ms | 1,378 ms |
| Median | **590 ms** | **313 ms** | **1,245 ms** | **1,386 ms** |

Additional browser runs verified the incomplete-token fallback for Peer Gynt, cancellation and suppression of a superseded suggestion, saving two catalog colors and a manual photo with independent weights and dye lots while image responses were held, and attaching the matched photo and provenance after saving and reloading. Automated fixtures cover ETag revalidation, 429 cooldown, permission-gated adapter configuration, variant-scoped image extraction and ambiguous matches. These timings are local measurements, not latency guarantees.

### Review follow-up

New lots default to one skein. Each lot has its own integer count and actual-weight option. The preview and submission calculate totals from the current per-skein specs. When weight per skein is unknown, enter actual grams or supply the missing weight. Unknown length remains blank in the purchase ledger.

The picker reports matched image references out of all colorways, and distinguishes a missing authorized source, catalog request failure, zero matches, partial coverage, and thumbnail download failures. Retry is available for failed requests and thumbnails. Verified image links remain attached to saved Stash colorways.

For broader coverage, maintain a product-level registry keyed by verified Ravelry ID and permalink, with manufacturer product identity, catalog URL, and a reviewable permission reference. Use a complete authorized collection feed for Knitting for Olive, an official product catalog for Sandnes Garn, an authorized numbered shade feed for DROPS, and a verified Shopify variant mapping for Cardiff. Validate the whole catalog and its color-to-image associations once per product before adding it to the registry.

### Automatic discovery validation

Measured December 12, 2026 on the local Web server. The adapter derived the manufacturer's product URL from the Malabrigo Ravelry permalink, verified the official embedded product title and shade ownership, and loaded one full Prismic-backed color card per lookup. Sock, Mechita and Rasta had no product-specific entries. Their browser thumbnails came from the official CDN. Render counts below are samples taken as soon as a visible thumbnail decoded in a fresh Chrome page. Lazy loading means they are smaller than total matched references.

| Product | Ravelry ID | Ravelry shades | Manufacturer shades | Matched | Unresolved (conflicts) | Chrome decoded sample | First / repeat lookup |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Rios | 62569 | 187 | 143 | 130 | 57 (1) | 3 | 1,298 / 1,187 ms |
| Arroyo | 74654 | 112 | 94 | 91 | 21 (2) | 1 | 1,332 / 1,094 ms |
| Sock | 26385 | 171 | 106 | 80 | 91 (1) | 1 | 1,478 / 1,108 ms |
| Mechita | 127348 | 104 | 77 | 76 | 28 (0) | 1 | 1,320 / 1,066 ms |
| Rasta | 46836 | 116 | 96 | 94 | 22 (1) | 4 | 2,045 / 1,127 ms |

Each live Malabrigo lookup used one Ravelry detail revalidation and two manufacturer requests for robots policy and the product page. Browser thumbnail requests were separate. The run used zero OpenAI and Brave calls. The optional brand-feed resolver and registry were tested with synthetic data for two separate products. When a brand policy explicitly permits web discovery, the fallback can use Brave first and OpenAI second, then verify the candidate's identity and explicit variants on an approved product path. AI supplies a candidate URL only. No live authorized feed or AI fallback was available for the gated brands in this run.

| Permission-gated product | Ravelry ID | Ravelry shades | Live manufacturer catalog or rendered image coverage |
| --- | ---: | ---: | --- |
| Knitting for Olive Heavy Merino | 155575 | 79 | Pending authorized collection access |
| Knitting for Olive Merino | 143049 | 133 | Pending authorized collection access |
| Sandnes Garn Peer Gynt | 887 | 152 | Pending authorized product catalog access |
| Sandnes Garn Sunday | 189641 | 117 | Pending authorized product catalog access |
| DROPS Kid-Silk | 24537 | 103 | Pending authorized shade feed access |
| Cardiff Cashmere Classic | 141320 | 91 | Pending authorized Shopify variant access |
| Isager Highland | 6867 | 53 | Pending authorized variant access |

Separately, Chrome verified the English picker, default quantity of one skein, both stepper controls, two independently counted lots and the saved photo on reload. Editing the specs to 50 g and 125 m produced 150 g and 375 m for three skeins. The form also saved a manual 12.5 g lot with unknown skein weight or length. Forced catalog and CDN faults verified separate failure messages and recovered with the retry button using the live catalog and thumbnail. The service worker installed and served cache version 13.
