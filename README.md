# SHED

A two-player couch shooter where **every shot is a piece of you**.

Open `index.html` in any modern browser. There's no build step and nothing to install.

The arena is rendered in 3D with WebGL ([three.js](https://threejs.org), loaded from cdnjs). You get lit, squishy blobs with real shadows, tall pillars, a floating black-hole core with a spinning accretion disc, gem-like shards, and the camera pushes in when someone pops. The **3D on/off** button (in the top bar, or the pause menu on phones) switches to a flat 2D view for slower devices. If WebGL or the library isn't available, for example when playing offline, the game falls back to 2D automatically. Gameplay is identical in both views.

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
