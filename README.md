# MURDERS & ACQUISITIONS

*"We're all just trying to make a living."*

A real-time strategy game. Rival mosquito companies fight over one sleeping human, in real time, in his bedroom.
There are two ways to close a rival: **murder** (destroy every place it can hire from) or **acquisition** (hold three
quarters of the room's assets for 100 seconds). If the alarm goes off first, the bigger company wins.

The original incremental game, Night Shift, is still here: `classic.html`, linked from the title, with its saves untouched.

## Play

Serve the folder with any static server (for example `python3 -m http.server`, then http://localhost:8000).
There is no build step.

- **Blood** pays for everything. Interns drink from bites and carry it to Headquarters or a Blood Bank.
- **Shares** come from assets: fighters standing beside the phone, the mug or the remote take it and it pays out.
- **Headcount** comes from Breeding Pools, up to 100.
- Sales Reps catch Litigators, Litigators dissolve Middle Managers, Middle Managers flatten Sales Reps. HR heals,
  Headhunters poach wounded enemies, Liquidators level buildings, and the CEO has two abilities.
- **He itches.** More than eight interns on one bite and the hand comes down on everybody there. Scatter (Space), or
  let it land on them.
  You can Scatter whenever you like. Partner and Hostile rivals see every hand coming but need 45 seconds between Scatters
  (`scatter` in `DIFFICULTY`), so a second hand soon after still catches them.
- **Deals** is the five-match campaign (the first teaches the game). **Open market** is any room, one or two rivals,
  four difficulties. Three rooms: the Couch, the Starfish, King Size.
- **Mouse**: drag a box, right click to order, double click for everyone alike, wheel to zoom. **Keys**: the card shows
  its own; Shift+1 sets a team and 1 recalls it; G army, I idle intern, H headquarters, P pause, M mute; Shift queues.
- **Touch**: drag and pinch to look, tap to select, tap again to send, hold then drag to box select.

## Layout

| Path | What |
|---|---|
| `game/config.js` | Every number and every line of company voice |
| `game/maps.js` | The three rooms: the sleeper, furniture, bites, assets, terrain |
| `game/sim.js` | The match: a deterministic 20 Hz simulation. No DOM; every action goes through `issue()` |
| `game/ai.js` | Rival companies. They use the player's commands and only know what they have seen |
| `game/view.js`, `game/models.js` | The 3D bedroom and everyone in it |
| `game/control.js`, `game/input.js`, `game/ui.js` | Selection and orders, mouse/keys/touch, the HUD |
| `game/tutorial.js`, `game/main.js` | Orientation; title, deals, frame loop, results, saves |
| `game/audio.js`, `game/voices.js` | Sound, the adaptive score, and where each spoken line sits in `voices.ogg` |
| `game/vendor/` | three.js (MIT), trimmed and bundled by esbuild from `three.entry.js` |
| `rts.css`, `index.html` | The page |
| `tests/rts/sim.test.mjs` | Rules: economy, reachability, counters, the hand, all three endings, determinism |
| `tests/rts/smoke.mjs` | The page played in Chromium with clicks and taps: `node tests/rts/smoke.mjs [desktop\|phone]` |
| `tests/rts/match.mjs` | AI against AI: `node tests/rts/match.mjs starfish aedes culex partner partner 1` |

three.js is the only dependency, checked in. It earns its place on lighting, shadows and instancing hundreds of staff.
To rebuild it: `npx esbuild game/vendor/three.entry.js --bundle --minify --format=esm --legal-comments=eof --outfile=game/vendor/three.min.js`
with `three` installed.

Progress is saved under `murders-acquisitions.rts.v1`.

## The original: Night Shift (`classic.html`)

An incremental factory game. One ambitious mosquito builds a blood-extraction company under his bed, one night at a time.

- **Press and hold** anywhere in the room: Rhonda, the founder, flies to the arm and drinks. **Let go** to fly it home.
  Holding past full makes him itch, and the hand comes.
- **Build** from the cards that appear when the operation needs them, then **tap a spot** to place it: storage close to
  the bite means shorter trips. Tap a building to upgrade it.
- **Breeding pools** hatch staff who bite and carry on their own.
- **Scatter** (Space) pulls everyone off the skin when the hand moves.
- From night 2 he **sleeps in waves**. **Push** (F) while he is deep under: bites are twice as fast and so is the itch.
  **Ease off** when he goes light, or the hand comes.
- After the first loss Rhonda founds **Occupational Health & Safety**: a **Lookout** in hi-vis on a perch above the bite
  calls swats and Scatters for you, then files Form 7-B for 24 seconds (15 once promoted to Safety Officer).
  Scratches, and any swat that lands during the paperwork, are still yours.
- **HR** only hatches staff up to the spots on the arm plus two spares: a rig, not a pool, is how the crew grows.
- Every morning the report lists **what held us back** (full storage, casualties and their causes, interruptions,
  queues for the arm, clotting), most expensive first, with what would fix it.
- **Suspicion** builds from bites, scratches, swats and, most of all, squashed staff. Past a point he buys things:
  a **fan** (every flight slower; answered by a **Windbreak**), then a **repellent** (bites slower; answered by **Gas masks**).
  He forgets some of it each day.
- Every night ends at the alarm. At dawn, raw blood clots: a share of whatever is unrefined is lost.
  **Refineries** turn stored blood into blood that keeps (the gold line under Stored).
- **Days** have no clock and no host: he is at work. Build and upgrade, then tap **Nightfall** (N).
- New cards appear when the operation hits a wall: a crowded arm (**Extraction rig**), long flights to storage after he
  rolls over (**Drip line**), a full floor (**Floor space**). With no floor left, a card upgrades the cheapest building.
- At 100% **suspicion** he books an **exterminator** three nights out. If suspicion is under 80% that morning he
  cancels; otherwise the bedroom is fumigated (a "workforce restructuring": 40% of non-executive staff, newest first,
  all raw blood, one level off every pool; suspicion drops to 40%, three nights' grace, half-price rehiring for two).
  The morning report itemises suspicion: bites per division, each disturbance, bodies found, and what he forgot.
- **Acquisitions**: once the arm's rig is maxed (night 3+), the board offers **the foot** (5,000 BU). A second division
  with no staff and no infrastructure: bigger, slower bites, less itch, rubs and kicks instead of scratches and swats,
  and socks (the blanket) three times a night. When he rolls onto the arm, the arm goes dark and lends its crew to the foot.
- With two divisions each gets a **General Manager** (its longest-serving employee) who runs it to a policy (lie low,
  standard, aggressive) while you are on the other floor. Tap the **staff plate** (Tab) to change floors. A
  **Leadership Seminar** shortens how late a GM reads his sleep; a **Processing plant** gives the foot its own storage
  and refining. Scatter covers both floors.
- **The lease**: 14 nights per host, then the annual report and relocation to a fresh host. Staff, buildings,
  divisions and blood move; his suspicion, purchases and any booking do not.
- **Careers**: every night an employee survives counts. Intern, Associate (2 nights), Senior Associate (5), Partner (9):
  each rank bites faster and carries more, with a band on the hard hat (partners wear bowlers). Promotions are announced
  in the morning; the memorial remembers rank.
- **Saliva R&D** (from day 4): a lab on the headboard, then two lines of research, three phases each. **Numbing agent**:
  less itch. **Blood thinner**: faster, fuller bites, but bigger welts (each bite is noticed more).
- **Premium levels**: storage tanks and refineries go to level 6 (gold hoops, gold stacks) at steeply rising prices.
- **He deflates**: the more of him the company has taken (tonight, and over the lease), the paler and flatter he gets.
  He has a comfortable nightly limit (8,000 BU, half as much again with the foot); past it each bite brings up less,
  down to a trickle. The new host after a relocation arrives full.
- **Camera**: close on the floor you are on. Pinch, scroll or +/- to zoom; all the way out shows the whole room.
- **His condition** carries from night to night. What the crew takes drains him (taking him dry drains him far faster);
  a day off restores some. Tonight's comfortable supply follows his condition, and the morning report shows both.
  **Ease off** once he runs dry and the crew leaves him something for tomorrow; **push** to take it all. A pale host
  also asks questions (it adds to suspicion). On the lease's last night there is no tomorrow to save him for.
- **Operating costs** are paid every dawn from the second: payroll by rank (interns get a stipend; partners do not) and
  upkeep on every building level. The morning report names last night's **bottleneck** (the host, storage, bite spots,
  headcount, interruptions), and the build cards say which purchase would help and which would not.
- **Executives**: tap the lookout's perch or a GM's podium to appoint someone. A veteran does the job better (shorter
  paperwork, a quicker read of his sleep) but is one less veteran on the skin. Veterans flinch clear of a hand more
  often; when a Senior Associate or Partner dies, Rhonda writes a memo and morale (which now carries over) drops.
- **Fumigation** is a "workforce restructuring" chosen by an external consultant: any rank can go. The room then airs out
  for three nights (the crew is kept off him for part of each night, and less of him is exposed), and morale drops.
- The colony, its staff and its stored blood carry over from night to night.
- B holds the bite on a keyboard; P pauses, M mutes.

### Its files


| Path | What |
|---|---|
| `src/config.js` | Every number and every line of company voice |
| `src/campaign.js` | The colony that persists between nights, and the save that holds it (no DOM; runs in Node) |
| `src/sim.js` | One night's simulation (no DOM; runs in Node) |
| `src/render.js` | The isometric bedroom diorama and its camera |
| `src/audio.js` | Sound effects and music |
| `src/main.js` | Boot, the opening, frame loop, input, HUD |
| `tests/sim.test.js` | Headless simulation and save checks: `node tests/sim.test.js` |
| `tests/balance.js` | Balance report, careful vs reckless with and without a lookout: `node tests/balance.js [nights] [seeds]` |
| `tests/bot.js` | The test players (a human-paced night bot and a campaign runner) |
| `tests/acquisitions.test.js` | The foot, GMs and policies, the plant, the roll, suspicion, the exterminator, the lease: `node tests/acquisitions.test.js` |
| `tests/depth.test.js` | Careers, Saliva R&D, the host running dry and deflating: `node tests/depth.test.js` |
| `tests/economy.js` | Economy audit: five strategies (plus a final-night harvest) over a lease: net BU after every cost, late-lease decisions, veterans, fumigation, suspicion saturation. `node tests/economy.js [seeds] [label]`; `NIGHTS=28` for two leases |
| `tests/strategies.js` | Strategy simulations over a lease (never acquire, untrained/trained/aggressive GMs, lying low, hands-on, reckless): `node tests/strategies.js [nights] [seeds]` |
| `tests/regression.js` | Golden regression against `tests/golden/baseline.json` (`--write` re-records it after an intentional balance change); `tests/golden/pr6-saves.json` holds saves written before divisions existed, checked by `sim.test.js` |
| `art-direction/` | The approved look and the shot list |

Progress is saved under `murders-acquisitions.v2`. A save from the earlier one-shift game (`murders-acquisitions.v1`)
is read once for the mute setting and the old performance reviews (shown under Company records as the previous
employer) and is never modified.

Audio in `assets/audio` is Ogg; `media/compat` holds MP3 copies for browsers that cannot decode Ogg.
Fonts are Alfa Slab One and Archivo (SIL Open Font License, see `fonts/NOTICE.md`).

## Deployment

Hosted on Vercel through its GitHub integration, with no build step (the repository root is the site).
`main` is the production branch: every merge to `main` deploys to production. Every other branch and
pull request gets its own preview deployment.

by HaveAnApp
