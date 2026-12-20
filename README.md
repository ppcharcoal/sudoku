# Sudoku for Android

Drag numbers onto the board, earn Elo and climb five ranks. Works offline, needs no permissions, runs on Android 7 and newer.

**[Download sudoku.apk](https://github.com/ppcharcoal/sudoku/raw/main/sudoku.apk)**. Open it on your phone and allow installs from your browser when Android asks.

![Menu, dragging a number, result and dark theme](docs/screens.png)

## Playing

- Drag a number from the bottom of the screen onto the board. The outline shows the square it will land in.
- A wrong number shakes, returns to the tray and counts as one mistake.
- Tap a number to highlight it on the board. Turn on Notes to drop pencil marks instead.
- The back arrow pauses the game. Continue it from the menu at any time, even after closing the app. The clock only runs while the board is open.

## Scoring

Every puzzle is random and has exactly one solution.

| Difficulty | Clues | Base points | Par time | EXP |
|---|---|---|---|---|
| Easy | 42 | 40 | 5 min | 50 |
| Medium | 35 | 70 | 9 min | 100 |
| Hard | 30 | 110 | 14 min | 180 |
| Expert | 27 | 160 | 20 min | 300 |
| Master | 25 | 220 | 30 min | 500 |

Points = base × time × mistakes. Time gives ×1.3 at half of par or faster, ×1 at par and ×0.5 at 2.5 times par or slower. Each mistake takes off 8%, down to ×0.3.

Elo is the sum of points from your last 25 wins.

| Rank | Elo |
|---|---|
| Bronze | 0 |
| Silver | 700 |
| Gold | 1500 |
| Platinum | 2600 |
| Diamond | 4000 |

Easy games alone stop at Silver, Medium at Gold and Hard at Platinum. Diamond takes Expert or Master wins.

## Building

`build.sh` lists the packages it needs and signs with your own keystore. The game is in `app/src/main/assets`, and all scoring numbers are at the top of `engine.js`. Tests: `node tests/engine.test.js` and `node tests/ui.test.js` (needs Playwright).

The font is [Rubik](FONT-LICENSE.txt), under the SIL Open Font License.
