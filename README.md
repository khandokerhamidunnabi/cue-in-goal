# Cue in Goal

A 3D free-kick game that runs in the browser.

**[Play it here](https://khandokerhamidunnabi.github.io/cue-in-goal/)**

![A curling free kick in Cue in Goal](preview.jpg)

## How to play

- **Your kick:** draw the ball's path from the ball to where you want it to go. Curve the line to bend it round the wall, and draw faster to hit it harder.
- **Cue's turn:** tap where the ball is heading, and Cue the cat leaps there.
- **The cup:** five kicks each, then sudden death. Win three matches to lift the cup.
- **On a keyboard:** the arrow keys aim, Z and X bend the shot, space shoots or leaps, and M turns the sound off.

## Goalkeepers that learn

The better keepers remember the corners you have just used. Every goal makes the keepers sharper and every miss eases them off, so a match stays a fair challenge as you improve.

## How it was made

- **My part:** Directed and play-tested the game, and caught two difficulty problems that automated tests had missed.
- **Tools:** JavaScript, Three.js, Claude AI

## Files

| File | What it is |
|---|---|
| `index.html` | The page, with the title screen, scoreboard and messages |
| `game.js` | The 3D scene, players, cameras, controls, sound and match flow |
| `sim.js` | Ball flight, saves, the wall and the shoot-out rules |
| `three-0.149.0.min.js` | Three.js, the 3D library |
| `favicon.svg`, `preview.jpg` | Browser tab icon and link preview |

## Run it on your computer

Download the files and open `index.html` in a browser. There is nothing to install or build.

## Credits

Three.js is used under the MIT licence. The typefaces are Anybody and Figtree, from Google Fonts.
