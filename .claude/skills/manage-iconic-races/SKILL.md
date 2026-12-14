---
name: manage-iconic-races
description: Add, update, remove or re-check races in the curated "Iconic Europe" and "Iconic USA" lists (data/europe-races.json → europe.html, data/usa-races.json → usa.html) of the utmb-races app. Use when asked to add a race, refresh dates, registration windows or statuses, roll races over to their next edition, or clean up the non-UTMB race lists.
---

# Manage the Iconic Europe and Iconic USA race lists

Two pages show iconic trail races that are **not** in the UTMB World Series. There is no API for them. Both lists are maintained by hand from official race websites, and `app.js` renders them with the same table, filters and likes as the UTMB page.

| Page | Data | `<body data-page>` | Location format |
|---|---|---|---|
| `europe.html` | `data/europe-races.json` | `europe` | `"Place, Country"` (country mapped to Europe in `geo.js`) |
| `usa.html` | `data/usa-races.json` | `usa` | `"Town, State, United States"` (the state drives the "All states" dropdown) |

## What belongs on the lists
- A well-known trail, sky, mountain or ultra race in Europe or the USA. On the USA list, favour 100 km and 100 mile races plus a few true classics (Badwater, Barkley, Pikes Peak, JFK 50…).
- **Not** a UTMB World Series event. Check the event against `data/races.json`; the validator warns about likely matches. Events change hands. If a race joins UTMB ("X by UTMB"), remove it. Western States, The Canyons, Grindstone, Kodiak, Snowbasin, Chattanooga, Desert RATS, Speedgoat and Rothrock are UTMB already.
- One entry per race distance. Add only an event's iconic distance(s), not every course.

## Record format

```json
{
  "id": "tor-des-geants-330",
  "event": "Tor des Géants",
  "race": "TOR330",
  "startDate": "2027-09-12",
  "dateNote": null,
  "startLocation": "Courmayeur, Italy",
  "distance": 330,
  "elevationGain": 24000,
  "status": "lottery",
  "statusNote": "Lottery Feb 2027",
  "entry": "lottery",
  "series": null,
  "registrationOpens": "2027-02-01",
  "registrationCloses": "2027-02-14",
  "registrationNote": "Lottery application window; draw late Feb",
  "link": "https://www.torxtrail.com/",
  "terrain": ["mountain", "highAltitude", "nightTime"],
  "lastChecked": "2026-12-14",
  "sources": ["https://www.torxtrail.com/"],
  "checkUrls": ["https://www.torxtrail.com/en/registrations"],
  "checkNotes": "Lottery window announced in Jan on the registrations page; results by email and on the news page."
}
```

| Field | Rules |
|---|---|
| `id` | A kebab-case slug, which must stay stable and be **unique across both lists**: likes are stored by id, so renaming it loses users' likes. |
| `event`, `race` | `race` is the distance or race name shown as the main label. It can be empty when the event is a single race. |
| `startDate` | The next edition as `YYYY-MM-DD`, or `null` if it isn't announced. Then `dateNote` is required (e.g. `"Expected early Sep 2027"`). Never invent a date. |
| `startLocation` | See the table above. Use the country spelling `geo.js` uses (e.g. `United Kingdom`, `United States`). |
| `distance`, `elevationGain` | km and m D+ from the official course, as numbers (convert miles and feet). Use `null` if unknown. |
| `status` | One of `registration_open`, `available_soon`, `lottery`, `registration_sold_out`, `registration_closed`, `unknown`. This is the status **as of `lastChecked`**. |
| `statusNote` | Short, with dates: `"Lottery 1–15 Feb 2027"`, `"Opens 10 Dec 2026"`, `"Sold out; waitlist"`. |
| `entry` | One of `first-come`, `lottery`, `qualification`, `invitation`, `mixed`. |
| `series` | For example `Golden Trail Series`, `Western States Golden Ticket` or `Leadville Race Series`, or `null` if the race is independent. |
| `registrationOpens`, `registrationCloses` | The registration or lottery **application window** for the next edition (`YYYY-MM-DD` or `null`). Shown in the **Registration** column, e.g. "1 Nov – 15 Nov 2026" or "Opens 10 Dec 2026", and sortable by the next upcoming milestone. |
| `registrationNote` | Shown under the window: what it is and the follow-up dates (draw, results, waitlist). If the window isn't published, give the usual pattern: `"TBA; 2026 window was 1–15 Nov"`. |
| `terrain` | Same vocabulary as UTMB `playgrounds`: `mountain`, `highAltitude`, `glacier`, `singleTrack`, `hikingTrail`, `woods`, `hill`, `coastalPath`, `beach`, `road`, `nightTime`, `dayTime`. |
| `lastChecked` | The date you verified the record (`YYYY-MM-DD`). |
| `sources` | 1–3 URLs you actually used. Official site first. |
| `checkUrls` | **Not displayed.** The exact pages to open next time to re-check status and dates (registration, lottery, entrants list, news), most useful first. |
| `checkNotes` | **Not displayed.** 1–2 sentences on where the info lives and the yearly timing, e.g. "Lottery opens ~1 Nov on the entrants page; drawing first Sat of Dec." |

The category chip (20K/50K/100K/100M) is derived from `distance` in `app.js` (`categoryFromDistance`). Don't store it.

## Workflows

### Add a race
1. Confirm it isn't a UTMB event: `jq -r '.races[].name|split(" - ")[0]' data/races.json | sort -u | grep -i <name>`.
2. Research the next edition on the **official site** and its registration platform (UltraSignup, RunSignup, Life Time…): date, start place, distance, D+, how entry works, the registration/lottery window and the current state. Use news or calendars only to fill gaps, and say so in `sources`.
3. Fill `checkUrls` and `checkNotes` so the next refresh is quick.
4. Add the record. Keep the file sorted by `startDate` (nulls last), and set the top-level `updatedAt` to today.
5. If the country is new, add it to `geo.js`.
6. Validate (see below) and preview.

### Re-check statuses and dates (routine refresh)
Registration states change quickly around opening, lottery and sell-out dates. Sort by **Registration** to see which windows are next. For every race, or for those the validator flags:
- Open the record's `checkUrls` first and follow `checkNotes`. If they've moved, fix them.
- Re-verify `status`, `statusNote`, `registrationOpens/Closes/Note` and `startDate`, then set `lastChecked` to today.
- **Roll over** races whose `startDate` has passed. Set the next edition's date if it's announced; otherwise set `startDate: null` and use `dateNote`. Reset `status` (usually `available_soon` or `unknown`) and replace the registration window with the next one (or `null` plus a "TBA; last year …" note).
- If the facts are uncertain, prefer `unknown` or a `null` date with a note over a guess.
- To parallelise a big refresh, give each researcher the records with their `checkUrls`/`checkNotes`, and ask for a JSON patch keyed by id.

### Remove a race
Delete the record if the race joined UTMB, was discontinued or isn't iconic any more. Mention in the commit message why it was removed.

## Validate and preview

```sh
node .claude/skills/manage-iconic-races/scripts/validate.mjs
```
- **Errors** (exit 1) are schema problems: a bad id, date format, status or entry value, a country not mapped to the list's continent, a missing link or `lastChecked`, or an id that's duplicated (across both lists). Fix them before committing.
- **Warnings** are dates in the past, `lastChecked` older than 60 days, missing sources, distances, registration info, `checkUrls` or `checkNotes`, and names that look like a UTMB event. Resolve them or consciously accept them.

To preview: `python3 -m http.server 8000`, then open http://localhost:8000/europe.html or /usa.html.

Commit with a message like `Iconic races: add X, update statuses`. Push only if the user asks.
