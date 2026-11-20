# Visualization study: design decisions and ground truth

Decisions only. Every **Justification** line is left for the researcher to write;
nothing here argues for a choice. Keep this file in step with the code: when a
decision changes, change it here in the same piece of work.

Code: `app/study.tsx` (page), `components/sections/study*.ts` (design, session,
text, colors, data), `components/sections/StudyMap.tsx` +
`studyDotMap/` (map). Debug page: `app/study-debug.tsx`.

## Session structure

- Design versions: every response (screening and trial) logs `designVersion`.
  v1 (first pilot, three participants finished, one dropped out): tasks
  interleaving highest/lowest and high/low questions, 0.6 / 0.4 tolerance
  cutoffs, fixed-list seed `study-list-v1`, 48 trials. Its data is archived as
  `responses-v1.jsonl` (and `assignments-v1.json`) on the study server. v2: the
  structure below, fixed-list seed `study-list-v2`. Browser-stored progress is
  keyed by the version, so a participant who did v1 starts fresh on v2.
  Assignment counts were reset at the v2 deploy.

- Live study (between subjects): each participant is assigned ONE variable by the
  server and does all three tasks on it. The single-species and "can it tolerate"
  tasks are each split into two parts, one direction per part (16 trials each):
  all "highest" questions then all "lowest" for the single-species task, all
  high-end then all low-end questions for the impression task; the comparison task
  is one block of 16 pairs. A session is 80 trials (five blocks) for temperature,
  precipitation, solar radiation and snow, and 64 (four blocks) for the control,
  which has only the high-end impression part. The two parts of a task run one
  right after the other, their order randomized per participant, and each part
  has its own explanation slide (the second says "This part switches the
  question.") with a practice trial of that direction. Assignment (`POST /study/assign`) gives each new
  participant the variable with the fewest assignments so far (equal shares in
  arrival order; ties go in the order bio1, bio12, rsdsmean, scdur, cfvo), is
  idempotent per participant id, and happens after the color-vision screening, so
  excluded participants do not take a slot. Assignments are stored in
  `assignments.json` next to the responses. All five variables, including the
  control, get equal weight. Decision: keeps the session short.
- Conditions (colormap x bounds): thematic | neutral, crossed with observed |
  global. Every block uses each of the four cells equally (4 each at 16 trials).
- No species appears twice in a session (the fixed list is built per variable, so
  a species can appear in several variables' lists, and the impression blocks are
  built before the others so their scarce yes/no pools are not used up).
- Fixed species list: every participant gets the same species, pairs, questions
  and correct answers (generated once from the fixed seed `study-list-v1`,
  logged as `design.listSeed`, built over all variables and tasks so restricting
  a pilot session never changes a block's species). Decision: removes
  between-participant differences in the underlying data as a confound.
  Changing the seed, the selection code, the trials per block or the species data
  changes the list.
- What varies per participant (seeded by the participant id, logged as
  `design.seed`, so a session can be rebuilt from it): task order, which part of a
  two-part task comes first, trial order within a block, and the condition each species is shown in. The four
  conditions are rotated by a random offset per block, so a species appears in
  every condition across participants (`design.condition` is the shown one,
  `design.fixedListCondition` the list's base, and `design.conditionRotation`
  the offset). Left/right position in the comparison task and the question and
  answer per trial are part of the fixed list.
- Multi-variable sessions (stages, one variable each, in random order, 8 trials
  per task) still exist for piloting: `?variables=bio1,bio12` overrides the
  assignment (and uses the same 16-trial blocks), `?tasks=single|compare|impression`.
- Justification: _to be written_

## Variables

| Stage variable | Id | Units shown | Control |
|---|---|---|---|
| Annual mean temperature | `bio1` | °F | no |
| Annual precipitation | `bio12` | in | no |
| Mean solar radiation (CHELSA `rsdsmean`; replaced `direct_sun`, which replaced `terrain_shade`) | `rsdsmean` | `#3b3b3b` to `#fcdb42` (Schloss lab pair with the largest sunshine association difference of all 1,848: 0.01 to 0.93, lightness span 63; replaced `#000000` to `#fcdb42`, which ranks 2nd at 0.923 vs 0.925) | `#3b3b3b` to `#73f5b0` (sunshine association 0.01 to 0.34, same dark end, lightness span 63) |
| Snow cover duration (MODIS `scdur`) | `scdur` | days | no |
| Coarse fragments in the soil (SoilGrids `cfvo`) | `cfvo` | % | yes (no thematic association) |

- Justification: _to be written_

## Colormaps

- Thematic vs neutral, per variable. Bounds: observed (species' displayed range)
  vs global (catalog render min/max).
- Legend shows the species' observed min/max (`legendRange='observed'`); the
  legend is hidden until the map is ready.

| Variable | Thematic | Neutral |
|---|---|---|
| `bio1` | coolwarm (blue to red) | PRGn (ColorBrewer purple to green, diverging like coolwarm; no red or orange; L* 13, 63, 97, 73, 14 at 0/25/50/75/100%; replaced YlGn, which is sequential) |
| `bio12` | `#ea1d1d` to `#4dc7e8` (Schloss lab pair with the largest water association difference of all 1,848: 0.01 to 0.86, lightness span 25; replaced `#72005e` to `#4dc7e8`, which ranks 35th) | `#ea1d1d` to `#d5b811` (water association 0.01 to 0.04, same dark end, lightness span 25) |
| `rsdsmean` | `#000000` to `#fcdb42` (Schloss lab pair, sunshine association 0.01 to 0.93, lightness span 88; ranks 2nd of 1,848, the top pair is `#3b3b3b` to `#fcdb42` at 0.925 vs 0.923) | `#000000` to `#73f5b0` (sunshine association 0.01 to 0.34, lightness span 88) |
| `scdur` | brown to white | viridis |
| `cfvo` (control) | purple `#7a0177` to pale pink `#fde0dd` (arbitrary; flipped from pale pink to purple so it runs dark to light like the neutral ramps) | viridis |

- The Schloss pairs come from `SchlossVRL/assign-infer-colormaps`
  (`allSunshinePairs.csv`, `allWaterPairs.csv`). Interpolation between the two
  endpoints is linear in RGB (the paper's own interpolation was not used).
- Lightness direction (L* along each ramp, low to high value): every neutral ramp
  and the control ramp run dark (low) to light (high). Measured L* at the ends:
  viridis 15 to 91 (neutral for `scdur`, `cfvo`); PRGn 13 to 14 with a light middle (neutral for `bio1`); `bio12` neutral 50 to 75;
  `rsdsmean` neutral 25 to 88; `cfvo` thematic 28 to 91. Not part of that rule:
  the thematic ramps are `bio1` coolwarm (diverging, lightest in the middle:
  38, 72, 87, 72, 37 at 0/25/50/75/100%), `bio12` 50 to 75 (L* dips from 50 to 48
  before rising), `rsdsmean` 25 to 88 and `scdur` 43 to 100. Decision: the
  dark-to-light direction is kept the same across the non-thematic and control
  ramps; the lightness span differs between them.
- Neutral pair chosen at the same lightness span as the thematic pair, with the
  weakest association at the light end at that span (sunshine) or the weakest
  association at both ends (water, same dark end as the thematic pair).
- Justification: _to be written_

## Map and crop

- Dedicated study map (`StudyDotMap`): flat Mercator MapLibre, raster basemap,
  dots drawn on a canvas.
- Species table: 2,000 to 5,000 observations (not obscured, coordinate
  uncertainty at most 500 m); species kept when at most 1% of observations fall
  outside one 800x480 px window at zoom 4 (`viewBox`). Only observations inside
  the window are displayed, scored, and used for observed bounds. 1,361 species.
- Observations with no value for the variable are not shown.
- The study page always renders in the light theme (light basemap), whatever the
  system or saved setting (`FORCED_LIGHT_PATHS` in `hooks/useColorScheme*.ts`).
- Basemap theme per variable (the page itself stays light): dark basemap for
  temperature (`bio1`) and snow (`scdur`), light for precipitation, solar
  radiation and the control (`basemap` in `studyVariables.ts`). It applies to that
  variable's trial maps, welcome example and practice trials. Observed contrast
  of the ramps against the flat basemap colors (light: land `#fafaf8`, water
  `#d4dadc`; dark: land `#0e0e0e`, water `#2C353C`), share of the ramp below
  3:1 (thematic light/dark, neutral light/dark): `bio1` 80%/20%, 53%/48%;
  `bio12` 53%/49%, 82%/21%; `rsdsmean` 59%/41%, 59%/42%; `scdur` 85%/17%,
  53%/48%; `cfvo` 58%/43%, 53%/48%. Decision: per-variable (not per-trial) so
  the basemap is constant within a participant.
- Justification: _to be written_
- Map height follows the window height (window height minus 300 px, minimum 480).
- Timer starts only when the block intro is dismissed and every map in the trial
  is drawn and settled (15 s timeout; unverified maps are logged as
  `mapsVerified: false`).
- Justification: _to be written_

## Task 1: single species

- Prompt: find the highest or lowest observation for the variable (per-variable
  wording in `studyVariables.ts`). Click the dot, then Next.
- Pool: species whose spread (max minus min of displayed values) is in the top
  quartile for the variable and which have at least 1,500 displayed values.
- Species spread across spatial-entropy quartiles (one per quartile per round of
  4). Two blocks per participant: 16 trials all asking for the highest, 16 all
  asking for the lowest (not interleaved).
- Correct answer: the displayed observation with the extreme value. Logged:
  selected observation, truth, value difference, distance in km, and the rank
  error: `rank` (how many displayed dots are strictly more extreme than the
  selected one, ties count as equally good), `dotCount` (displayed dots with a
  value) and `rankError` = rank / (dotCount - 1) (0 = the extreme, 1 = the
  opposite extreme). Both the value-based error (value difference as a share of
  the species' range) and the rank error are reported; either can also be
  recomputed afterwards from the logged selection.
- Justification: _to be written_

## Task 2: comparison

- Prompt: which of two species' observations has the higher average value. Two
  maps side by side; F = Map A, J = Map B; submits immediately.
- A pair qualifies when: means differ by 1.5 to 3.5 standard deviations of the
  species means (per variable); spreads within 0.5 x the variable's median
  spread; entropy gap at most 0.12; observation counts within a factor of 2;
  different genus; observation mean and occupied-cell mean agree on the higher
  species (cell-mean gap at least half the mean gap).
- Selection (16 pairs per block, greedy): first the pair whose two species' regions
  have been used least so far in the block (so pairs spread over the world), and
  among those the highest adversarial score. A species' region is the center of its
  map window on a 30 degree longitude x 20 degree latitude grid. There is no
  threshold on the adversarial score.
- Adversarial score = the lower-mean species' `relativeMean` minus the higher-mean
  species' (`relativeMean` = (mean - min) / (max - min) of its displayed values);
  positive means that, with observed bounds, the lower-mean species tends to look
  "hotter/wetter/..." than the other. Decision: region diversity is prioritized
  over the score.
- Logged per comparison trial: `design.relativeMean` for each map,
  `design.adversarialScore`, `design.regions` (the two species' region cells).
- Observed result for the fixed list at 16 pairs (distinct regions of 32 species
  slots; adversarial score min / median / max; pairs with a negative score):
  `bio1` 32, -0.15 / 0.28 / 0.54, 4; `bio12` 26, -0.29 / 0.01 / 0.52, 7;
  `rsdsmean` 29, 0.02 / 0.24 / 0.47, 0; `scdur` 19, -0.77 / -0.28 / -0.15, 16;
  `cfvo` 23, -0.09 / 0.07 / 0.17, 5. Before this change, precipitation's 16 pairs
  were Southeastern US species (mean about 55 in) against Southwestern/Baja desert
  species (about 10 in), 16 distinct regions of 32 slots.
- Status: deployed as design v2.
- Correct answer: the species with the higher mean over displayed observations.
- Higher species on the left in half the trials.
- Justification: _to be written_

## Task 3: impression

- Prompt: "Can this species tolerate <condition>?" Yes/No. F = Yes, J = No (or
  click). Dot popups are disabled for this task (so exact values cannot be read).
- Wording per variable:

| Variable | High end | Low end |
|---|---|---|
| `bio1` | hot conditions | cold conditions |
| `bio12` | wet conditions | dry conditions |
| `rsdsmean` | very bright, sunny conditions | dim, cloudy conditions |
| `scdur` | long, snowy winters | snow-free winters |
| `cfvo` | rocky soil | fine, non-rocky soil |

- Two parts, not interleaved: 16 questions all about the high end, then 16 all
  about the low end (order randomized per participant). Each part has 8 yes and
  8 no (shuffled) and 4 trials per condition cell. Exception: `cfvo` (rock) has only the
  high-end part (16 trials); its low-end question is not asked (nearly every
  species tolerates fine soil). Species spread across spatial-entropy quartiles
  where possible.
  Each condition x correct-answer cell gets the same number of trials in a part
  (2 yes and 2 no per condition at 16 trials; every condition has equal yes and no
  correct answers), so condition is not confounded with the correct answer.
  Status: deployed under design v2 (no v2 rows had been collected yet).
- Pool: every species in the study table with at least 1,500 displayed values
  (not restricted to the high-spread pool).

### Ground truth (default rule: percentile)

- Each species' practical extremes are its 1st (low end) and 99th (high end)
  percentile of the variable, over all its quality-filtered observations
  (not obscured, coordinate uncertainty at most 500 m), not cropped to the map
  window.
- Those extremes are ranked across all plant species with at least 10 such values
  for the variable (about 75,900 species; 73,200 for `cfvo`). Ties share their
  mid-rank.
- Tolerance percentile (0 to 1, higher = more tolerant): low end = 1 minus the
  percentile of its 1st-percentile value (lower value = more tolerant); high end
  = percentile of its 99th-percentile value.
- Yes: tolerance percentile at least 0.9 (the species' own extreme is more
  extreme than that of 90% of plants). No: at most 0.1. Species between are never
  used. Decision: strict cutoffs so every answer is clear; earlier cutoffs were
  0.6 / 0.4. Study-table species available at 0.9 / 0.1 (yes / no): temperature
  low 150 / 17, high 14 / 76; precipitation low 164 / 25, high 88 / 89; solar
  radiation low 166 / 62, high 171 / 104; snow high 194 / 10; control low 379 / 6,
  high 257 / 46.
- Generated data: `components/sections/studyStageExtremes.ts` (values in display
  units: °F, in).
- Justification: _to be written_

### Ground truth (exception: `scdur`, low end, "snow-free winters")

- Yes: 1st percentile of snow-cover days is 0. No: 1st percentile is 30 days or
  more. Between is never used. Logged as `design.groundTruthRule: 'absolute-days'`
  (other impression trials: `'percentile'`).
- Why this rule differs (observed, not a justification of the thresholds): 1,092
  of the 1,361 study species have a 1st percentile of exactly 0 days, which
  ties; under the percentile rule 162 of the 269 "no" species had under 7 days.
  There are species with a high minimum (e.g. *Pinus albicaulis* 123 days,
  *Phyllodoce breweri* 121, *Caltha chionophila* 92, *Sempervivum montanum* 80),
  so the question has real "no" answers. History: the low-end snow question was
  turned off briefly (nearly every species is a "yes" under the percentile
  rule) and then re-enabled with this rule.
- Justification: _to be written_

## Access and screening

- Access: unguessable link, `?k=<key>`. The backend holds the valid keys in the
  `STUDY_ACCESS_KEYS` environment variable (comma-separated); when it is unset
  (local dev) no key is checked. `GET /study/access?k=` answers 200 or 403; the
  page refuses a 403 up front. Every posted response carries `accessKey`, and the
  backend rejects a missing or wrong key with 403.
- `participantId` must match `[A-Za-z0-9_-]{1,64}`; the response endpoint stays
  rate limited (`120/minute` per client).
- Color-vision screening, once at the start: "Do you have any color vision
  deficiency (color blindness), for example difficulty telling red from green?"
  Yes/No, self-report. "Yes" ends the session with a thank-you; "No" continues.
  Logged either way as `{mode: 'screening', colorVisionDeficiency}` with the
  participant id and access key.
- Resume after reload: the participant id, screening result and current trial
  index are kept in the browser's `localStorage` (key `ww-study-progress:<k>`).
  A reload or reopened tab continues the same participant and session (rebuilt
  from the id) at the same trial; a finished session shows the thank-you again;
  an excluded participant stays excluded. Clearing browser storage or using
  another browser starts a new participant. One link is shared, so the server
  does not deduplicate people.
- First screen (above the screening question): "This study is designed to be done
  on a computer, so please do not do it on a phone."
- Units question, after the screening and before the variable is assigned:
  "Which units do you prefer?" with °F and inches (imperial) or °C and
  millimeters (metric). It sets the legend and popup numbers for temperature and
  precipitation; the other variables' units are the same either way. Colors do
  not depend on it (positions on the scale are unchanged by a linear unit
  change), and the fixed list and ground truths do not either. Decision: asked
  because it may affect how participants read the values. Logged as `units` on
  every response and kept in browser storage for resuming.
- Justification: _to be written_
- Welcome screen, after the screening, units question and variable assignment (and
  before the first block intro; skipped when a session is resumed): "In this
  study, you will be seeing maps showing occurrence data for various species of
  plants. Each map represents an individual species. Each dot on the map denotes
  an individual observation of where the plant has been found. The dot will be
  colored corresponding to a certain environmental variable at that spot." then
  "The variable you will be shown is <variable and brief description>. You can
  interact with the map by panning, scrolling, and zooming. You can click on a dot
  to see its value. Try interacting with the example map below:". Example map:
  *Opuntia fragilis* (taxon `6SRLS`), cropped to North America (lon -130 to -60,
  lat 25 to 60), neutral colormap with observed bounds, in the participant's
  assigned variable and units, popups on. Variable descriptions are in
  `studyVariables.ts` (`welcome`).
- Justification: _to be written_
- The welcome screen also has a callout after the first paragraph: "Note: the
  colormap (the colors used for the variable) may change across trials."
- Practice trial: each block's explanation slide has one practice trial of that
  task under the explanation text (before the Start button), using species that
  are not in the fixed list (single: *Viola striata* `7G3RQ`; comparison:
  *Baptisia lactea* `KLQ5` vs *Oxytropis sericea* `8VBQD`; impression:
  *Leucolepis acanthoneura* `VK42R`), the participant's assigned variable and
  units, neutral colormap with observed bounds. Same controls as the real task
  (click a dot and Next; F/J or the buttons; Yes/No, with no popups for the
  impression task). The answer is not logged, and no correctness is shown, only
  "Practice answer: ..." Decision: one practice trial per task, no feedback.
- Justification: _to be written_
- No bot protection beyond the link and rate limits (Cloudflare Turnstile not
  used for the pilot).
- Justification: _to be written_

## Deployment (pilot)

- Study branches are deployed on the production machine (`gambaby`) alongside
  production, not merged: separate checkouts and a separate compose project,
  study backend on its own port reading production's data read-only, responses
  written to the study project's own volume.
- One hostname, `study.wherewild.net`, through the existing Cloudflare tunnel,
  with an nginx container serving the static site and passing API paths to the
  study backend (so no separate API domain).
- Layout on `gambaby`: `~/wherewild-study/` (compose project `ww-study`):
  `study-api` (production's `backend-v2-api` image with the study backend branch
  mounted at `/workspace` and production's `data/` mounted read-only),
  `study-tiles` (own tileserver on production's tile data, read-only),
  `study-web` (the frontend built from the study branch with
  `--backendUrl=https://study.wherewild.net/api`, `APP_VARIANT=preview`), and
  `study-proxy` (nginx: `/api/` goes to the API with the prefix stripped, the rest
  to the frontend). Only `study-proxy` joins production's network
  (`backend-v2_default`), so production's `cloudflared` reaches it at
  `http://study-proxy:80`. Responses are written to
  `~/wherewild-study/study-data/responses.jsonl`. Also bound to
  `127.0.0.1:8090` on the host.
- Access key: in `~/wherewild-study/backend/.env` as `STUDY_ACCESS_KEYS`.
- Redeploy: rebuild the frontend (`APP_VARIANT=preview npm run export:web --
  --backendUrl=https://study.wherewild.net/api --output-dir=dist-study`), rsync
  `dist-study/` to `~/wherewild-study/frontend/dist/` and the backend tree
  (excluding `data/`, `.env`) to `~/wherewild-study/backend/`, then
  `docker compose up -d --build` in `~/wherewild-study`.
- Status: containers running on `gambaby` and tested through the proxy on the
  host (access check, key rejection, data endpoints, tiles, response writing).
  The Cloudflare public hostname `study.wherewild.net` to
  `http://study-proxy:80` is not yet added.
- Justification: _to be written_

## Logged per response

`participantId, mode ('session'), task, trialIndex, stage, stageCount,
blockIndex, indexInBlock, species, variable, isControl, units, conditions
(colormap, bounds), design, question, answer, timing {startedAt, mapsVerified,
timeToFirstClickMs, timeToFinalClickMs, elapsedMs}, clicks, choices`.

- `clickCount` and `distinctDotsClicked`: how many dots the participant clicked on
  the trial (every click, and distinct dots; clearing a dot's popup is not counted).
  Recorded for the single-species task, where clicking is the answer; the full
  click list with times is in `clicks`. Earlier rows have only `clicks`.
- `question.id`: `habitat-extreme` (single), `which-higher-on-average`
  (comparison), `can-tolerate` (impression, with `pole`).
- Impression answer: `{saidYes, canTolerate, correct, pole, tolerancePercentile,
  extremeValue}`. `design` also holds `speciesMean`.
- Comparison answer: `{choice, higherIndex, correct, means, cellMeans, diff}`.

## Open items

- Legend shows the observed min/max, which can serve as an answer key in the
  comparison and single-species tasks; undecided whether to delay or remove it.
- Selection thresholds above (top-quartile spread, 1.5 to 3.5 SD pairs, 0.5 x
  median spread, entropy gap, count ratio, the 30 x 20 degree region grid,
  0.9/0.1 cutoffs, 10-value minimum for the ranking pool) are working defaults.
- Snow (`scdur`) comparison pairs are all non-adversarial (every adversarial score
  negative, -0.77 to -0.15), because region diversity is prioritized.
- Popups remain enabled in the single-species and comparison tasks.
- Browser verification of the full session flow (including the access check and
  screening) has not been done.
