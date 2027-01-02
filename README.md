# SHED

A couch shooter where **every shot is a piece of you**. It began as a 1v1 duel and now has a lobby, skins, parties and **nineteen modes**: a 250-player battle royale on a colossal map around a supermassive black hole that can explode, three more royales, two team modes (Horizon Rumble and the 4 v 4 Blob Ball), five free-for-alls (Gorge, Juggernaut, King of the Hill, Gun Game, Bounty Hunt), six party modes (Blob Bomb, Crown Rush, Meteor Mayhem, Infection, Horizon Sumo, One Shot), a first-person hide and seek and the original duel. Every arena mode has kill streaks, launch pads and meteor showers, and three new daily challenges wait in the lobby every day.

Open `index.html` in any modern browser. There's no build step and nothing to install. The scripts live in `js/`:

| File | What it holds |
|---|---|
| `js/core.js` | Shared pieces: audio, keyboard, gamepad, mouse and touch input, skins, the 3D blob, guns, the black hole, menus and the app switcher |
| `js/progress.js` | Goo, the skin shop, The Molt reward track, titles, match rewards and the reserved name |
| `js/lobby.js` | The front end: 3D party stage, mode picker, locker, party bar, matchmaking, the Online tab |
| `js/net.js` | Online play: WebRTC links between browsers, room codes and invite codes |
| `js/royale.js` | One engine with settings for the ten arena modes |
| `js/hideseek.js` | First-person hide and seek |
| `js/duel.js` | The original Classic Duel |

Everything is rendered with WebGL ([three.js](https://threejs.org) r128 from cdnjs). The new modes need WebGL. Classic Duel falls back to 2D without it.

**Players:** one or two people can play on the same device, on a shared keyboard, gamepads or one phone, and friends on other devices can join online (below). Bots fill every other slot, so "250 players" means the people in your game plus bots for the rest.

## The lobby

- **Play:** pick a mode, a party size (Solo, Duo, Trio, Squad, or up to 7) and bot skill (Chill, Normal, Sweaty). Your party stands on pedestals in front of a black hole. Bots fill the empty party slots.
- **Player 2 joins** by pressing `.`, pressing `A` on a second gamepad, or tapping the Join card. Names are editable on the party cards.
- **Locker:** 45 skins in five rarities (Common, Rare, Epic, Legendary, Mythic). You start with three; the rest are bought with Goo or earned in The Molt. Click any skin to try it on before you buy. Three skins are on sale each day (30 to 40% off, new deals at midnight UTC). Player 1 and Player 2 each pick their own skin and title.
- **Molt:** the season's reward track (see below).
- **Daily:** three challenges a day (new at midnight UTC), such as "Pop 25 blobs", "Win a match of Gun Game" or "Play 3 different modes". Each pays 30 to 90 Goo and 600 Molt XP the moment it's done. Every mode counts, Classic Duel included. Below them are your **career stats**: matches, wins, win rate, pops, best match, best streak, time alive, modes tried and a bar chart of your most-played modes. A dot on the tab means today's challenges are new.
- **Mode picker:** modes are grouped by family, new ones carry a NEW badge, each card shows how many times you've played it, and **Surprise me** picks a random mode for you.

## Skins

Every skin is a glossy jelly with a coloured rim light, its own painted pattern (tiger stripes, scales, circuits, plasma, nebulae, feathers, a rainbow and more) and coloured eyes on the fancier ones. Higher rarities add animated surfaces that pulse, flow or spin, particle auras (embers, snow, sparkles, orbiting stars, wisps, bubbles, confetti) and accessories: crowns, halos, wizard and party hats, cat ears, wings, a flame crown, a unicorn horn, Saturn rings, headphones, shades, a monocle and an accretion disk. The Mythic skins have something alive on them: **Phoenix** has wings of flame, **Leviathan** has six swaying tentacles, **Aurora** wears curtains of northern light and a rim that cycles through colours, **Glitch** sheds stray pixels that blink around it, **Starforged** has a ring of orbiting crystals under a crown, and **The Singularity** is a tiny black hole with its own glowing disk. The first five are in the shop for 2,400 Goo (and can turn up in the daily deals); The Singularity comes from The Molt. Menus show real 3D portraits of each skin.

## Goo and The Molt

**Goo** is the in-game currency, shown at the top of the lobby, and it's meant to be hard to come by. Every finished match pays a little: more for a better placement, a win, each pop and time alive. Each mode pays a different share, shown on its card in the mode picker, so the hard modes pay best:

| Mode | Goo pay |
|---|---|
| Battle Royale | ×1 (full pay) |
| Wandering Hole | ×0.7 |
| Lance Only | ×0.6 |
| Bullet Royale | ×0.5 |
| Meteor Mayhem | ×0.45 |
| Infection | ×0.45 |
| Gun Game | ×0.45 |
| One Shot | ×0.45 |
| Juggernaut | ×0.4 |
| King of the Hill | ×0.4 |
| Bounty Hunt | ×0.4 |
| Blob Ball | ×0.4 |
| Horizon Sumo | ×0.4 |
| Horizon Rumble | ×0.4 |
| Blob Bomb | ×0.4 |
| Crown Rush | ×0.4 |
| Gorge | ×0.35 |
| Hide & Seek | ×0.3 |
| Classic Duel | ×0.2 |

A Battle Royale win with a handful of pops pays around 135 Goo, a Bullet Royale win around 65, and an early knockout only a few. New players start with 500.

| Rarity | Price |
|---|---|
| Common | 150 |
| Rare | 400 |
| Epic | 800 |
| Legendary | 1,400 |

**The Molt** (season 1: Event Horizon) is a 30-tier reward track. Every match also earns Molt XP (500 XP per tier, so a tier takes about one or two matches). The free track pays some Goo (845 over the season), titles and three skins. **Molt+** costs 9,500 Goo, never money, and adds a second track: five exclusive skins ending with the Mythic Singularity at tier 30, eight titles and 1,150 Goo. Buying it pays out every Molt+ reward for tiers you've already reached.

Goo, skins and Molt progress are saved in the browser on this device.
- `Enter` starts matchmaking. Your choices are remembered.

## Online

Open the **Online** tab. One person hosts and everyone else joins, up to 8 people in total. Each device can still add a split-screen Player 2.

- **Room code (on the published page):** press **Host** and read out the 4-letter code. Friends type it into **Join** and press Join.
- **Invite code (anywhere, including a local copy of `index.html`):** the host opens *Invite with a code instead*, makes an invite code and sends it to a friend. The friend pastes it under *Or paste an invite code from the host* and sends back the reply code it makes, which the host pastes in. Do this once per friend.
- The host picks the mode and presses Play. Online plays the arena modes (Battle Royale, Bullet Royale, Lance Only, Gorge and so on). Hide & Seek and Classic Duel stay local.
- The match runs in the host's browser. Everyone else sends their inputs and gets back what's near them. If the host leaves, the match ends for everyone. If a friend's connection drops, a bot takes over their blob.
- Devices connect directly with WebRTC, using Google's public STUN server to find each other. Most home networks work, but some strict networks (some offices, schools and mobile carriers) block direct connections, and there's no relay server to fall back on.

## Modes

| Mode | Players | What's different |
|---|---|---|
| **Battle Royale** | 250 | The biggest map the game can run: a radius of 90,000, about 43 times wider than the other royale modes, with 240 named landmarks. Ride a comet around it and press shoot to drop. About **11,000 slingshot** pads cover the map, one in the middle of every landmark and the rest about 1,500 apart everywhere else. Step on one and it flings you into another long glide, which is how you cross the map. Grab guns, crack open chests, stay inside the shrinking zone, and keep away from the supermassive black hole in the middle, which grows all match and swallows anything that touches it. Last party standing wins. A full match runs about 16 minutes. |
| **Bullet Royale** | 15 | The fast one: a smaller map, a zone that runs about 2.4× faster, more starting mass, and everyone lands with an Epic gun. Two to three minutes. |
| **Lance Only** | 15 | Railguns only. Everyone starts light, so a couple of hits pop anyone. |
| **Wandering Hole** | 15 | The black hole drifts across the map. Singularity guns are common. |
| **Horizon Rumble** | 7 v 7 | Team deathmatch around a fixed black hole. Respawn in 4 seconds. First team to 30 pops. |
| **Gorge** | 12 | Free for all. Mass rains from the sky for three minutes and the biggest blob at the end wins. Respawns on. |
| **Blob Bomb** | 12 | Hot potato with guns. After a few seconds one blob gets a bomb on a fuse (20 seconds, a little shorter every round). Touch or shoot someone to hand it over, never straight back to whoever gave it to you. The carrier runs 20% faster. When the fuse runs out the carrier is out and everyone close by is blasted. Popping the carrier hands you the bomb. Guns do a quarter of their usual damage and nobody can swallow anybody, so the bomb decides it. Last blob standing wins. |
| **Crown Rush** | 12 | One crown. Grab it by touching it and every second you hold it scores. The holder is 10% slower and everyone gets an arrow pointing at them. Pop the holder and the crown drops. First to 45 seconds, or the most crown time after four minutes, wins. Respawns on. |
| **Meteor Mayhem** | 16 | Meteors fall the whole match, faster and faster. A red circle shows where each one lands and fills in as it comes down. A hit does up to 34 damage and knocks you flying, and every meteor leaves mass behind. Last blob standing wins; if several are left after four minutes, the biggest wins. |
| **Blob Ball** | 4 v 4 | A pitch with a goal at each end and one giant ball. Shove it by running into it, boot it with a dash, or shoot it: every shot pushes the ball. Guns do 30% damage, so the ball decides it. After a goal the ball resets to the centre. You attack the goal on the right if you start on the left. First to 5 goals, or the most after five minutes. |
| **Juggernaut** | 12 | A few seconds in, one blob becomes the Juggernaut: huge, regenerating, 12% faster, takes 30% less damage and deals 25% more. Only the Juggernaut scores, a point per pop. Pop the Juggernaut and you become it (and score a point). Everyone gets an arrow to it. First to 12. |
| **King of the Hill** | 12 | A glowing ring with a light beam scores a point every second for whoever stands in it. Alone, you score at full speed; if it's crowded, only the heaviest blob inside scores, at half speed. The hill jumps somewhere new every 35 seconds, with a warning five seconds before. First to 45 seconds. |
| **Gun Game** | 12 | No loot. Everyone holds the same gun from an eight-gun ladder: Pebbler, Spray, Scatter, Leech, Lobber, Lance, Singularity, then the Mythic Event Horizon. Every pop moves you up a gun. Pop someone with a dash ram or a ground pound and they drop a gun. Pop someone with the last gun to win. |
| **Bounty Hunt** | 14 | Everyone is handed a secret target, shown with an orange reticle and an arrow. Popping your target is worth 3 and gets you a new one; any other pop is worth 1. First to 30. |
| **Infection** | 16 | Everyone starts as a survivor. Seven seconds in, a couple of blobs turn into zombies: green, 12% faster and gunless. Touching a survivor drains them, and anyone popped joins the horde. Zombies can be popped, but they come back. Survivors win if anyone's left after 2½ minutes; the first zombies win if the horde gets everyone. |
| **Horizon Sumo** | 10 | A small platform over the void with a black hole growing in the middle. Guns do 35% damage, but every hit raises your damage %, and the higher it is the further hits throw you. Dash rams and ground pounds shove hard. Walk or get knocked off the edge and you lose one of your three lives. You respawn away from the edge and from enemies, and can't be shoved for the first 3 seconds. Last blob with a life left wins, or whoever has the most lives left after four minutes. |
| **One Shot** | 10 | Everyone holds a railgun that costs almost nothing, and any hit pops. So does any dash ram. Three lives each, no loot and nobody can swallow anybody. You respawn as far from enemies as the arena allows. Last blob with a life left wins, or whoever has the most lives left after four minutes. |
| **Hide & Seek** | 4–8 | First person in a maze under a black hole sky. See below. |
| **Classic Duel** | 2 | The original one-screen 1v1, described below. |

### Chests, power-ups and climbing

About a third of the loot is in **chests**; the rest is guns lying in the open. Stand next to a chest and press the pick-up key (`R`) to burst it open: guns hop out around it, mass spills onto the ground, and sometimes you get a power-up. (Loot Frenzy doubles the chests.)

| Chest | Inside |
|---|---|
| Chest | One gun and a little mass. 30% chance of a power-up |
| Golden chest | Two guns, at least one Epic or better, more mass, 70% chance of a power-up and a 2% chance of a Mythic. Common at landmarks |
| Supply drop | Two guns, at least one Legendary, lots of mass, always a power-up and a 15% chance of a Mythic |

**Supply drops** float down under a parachute every 45 to 55 seconds, with a beam of light marking where they will land. They usually come down near a player, they show on the minimap, and bots race for them too.

**Power-ups** last 12 to 25 seconds and show above your guns: **Shield** soaks up 40 damage, **Haste** makes you faster and dash more often, **Magnet** pulls mass in from far away, and **Rapid fire** makes your guns cool down faster.

**Climbing.** Walk into any big rock for a moment and you hop on top. From up there your shots sail over rocks and crystals and hit 15% harder, and blobs on the ground can't swallow you. Walk off the edge to drop down. Shots from below still reach you.

**First person.** Press `V` (Player 2: `\`, gamepad: `R3`) to look out of your blob's eyes. `W`/`S` move forward and back and `A`/`D` turn; when playing alone, click the view to aim with the mouse and `A`/`D` strafe instead. The crosshair shows where shots go. Your choice is remembered. Touch screens keep the top-down view.

### Streaks, launch pads and meteor showers

**Streaks and multi-pops.** Pops close together are called out big in the middle of your screen: DOUBLE POP, TRIPLE POP, QUADRA POP, PENTA POP, POPOCALYPSE. Pops without dying count up a streak: ON A ROLL (3), RAMPAGE (5), UNSTOPPABLE (7), GOOLIKE (10), LEGENDARY BLOB (15), ABSOLUTE UNIT (20). A blob on a streak of 3 or more shows a ★ count on its name tag, and from 5 its tag turns gold. Popping a blob on a streak of 5 or more is a **SHUTDOWN**: it spills extra mass. The results card shows your best streak, and a white marker flashes at your aim every time a shot lands.

**Launch pads.** Orange pads with a spinning arrow throw you high into the air in the direction you're moving. While you're up there you fly over rocks and your shots get the high-ground bonus. Come down near enemies and you **ground pound** them for damage and knockback. Every small map has 6 to 14 pads, and the big map has about 500, three around each landmark.

**Meteor showers.** Once the zone appears, the royale modes get a 12-second meteor shower every 75 to 120 seconds, announced with a banner. Get out of the red circles.

**Match twists.** Every royale-style match has one twist, announced when it starts and shown under the minimap: Loot Frenzy (twice the chests, far more of them golden), Speed Demons, Glass Cannons (60% more damage), Restless Hole (five times the supernova chance), Supply Storm (supply drops three times as often), Power Surge (every chest has a power-up and they last longer), Heavyweights (double starting mass) or Mass Rain.

### Guns

Shooting always costs your own mass, and misses turn into food, so every gun is a different way to spend yourself. You carry the Pebbler plus two found guns. Rarity (Common, Rare, Epic, Legendary) raises damage and lowers mass cost. Mythic is a fifth rarity that only the supernova, golden chests and supply drops give out, with one exception below.

| Gun | How it works |
|---|---|
| Pebbler | Tap for pellets, hold to hurl a big chunk |
| Spray | Fast automatic fire with a wide spread |
| Scatter | Seven pellets that die off quickly. Brutal up close |
| Lance | Railgun shot that goes through several blobs |
| Lobber | Arcs over cover and bursts where it lands |
| Leech | Short beam that drinks the target's mass into you |
| Singularity | Fires a tiny black hole that pulls in blobs, shards and bullets, then bursts |

Big blobs still swallow smaller enemies on contact, dashing rams, the hole bends bullets, and the zone dissolves you outside it.

### Supernova and the Mythics

Every second of a match there's a 0.5% chance the black hole explodes. It happens at most once per match, on average a little over three minutes in. A 15-minute royale almost always gets one, and a 3-minute Gorge about three times in five. The blast throws nearby blobs outward and hurts them, sprays out everything the hole swallowed, and collapses the hole to a speck that grows back over 45 seconds. It also throws out one **Mythic** weapon, picked at random by its drop chance:

| Mythic | Drop chance | How it works |
|---|---|---|
| Event Horizon | 40% | Fires a fan of three bolts several times a second that bend toward their target, go through blobs and walls, and pop a big blob in about half a second |
| Meteor Shower | 30% | Lobs a fan of five bursting meteors at once, up to 1,100 away, every half second |
| Quasar | 20% | A held beam that runs straight through every enemy and wall in its path and shoves them along it |
| Big Crunch | 10% | Fires a black hole big enough to swallow a squad. It drags blobs in and eats them |

No Mythic costs any mass to fire. The weapon arcs out of the hole and lands inside the safe zone, under a beam of light that reaches the sky. Everyone sees it on their minimap, an arrow at the screen edge points to it, and once someone picks it up everyone can see where they are. Pop the holder and it drops for someone else. Every mode with the black hole can go supernova except Lance Only, which keeps its railguns-only rule. Each Mythic on the map shows on the minimap, and the edge arrow points to the nearest one you don't hold.

**The reserved name.** The name `BlAhhbleAnBoOk2013zzz` belongs to one player. Its owner spawns holding a random Mythic, picked by the same drop chances, in every royale-style mode, and gets a fresh one on every respawn. This Mythic is theirs alone: it never drops when they're popped, and picking up loot won't swap it out.

Only someone with the **owner key** can use the name. Typing it (or a close lookalike, such as other capitals, `1` for `l` or `0` for `o`) opens a prompt that asks for the key; without it the name isn't accepted. The key is checked with a digital signature: the game holds only the public half, so reading the code doesn't reveal the key. The owner enters it once per browser. Only one player per device and per match can have the name. Online, the host asks the joining player's browser to sign a random challenge with the key; anyone who can't is listed as "Impostor" and gets no Mythic. Names can be up to 24 characters.

### Hide & Seek

One player is the seeker and carries the only gun. A bolt hits instantly and catches a hider in one shot. The seeker counts with eyes closed for 12 seconds while everyone else runs into the maze. Hiders win if anyone is still hidden when the 2:30 timer ends.

- **Hiders** sprint on a stamina bar and can drop a **decoy** (swap key) that runs off down a corridor and fools the seeker.
- **The seeker** sprints too and can send out a **pulse** (swap key) that shows every hider within range through walls for a few seconds.
- Hiders hear a heartbeat when the seeker gets close. Caught players watch the hunt from a ghost camera.
- Pick the seeker in the lobby: random, Player 1, Player 2 or a bot.

## Controls in the new modes

| | Player 1 | Player 2 |
|---|---|---|
| Move | `W A S D` | Arrow keys |
| Shoot / drop from the comet | `F` or left mouse | `.` |
| Dash (sprint in Hide & Seek) | `G`, `Shift` or right mouse | `/` |
| Pick up, or swap to the next gun (decoy or pulse in Hide & Seek) | `R` | `,` |
| Previous / next gun | `Q` / `E`, or the mouse wheel | `;` / `'` |
| Jump to gun slot 1, 2 or 3 | `1` `2` `3` | not set |
| Open the map | `Tab` | `Enter` |
| First-person view (royale modes) | `V` | `\` |
| Aim | Mouse, or the way you move, with aim assist | The way you move, with aim assist |

**Change any key** in the lobby under How to play: click a key, then press the new one (`Esc` cancels, `Backspace` clears it). A key belongs to one action, so taking one moves it off whatever used it. The keys are saved on that device and work in every mode, Classic Duel included. Reset keys puts the defaults back.

**Dash** shoves you forward on the ground (it costs a little mass). Dash while gliding for a burst of glide speed. The DASH card next to your guns shows its key and when it's ready.

**The map.** On the big Battle Royale map the minimap shows the area around you with landmark names, slingshot pads and an arrow toward the safe zone. Open the full map to see the whole disc with every landmark's name, the zone, your party and any Mythics. Zoom it with the mouse wheel or `+` / `-`, the gamepad d-pad or the on-screen `+` / `−` buttons.

In Hide & Seek, up/down moves and left/right turns. When playing alone, click the view to use the mouse to look, then `A`/`D` strafe. `Esc` pauses and `M` toggles sound. **Gamepad:** the left stick moves, the right stick aims (or looks), `RT` shoots, `LB` dashes, `Y` picks up, the d-pad's left and right switch guns, `Back` opens the map and `Start` pauses. **Touch:** drag on the left side to move and use the on-screen buttons, and tap the minimap for the full map. In Hide & Seek, drag the right side to look. Two players on one phone get a split screen: lay it flat and each person gets the half nearest them, facing them.

# Classic Duel

The original mode: two blobs, one screen, first to 3 rounds. It keeps its fixed SOL (amber) and NOX (violet) colours, so skins apply only to the new modes. The **3D on/off** button switches the duel to a flat 2D view for slower devices, and it falls back to 2D on its own when WebGL isn't available.

## The twist

- **Your ammo is your body.** Firing tears mass off your blob. Tap for small fast pellets, or hold to charge and hurl a big slow chunk.
- **Misses become food.** Shots that miss slow down and settle on the floor as shards. Whoever rolls over them first gets that mass. A hit knocks extra mass off the target, and the target can't re-eat it right away, so the attacker can rush in and take it.
- **Size is a tradeoff.** Big blobs are slow and easy to hit, but they absorb a smaller blob on contact. Small blobs are fast and hard to hit, but one good shot ends them. Dashing makes you briefly untouchable and rams for damage, so a small blob can still fight back.
- **The core is hungry.** A black hole in the middle pulls in loose shards, bends bullets (so you can curve shots around it) and drains anyone who touches it. Once it reaches 55 mass it swells and erupts, scattering everything it ate across the arena.
- **Overtime.** After 50 seconds the core starts pulling mass straight off both players, so nobody can wait out a round.

Drop below 5 mass and you pop. First to 3 rounds wins.

## Controls

| | SOL (amber) | NOX (violet) |
|---|---|---|
| Move | `W A S D` | Arrow keys |
| Shoot (tap / hold) | `F` | `.` or `Numpad 1` |
| Dash | `G` | `/` or `Numpad 2` |

`Esc` pauses and `M` toggles sound.

**Gamepads:** the left stick moves, the right stick aims, `RT`/`A` shoots, `LB`/`B` dashes and `Start` pauses. With one pad connected it controls NOX. With two, each player gets one.

## On a phone or tablet

Open the same page on a phone. The scoreboard and controls switch to touch automatically.

- **Upright (tabletop mode):** lay the phone flat between the two players. The arena rotates so SOL plays from the bottom edge and NOX from the top. Each player's controls, score and banners face them.
- **Sideways:** SOL takes the left half and NOX the right.

Drag anywhere on your side to move. Tap **SHOOT** for a pellet, hold it to charge, or drag from the button to aim by hand. Without a drag, the shot goes the way you're moving, with generous aim assist. Tap **DASH** to dash. The phone vibrates on hits, pops and eruptions where the browser allows it, and the pause menu has a fullscreen button.
