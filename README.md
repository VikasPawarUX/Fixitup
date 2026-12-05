# Fix It Up!

A casual 3D repair puzzle for Poki and mobile, set in a warm repair workshop. Broken objects wait on a
wooden workbench; tap one and it moves onto the blue cutting mat, the tools arrive and you repair it yourself
(every screw, cover, connector and part is one of your own moves). The next part to use has a white outline;
pick it up and a translucent silhouette shows where it goes. Repaired, the object returns to its spot working,
so the bench itself shows your progress.

The home screen is one long workbench. The objects stand along it in journey order (a gentle two-row zigzag, with
the same spacing on every screen), joined by a dotted ivory route with small arrowheads that is generated
from where the objects actually stand, and each has a small handwritten number. Drag or swipe the bench sideways
(with a little inertia), or use a trackpad or mouse wheel; the mat with the logo stays in view below. Only the
next unfinished object is highlighted (white outline, soft glow, pulse, yellow marker strokes), but any broken
object can be tapped. After a repair the view glides to the next unfinished object; on opening the game it
starts there. A new workshop starts with only the Pocket Console ready; every other object waits on the bench,
faded and locked. The first repair of each object unlocks the next one in this order: cassette player, RC buggy,
camera, record player, radio, alarm clock, music box, telephone, arcade cabinet, electric fan, VCR, CRT television, desktop computer, and typewriter. The envelope arrives after the fifteenth repair and opens separately.
Repairing an object again never brings a new one.

The mat doubles as a workshop journal: beside the game's name (to its right on wide screens, under it on phones)
is a blueprint of the object in view with its name and one nostalgic line. The blueprint is traced from the
object's own 3D model (silhouette and folds from a normal/depth pass, plus its sharp edges) in `src/journal.js`,
so a new object needs no artwork: just a `memory: { name, note }` entry in its level file. The page changes, with
a soft fade, once scrolling settles, and leaves with the title when a repair starts.

## Run

ES modules need a local server:

```bash
python3 -m http.server 8777
```

Then open http://localhost:8777/

Debug URL flags: `?play` (start on the bench), `?home` (start on the home screen), `?level=N` (with `?debug` it also brings that object onto the bench), `?reset`
(clear saved progress) and `?debug` (exposes `window.dbg`).

## Poki build

```bash
./build.sh
```

This writes `build/fix-it-up-v<version>.zip`, named after the version shown at the bottom of Settings, then moves that version on by one for the next build. It is the same game with the Poki SDK script added.
Every build starts fresh: the page carries a build stamp and keeps its save under it, so no progress from an earlier
upload carries over (only the first object unlocked). Once the game is live, build updates with
`./build.sh --keep-saves` so players keep their progress.

## Files

| File | What it does |
| --- | --- |
| `src/kit.js`, `src/style.js`, `src/audio.js`, `src/poki.js`, `src/rays.js` | Copied from Build It Up!: the geometry kit, colour dial, synth, Poki wrapper and celebration rays. |
| `src/materials.js` | The shared material set (satin plastic, glossy plastic, rubber, metal, circuit board, glass) with a faint triplanar grain, plus procedural textures: wood, cutting mat, circuit board, printed decals, cracked glass. |
| `src/workshop.js` | The workbench every level shares: wooden table, cutting mat (the repair area at the origin) and decorative accessories kept outside the work area. |
| `src/engine.js` | Lights (warm side daylight, cool fill, bounce), soft shadows, a small reflection environment, neutral tone mapping, the elevated workbench camera (frames each step, eases in for close-ups, holds still while you drag), picking, tweens and feedback (white outline, translucent silhouettes, snap ripples, sparkles, wires). |
| `src/outline.js` | The highlight on the part to use next, drawn in screen space: the part's visible pixels go into a depth-tested mask, then a constant 3–4 px white outline and a soft glow are drawn around them over the frame (neighbours can't clip it, the part's colours stay untouched). It breathes gently and grows bolder after 3 s without a touch (the hint hand follows at 5.5 s). During a repair it checks the part can be seen and eases the view round a little if it can't (never mid-drag); a part that is the next step but sits fully inside something (record in its sleeve, folded antenna) shows a faint outline through it. |
| `src/repair.js` | The reusable, data-driven repair runner: step types `tool` (one drag per screw), `place`, `move` (grab a casing or cover and set it at its ghost), `pull`, `remove`, `tap`, `rub`, `hold`, `turn` (circle a knob, key or dial; optional spring-back), `flip` (swipe to turn the object round), `auto`, plus idle hints and per-action progress. |
| `src/sfx.js` | Synthesised repair sounds: click, snap notes, screwdriver ratchet, unplug, plug-in, whoosh, scrub, 8-bit boot, chiptune and tape melody, plus motor, shutter, vinyl swing tune, radio static and waltz, clock ticks and alarm, music-box lullaby and telephone bell (all original, all behind the sound toggle). |
| `src/pixelscreen.js` | Canvas-texture pixel display: off, broken flicker, boot logo and a little auto-runner game. |
| `src/levels/*.js` | One file per level: models, slots, bench layout (landscape and portrait), steps and the home tap animation. |
| `src/main.js` | The workbench home (tap a broken object to repair it, tap a repaired one to see it work or refix it), bench spots per orientation (`SPOTS`), the first-visit highlight, the taped tick notes, Fixed!, the move onto the mat and back, settings, sound, saving and the hint hand. |
| `index.html` | The paper-note UI: Kalam handwriting on cream paper with masking tape, hand-drawn icons (an SVG symbol sheet) and yellow marker strokes. Model labels are still painted in Lilita One. |

## Writing a level

```js
export default {
  id, name, bg: [centre, edge],           // pastel page colours behind the object
  view: { az, pol, azPortrait, polPortrait },  // three-quarter camera angle while repairing
  build(E, fixed) -> ctx,                 // the object(s), broken or repaired: { root, nodes, slots, loose, home, focus, shadows }
  arrangePlay(ctx, E),                    // optional: reposition for the repair (e.g. hide the second object)
  tools(E, ctx) -> [names],               // spare parts and tools for the bench
  layout(portrait) -> { name: [x, y, z, ry, rx, rz] },  // resting spots in screen terms (turned to the camera angle)
  steps: [ ... ],                         // see the header of src/repair.js
  tapHome(ctx, E, fixed),                 // the functional animation when tapped on the home screen
};
```

- Slots are `{ parent, pos, quat, kind }`. Any item whose `userData.kind` matches can go in, so spare parts
  that are the same are interchangeable.
- Each step can name `focus` (the nodes or points to frame) and `zoom` (camera options for close work, which
  also dims the rest slightly). Overview steps frame the object plus every tool at its resting spot, so the
  camera stays still. The camera never moves while a part is held.
- `ctx.lay(x, y, z)` turns a screen-aligned position to the camera's angle, for anything a step places.
- A level holding related objects (like the cassette and player) uses an `auto` step to slide the first
  object aside and bring in the second. There is no screen between them.

## Levels

1. **Pocket Console**: undo each screw, lift the shell off, pop in two buttons, unplug both connectors, swap
   the cracked screen, plug back in, set the shell back, drive each screw home, power on (8-bit boot plus a
   pixel game).
2. **Mixtape Player** (connected objects): wipe the dusty tape, rewind it with a pencil, then on the player:
   slide off the battery cover, discard the leaky battery, insert two new ones, replace the cover, eject,
   insert the tape, shut the door and press Play.
3. **RC Buggy** (connected objects): undo the shell screw, lift the shell, plug the motor in, fit the missing
   wheel, close it up, then on the remote: open the battery door, fit two batteries, close it and switch on.
4. **Instant Camera**: unscrew the lens ring, swap the lens, screw the ring back, swap the flash, load film and
   press the shutter (a print rises and develops).
5. **Record Player** (connected objects): slide the record out, wipe it, then open the lid, lift the platter,
   fit the belt, swap the stylus, set the record on, swing the arm over and switch on.
6. **Retro Radio**: fit the tuning knob, turn it round, unscrew the back, unclip and swap the speaker, clip the
   leads back, close it, raise the antenna, turn it to face you, switch on and tune out of the static.
7. **Alarm Clock**: take the back off, fit three gears one at a time, set the bell, back on, turn it round,
   pull the glass, swap the bent hands for the hour and minute hands, glass back, wind the key (gears turn,
   it ticks, the alarm rings).
8. **Music Box**: open the lid, lift the platform, swap the cylinder, fit the gear, platform back, stand the
   dancer on it, close the lid, fit and wind the key, open the lid (the dancer turns in a warm glow to a
   lullaby).
9. **Telephone**: lift the handset aside, lift the casing, swap the bell, casing back, fit the dial, plug both
   ends of the coiled cord in, handset back, dial (it springs back and rings), lift the handset to answer.
10. **Arcade Cabinet**: open the control panel, fit the joystick and both buttons one at a time, close it, turn
    the cabinet round, take the back off, unplug and lift out the cracked screen, fit the new one, plug in the
    video and power leads, back on, turn it round, switch on, then push the stick and press A to play.
11. **Retro Electric Fan**: remove the grille, release the blade hub, swap the blades, wipe the motor, reassemble and turn the speed knob.
12. **VCR**: lift off the casing, clear the jam, replace the drive belt, solder two contacts, then load a fresh tape through the front slot and press Play.
13. **CRT Television**: replace the speaker and connect its leads in sequence, then fit the dial, extend the aerial and tune in the repaired VCR.
14. **Retro Desktop Computer**: replace the RAM and missing keycaps, solder three contacts, connect the peripherals in sequence and boot from a floppy.
15. **Mechanical Typewriter**: replace the ribbon, keycaps and roller, clean the keys, and align a blank sheet. A keystroke starts the letter that unlocks the envelope.
