# DayStrong

Personal React/TypeScript progressive web app for the verified 84-day strength,
glutes, mobility and conditioning programme. This is a PWA, not a React Native
APK or signed iOS application. No app-store publishing is required.

## Run locally

Requires Node.js 22.12+.

```powershell
Set-Location C:\Users\priybansal\workout-companion
npm ci
npm run build
npm run preview
```

Open `http://127.0.0.1:4173`. Development with hot reload: `npm run dev`.
If npm 10 encounters its peer-resolution `edgesOut` error, use a temporary newer
resolver without changing your global installation:

```powershell
npm exec --yes --package=npm@11 -- npm ci
```

## Features

- Separate **Calisthenics** 60-day programme: physique-first lower Monday/Thursday,
  upper Tuesday/Friday with push-up/pulling/crow practice, steady conditioning,
  core and mobility Wednesday. Eight weeks plus reduced-dose review days.
  Proposes the next Monday; confirm date/readiness in Plan. Original programmes
  and their workout logs remain unchanged.
- Calisthenics has actual variation/setup, load/reps/hold/RPE/RIR logs, conditional
  comparable-exposure progression, planned reduced weeks, working-set balance,
  a skill scoreboard, Day 1/30/60 physique observations and three CSV downloads.
  Health/nutrition/weight are shared by actual date; skills are not seeded from
  historical claims. Ring assistance is not labelled as measured resistance.
- Adapted lower-body strengthening and steady walking videos are paired with
  honestly labelled push-up, pulling, crow and compression technique lessons.
  Explicit coach-guided core and mobility steps preserve the assigned doses;
  optional Saturday hip mobility is not extra weekday training.
  Existing playback consent, offline plan/log support and private backups apply.
  No advanced inversions, overhead triceps extensions or guaranteed milestones.
- Calisthenics Today is a numbered coach-guided route: warm-up, assigned
  skill/strength practice, supporting exercises and cool-down. Only required
  videos appear, in execution order, with exercise logs inside their step.
  No generic upper-body video duplicates ring/push-up work; Wednesday has one
  walking/core/compression/mobility route rather than alternative video menus.
  Tutorials are short teaching references, not complete workouts. Step links
  never mark completion. Plan can export the full ordered sequence CSV.
- **Library -> Calisthenics workouts** collects every unique assigned resource,
  including warm-up, skill lessons, strengthening, walking and optional recovery.
  Search by trainer/skill/session, filter lessons versus follow-alongs and play
  with consent. Browsing never changes the active programme or records exercise.
- Separate **30-day block** and **Workout 84 days** programme selectors. Old
  backups still open in the original programme; switching never rewrites its
  source, holidays, dates or session logs. Choose one programme, not both.
- Dumbbell/floor-based recomposition split: lower Monday/Thursday, upper
  Tuesday/Friday, easy conditioning/core Wednesday, optional Saturday, Sunday
  rest. Default Friday start is 6 November 2026, ending 5 December.
- Controlled first-week loads with conditional double progression, explicit
  rest/tempo/substitutions, actual variations and separately stored RPE/RIR logs.
  No initial kg, medical clearance or actual measurements are invented.
  Symptoms/pain hold progression; a symptom report clears readiness flags.
- A complete downloadable/printable 30-day HTML report and calendar,
  exercise-prescription, daily-tracker and set-log CSVs. Includes weekly primary
  muscle working-set calculations, protein/recovery guidance, original-source
  references and reasons for programme changes.
- Day 1/15/30 waist/hip prompts, Day 1/30 photo checkboxes, equal-load/same-side
  performance comparisons and a Day 1 versus Day 30 assessment. Photos stay in
  your own photo library; no image upload or paid analysis.
- Prominent adapted full-session YouTube follow-alongs for each 30-day strength
  session, the walking portion of Wednesday and optional Saturday recovery.
  Caroline Girvan IRON videos have description-confirmed strength patterns;
  growwithjo provides steady walking and Yoga With Adriene optional recovery.
  Tuesday/Friday deliberately reuse a source with different substitutions.
  Rest and measurement-only days have no compulsory video.
- Adaptations and the current set/rep/rest/effort card remain available inside
  the video player, before consent to load YouTube. Keep card exercise order,
  pause for prescribed rests and skip surplus sets, finishers and unsupported
  movements. Never do the full video plus the entire card as two workouts.
  Video runtime is not a training-duration target: initial walking is still
  10-15 minutes total. Watching never completes sets or sessions.
- Follow-along public availability, titles/channels/runtimes, embed flags and
  official descriptions were checked via YouTube API on 6 November 2026.
  This is not a frame-by-frame movement audit or future availability guarantee.
  Original 84-day source metadata is unchanged. Download the videos CSV or
  updated HTML report for dated links and required adaptations.
- 30-day settings are in its **Plan** tab. Health/nutrition are shared by actual
  date; exercise logs are isolated. Reminders follow the active programme and
  do not invite extra training when either programme already has a record
  for that date. Holiday replanning remains specific to the preserved 84 days.

- Light, dark and system appearance, with a quick header switch and a backed-up
  preference. Larger mobile navigation, date controls and filter touch targets.
- Device-local Today view and a reschedulable 84-day calendar.
- Weekday split preserved when the start date changes; planned deloads retained.
- Reviewable day swaps with adjacent hard-session recovery warnings, explicit
  confirmation before moving recorded history, and an original-date reset.
  Logs follow their original session IDs; daily check-ins never move.
- Holiday Mode with unavailable dates and reviewable pending-workout replanning.
  Monday-Saturday slots, Sunday rest and a five-required-session calendar-week
  cap allow catch-up without a compulsory sixth session. The finish can extend.
- Forty verified individual videos, in-session playback order and a searchable library.
- A separate **My saved workouts** library for personal YouTube video links,
  with your own names/notes, search, editing, confirmed removal and playback.
  Watch, short, live and embed URLs are normalized to an individual video;
  duplicates are rejected. Saving never changes the 84-day plan or completes
  workouts. Personal links and metadata are not reviewed or verified.
- Explicit **Complete**, **Rest day**, and **Not done** outcomes for each day.
- Rest/missed outcomes are not counted as completed required workouts.
- Prescribed exercise cards with per-set/per-side load, reps/time and RPE logs.
- Workout Mode with a saved next/previous exercise guide, or an ordered video
  guide on mobility/cardio days. Viewing steps never completes sets or sessions.
- A pause/resume rest timer with 30/60/90/120-second presets and extra recovery
  time. It keeps time across app tabs using a deadline, not callback counts.
  Refreshing resets the timer; phone backgrounding may delay its finish notice.
- Private per-session notes in the training journal and JSON backups.
- Current-schedule exercise history and recorded bests with separate left/right
  records and explicit total/per-hand load units. Best load is ranked before
  reps at that load; bodyweight holds use seconds. No estimated max lifts.
- Weekly completion, set/side entries, logged RPE, protein and sleep summaries.
  Missing values are excluded rather than counted as zero.
- Optional daily weight, seven-day weight average, protein, steps, sleep, energy,
  waist/hip measurements and a photo-taken checkbox. Images are not uploaded.
- A dated Nutrition diary with breakfast/lunch/dinner/snack entries, calories,
  protein, carbs and fat totals, gram-based USDA portions, manual recipe/label
  entries, editing/removal, a seven-day protein graph and a full macro history.
  Unknown nutrients stay unknown; no calorie-restriction target is prescribed.
- Reusable usual meals and ingredient-based recipes, with batch servings,
  portion-scaled logging, search, editing and confirmed removal. Saving a recipe
  does not log it as eaten; earlier logged snapshots never change with a recipe.
- A dated weight editor on Today and Progress, with update/delete controls,
  7/30/84-day/all-time graphs and a seven-calendar-day moving-average trend.
  Graph spacing uses actual dates; missing days are not filled with zero.
- Local-only storage, validated JSON export/import and corrupt-data protection.
- Offline app shell, calendar and logs after an initial online visit.
- Android home-screen installation and iPhone Safari Add to Home Screen support.

## Playback and privacy

Videos require internet. The privacy-enhanced YouTube iframe is loaded only
after pressing **Load video**; **Open in YouTube** is always available as a
fallback for unavailable embedding/fullscreen or network restrictions.
The app does not download videos, bypass restrictions, store YouTube OAuth
credentials, or send fitness logs to YouTube.

Progress is stored under `daystrong.state.v1` in this browser's localStorage.
It is **not encrypted** and does not sync across devices. Anyone with access to
the browser profile may access it. Export before clearing browser/site data,
switching devices, changing browsers, or moving to a different hosting origin.
Backups contain personal fitness logs and should be kept private.
Saved YouTube links and labels stay device-local and are included in backups;
they are not added to your YouTube account or playlist. No video metadata is
automatically fetched. Opening the player still requires explicit **Load video**
consent. The personal library supports up to 200 links and stays visible/editable
offline, but video playback requires internet.

Nutrition searches also stay on-device. The app includes 7,793 foods from
USDA FoodData Central SR Legacy: final reference release April 2018, published
in FoodData Central April 2019. It is not a live/current brand or recipe
database. Choose raw/cooked preparation and edible grams carefully; values
are estimates. Manual entries use nutrition for the entire portion you logged.
The packaged database is loaded separately and precached for offline use.
No API key, backend or third-party search request is needed.

On dates with food entries, protein totals come from the diary, not a sum of
diary protein and an earlier protein-only check-in. Earlier check-ins are
preserved and used again if all food entries for that date are removed.
Protein missing from any meal excludes that date from protein averages;
known subtotals are still shown explicitly as partial. Saving other habits
does not overwrite earlier protein-only values. Nutrition remains tied to
actual dates when workouts are swapped or the programme start date changes.
Food snapshots are included in validated JSON backups.

Use **Save as usual meal** in the food editor to keep one repeatable portion,
or **Add to recipe** for each ingredient in the entire batch. Include oils and
sauces, then name the recipe and set the whole batch's serving count. The library
logs the number of servings eaten on the selected diary date and meal slot.
Each press adds a new entry; accidental duplicates can be removed in the diary.
If an ingredient lacks a nutrient, that recipe nutrient remains unknown, not
a complete subtotal. Recipe ingredients retain their USDA/label values.
Editing ingredients means removing the old ingredient and adding its corrected
portion through the food editor. Up to 100 meals/recipes and 50 ingredients per
recipe are supported, within the existing 5 MB storage/backup limit.
Recipes and the appearance preference are included in backups; older backups
without these optional fields remain valid. No photo analysis or paid AI,
database or backend service is used.

Changing the start date creates a different workout-log namespace; old logs
remain in backups and reappear if that original start date is restored.
Daily check-ins always remain tied to their actual calendar date.
Weight entry defaults to today's actual date, even while previewing another
workout. Future-dated measurements cannot be added; any previously imported
future entries are excluded from graphs and can be selected for correction.

Use **Plan > Move or swap workout dates** to review and confirm a swap within
the 84-day schedule. One session remains on each date. Original training weeks,
phase/deload prescriptions and exercise targets move with their sessions.
Week selectors and summaries therefore represent original training-week
groups, not necessarily consecutive calendar weeks after custom swaps.
Recovery warnings are a basic check, not a medical assessment or guarantee.

## Holiday Mode and missed workouts

Use **Plan > Holiday Mode**, or **Unavailable for this workout?** on an
unrecorded required workout. Add a single unavailable day or an inclusive date
range, then **Review flexible plan** and **Confirm flexible plan**. Nothing
changes until confirmation. Remove ranges and review again to change a saved
holiday; **Reload saved holidays** discards only unsaved holiday edits.

The queue retains all unrecorded required workouts, including overdue ones,
in their current planned order. It never schedules them before today or their
original/manual-plan date. A missing log is not proof of missing training:
review the overdue count and record what actually happened before replanning.
Recorded Complete, Not done, Rest day, session notes and nonempty set values
pin that workout to its existing date. They are never automatically retried,
deleted or moved, even if a holiday range includes them. Merely viewing a guide
step does not pin an otherwise unrecorded workout. Daily health/nutrition logs,
saved meals, videos and exercise prescriptions are kept unchanged.

New placements use Monday-Saturday, never Sunday, with at most five required
sessions per Monday-Sunday calendar week. Recorded slots count toward that
cap. Demanding upper/lower sessions get a calendar recovery day between the
same hard group; the full-body workout's upper work remains light. This is a
basic date rule, not guaranteed 48-hour recovery or medical clearance. Existing
recorded conflicts are preserved rather than rewritten. After a longer break,
ease back according to readiness; calendar time never earns a weight increase.

Training-week numbers and deloads remain original programme blocks, not elapsed
calendar weeks. The planned finish can extend beyond 84 calendar days.
Optional/rest session dates can be released for unavailable/catch-up days;
their videos remain in the Library. Dates without a scheduled session are
recovery/unavailable days and still allow dated check-ins and nutrition logs.
Future gaps are visible through unavailable ranges and the proposed date table;
the training-week list shows assigned sessions, not every intervening date.

Manual swaps remain available between assigned dates, with Holiday Mode's
recorded-date, Sunday, unavailable-date, weekly-cap and recovery protections.
The original-date reset is disabled while a flexible plan is active; remove
holidays and review a new plan instead of rewriting history.
Date overrides and holiday dates are included in validated backups and work
offline. Older backups remain accepted. Input limits are 365 consecutive
dates per range, 3,650 unavailable dates per programme and 10,000 planning-day
search steps; exceeding them produces an explicit error without saving.

## Custom alerts

In **Settings > Custom alerts**, opt into workout reminders and/or holiday and
rescheduling alerts. Choose a device-local workout time and custom messages
(up to 160 characters), then save. The header bell opens the latest 30 alerts;
dismiss one or open its Today/Plan action. Preferences and inbox are private
browser-local data included in validated backups. Older backups still work.

Workout reminders apply once per programme/day to today's unrecorded required
workout. Optional sessions, rest, recorded outcomes/notes/sets and unscheduled
holiday gaps do not trigger them. Opening the app after the chosen time can
produce that day's reminder, never a backlog of missed days. Changing the time
does not resend an already issued reminder. Holiday/date alerts follow saved
calendar changes, including manual swaps, not drafts or previews. Enabling
alerts does not claim that the existing plan just changed.

In-app alerts need no permission. **Allow browser alerts** requests permission
only when clicked; enable the browser option and save to use it. Custom messages
can appear on a lock screen, so avoid sensitive details. Unsupported or denied
browser permission does not prevent in-app reminders. Browser delivery errors
are shown explicitly with a retry action; a delivery attempt is saved first to
avoid repeatedly popping up the same alert on reload. Turning browser alerts
off cancels pending browser deliveries, without deleting the inbox.

This is not a background push service: checks run about once per minute while
DayStrong is open and when it returns to the foreground. Sleeping/throttled tabs
can delay them. Closing the app does not schedule an OS alarm. iPhone browser
notifications may require an installed Home Screen app and compatible iOS.
There is no notification backend, email service, subscription or extra Azure
resource.

## Install on phones

The local preview address refers to the current computer, not a phone.
Phone installation requires the published **HTTPS** address. LAN HTTP does not
provide normal PWA installation/service-worker support.

- iPhone: open the eventual HTTPS address in Safari, use Share/More, then
  **Add to Home Screen**; enable **Open as Web App** when offered.
- Android: open it in Chrome and choose **Install app** / **Add to Home screen**.
- Hosting does not automatically make progress sync; data stays device-local.
- The deployable static site is the generated `dist` directory.
- A public static host exposes the programme/app bundle, not local tracker
  data. Restrict host access separately if the app itself must be private.

## Azure publishing

App URL: https://blue-island-074405400.3.azurestaticapps.net/

Private repository: https://github.com/priyabnsal/daystrong

Deployment history: https://github.com/priyabnsal/daystrong/actions

Azure resource: https://portal.azure.com/#resource/subscriptions/4a63767e-131b-42cf-84e8-011d1f4418bc/resourceGroups/rg-daystrong/providers/Microsoft.Web/staticSites/daystrong/overview

The target is Azure Static Web Apps **Free**, resource `daystrong` in resource
group `rg-daystrong`, using the personal Visual Studio Enterprise subscription.
Only the static app is hosted: no paid App Service, database or API is needed.
The Free plan has quotas and no production SLA; do not upgrade the SKU or add
paid resources without reviewing costs. Private-repository GitHub Actions also
uses your GitHub plan's included runner minutes; review GitHub billing before
enabling paid overages.

The private GitHub repository contains the app source. Its privacy does not
make the deployed website private. `.github\workflows\azure-static-web-apps.yml`
checks tests/lint/build and publishes pushes to `main`. Pull requests targeting
`main` run those checks without deploying. Deployment uses the repository
Actions secret `AZURE_STATIC_WEB_APPS_API_TOKEN`, never a committed token.

### First publication

1. In [Azure Portal](https://portal.azure.com), select the personal Visual Studio
   Enterprise subscription, not a corporate default subscription.
2. Create resource group `rg-daystrong` and Static Web App `daystrong`, choosing
   **Free**, **East Asia**, and source **Other**. The workflow in this repository
   handles GitHub publishing; a second portal-generated workflow is unnecessary.
3. In the Static Web App overview, use **Manage deployment token**. Add that
   value to GitHub repository **Settings > Secrets and variables > Actions**
   as `AZURE_STATIC_WEB_APPS_API_TOKEN`. Never paste it into source files,
   issues, or chat. CLI setup can transfer it directly without displaying it.
4. Push this app to the private repository's `main` branch. In its **Actions**
   tab, wait for **Publish DayStrong** to succeed.
5. In Azure **Static Web App > Overview**, open the generated HTTPS URL.
   Export any local-preview progress and import that JSON backup on the
   published origin before switching permanently.
6. Open that HTTPS URL on each phone and use the home-screen instructions above.
   Export/import to move logs between browsers or devices; hosting adds no sync.

### Publish updates

Use the project's `feature/* -> develop -> main` workflow. Merging into `main`
publishes automatically. Alternatively, GitHub **Actions > Publish DayStrong >
Run workflow** republishes the selected `main` revision.

With GitHub CLI authenticated, the equivalent manual publishing command is:

```powershell
gh workflow run azure-static-web-apps.yml --repo priyabnsal/daystrong --ref main
```

Azure **Overview** provides the public URL and SKU. GitHub **Actions** provides
build/deployment logs. To rotate a deployment credential, reset the token in
Azure and replace the GitHub Actions secret, then rerun the workflow.
Keep tokens out of terminal transcripts and backups.

## Checks

```powershell
npm test
npm run lint
npm run build
# Start npm run preview in another terminal first.
npx playwright install webkit
npm run test:e2e
```

Browser scenarios use installed Microsoft Edge for desktop/Android-sized
viewports and Playwright WebKit for a 440 x 956 iPhone Pro Max-sized viewport.
Emulation is not a substitute for testing on the physical phone. Automated
playback tests stub the external player; live YouTube playback still depends on
network access and the video's current embedding permissions.

`npm audit --omit=dev` checks shipped dependencies. The PWA build-tool dependency
tree currently has upstream low/moderate advisories without a compatible
automatic fix; review updates before deployment rather than using
`npm audit fix --force` to install an incompatible toolchain.

## Programme sources

`src\data\foods.json` is a compact, CC0/public-domain derivative of the
[official USDA SR Legacy JSON archive](https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_json_2018-04.zip).
Archive SHA256:
`0fe8ae486a2c8eb42cb96413f058deb51863a46c8fb8eeb4b1fb45006dd338ef`.
It retains FDC IDs, descriptions, categories and per-100 g energy (nutrient
1008, kcal), protein (1003, g), carbohydrate by difference (1005, g) and fat
(1004, g). Missing values are never fabricated.
[Data documentation](https://fdc.nal.usda.gov/data-documentation/) and
[licensing](https://fdc.nal.usda.gov/api-guide/).

`src\data\program.json` contains the verified video catalogue and original
calendar. `src\program.ts` implements device-local scheduling and coaching
overlays. Do not copy trainer weights or interpret all original video intervals
as extra working sets: the exercise-card quotas and recovery limits take priority.
Metadata verification is not a frame-by-frame technique or medical assessment.
