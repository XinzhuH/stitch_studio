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

## Proposed Web implementation

1. **Live autocomplete.** Use a Ravelry-only suggestion route backed by `GET /yarns/search.json`. Debounce about 350 ms after at least three characters, keep at most one in-flight search per input, ignore superseded responses, and coalesce identical upstream calls. Render local Stash matches immediately. For an empty online result, try at most one broader query based on completed tokens and filter or rank the first page locally against the full input. Preserve keyboard navigation and explicit loading, empty and retry states. Give the backend a configurable conservative request budget, back off on 429, and honor `Retry-After` if supplied. These are application settings and do not assert a provider quota.
2. **Product selection.** On selection, fetch `/yarns/{id}.json?include=colorways` once and validate that the returned yarn and colorway IDs match the selected product. Use the actual nested fields and map source facts to editable specs, including grams, yardage converted to meters, fibers, needles and care. Prepopulate what the source supports, preserve source provenance, and keep nullable values empty. Do not fetch every search result's detail. Keep search usable when one product's detail fails.
3. **Visual colorway selection.** Build the primary picker using Ravelry colorway IDs and display the returned name or exact code. Add colorway thumbnails from authorized manufacturer catalogs or verified provider mappings. Preserve the existing Malabrigo integration and use explicit product-level and variant-level matches. Confirm mappings when source codes differ, and show a named or coded placeholder for missing images. Never assign a gallery photo to a shade by order, filename or popularity. Offer manual color entry and a user-owned photo when the referenced shade is absent. A product thumbnail, if separately licensed, belongs in the product header.
4. **Add to Stitch Studio Stash.** Show the selected colorway and source, let the user confirm specs and enter dye lot, quantity and notes, and atomically create or reuse the local product, colorway, lot and initial ledger entry. A read-only Ravelry credential supports the catalog lookup. The purchase stays in Stitch Studio. Preserve local edits and make retry or duplicate submission safe. Store only the selected data that the app is permitted to retain. Do not put third-party image copies, account identifiers, or raw catalog responses into backups.
5. **Acceptance.** Use all five benchmark cases and cover code-only and name-only variants, a verified Malabrigo image match and a missing-image case, nullable care, partial-input fallback, a superseded query, and a repeated save. Measure browser input-to-suggestions and selection-to-usable-picker separately from API latency. Before enabling Ravelry images or broader private caching, confirm permission for thumbnail display, attribution, retention and backups, and confirm an application quota if the developer portal omits it.
