# S!

A sudoku game for Android.

Drag numbers onto the board, earn Elo and climb five ranks. Works offline and runs on Android 7 and newer. It only goes online when you check for updates.

**Release: [download sudoku.apk](https://github.com/ppcharcoal/sudoku/raw/main/sudoku.apk)**. Open it on your phone and allow installs from your browser when Android asks.

![Menu, shop, buying, profile, achievements](docs/screens.png)

![Twelve of the twenty places](docs/places.png)

## Playing

- Press New game and pick a difficulty. Each one opens when you beat the one before it.
- Drag a number tile from its stack onto the board. The outline shows the hole it will fall into.
- A wrong number rattles, hops back to its stack and counts as one mistake.
- Tap a number to highlight it on the board. Turn on Notes to drop pencil marks instead: the tray turns dark and the tiles become round chips.
- The menu is there to play with: drag the ground to turn the scene, slide over the board to play its tiles like a xylophone, tap an empty hole to add a tile, and tap the scenery to see what it does. The board there is random and never shows your paused puzzle.
- Each difficulty has three places, and every new game picks another one: park, cat garden, farm; village, harbor, camp; city, oil rig, factory; mountains, desert, arctic; moon, castle, sky. They take the color of your accent. Moving scenery can be turned off in Settings.
- Sound can be turned off in Settings, the button at the top right of Profile.
- The back arrow pauses the game. Continue it from the menu at any time, even after closing the app. The clock only runs while the board is open.

- Beating a difficulty for the first time unlocks its three backgrounds. Choose one, or a place from the shop, in the Profile tab to use it in every game, or leave it on Random.

## Updates

Profile, Settings, Check for updates fetches a new version straight into the app, without a new APK. This needs the repository to be public.

- **Release** versions are approved. **Testing** versions arrive first; pick the channel under the button. The newest testing APK is [updates/sudoku-testing.apk](updates/sudoku-testing.apk).
- `./publish.sh testing` publishes the current code as a testing version. `./publish.sh release` approves the newest testing version, so everybody gets exactly the file that was tested.
- Every version is signed with the app's key. The app refuses a file that was changed or signed by anyone else, and goes back to its built-in version if a new one fails to start.
- A version that needs something new from the Android part (`SHELL` in `MainActivity.java`) still needs a new APK. The app says so when that happens.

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

## Achievements

Each of the 28 achievements unlocks a color, a profile picture frame or an animated profile picture. The hard ones give textured or animated rewards.

| Achievement | Reward |
|---|---|
| Beat Easy, Medium, Hard, Expert, Master | Green, Blue, Orange, Purple colors; animated Ember color |
| Beat 10, 50, 100, 250 puzzles | Teal; animated Silver, Gold and Prism colors |
| Beat each difficulty without mistakes | Circle, Triangle, Square frames; shining Pentagon and Star frames |
| Reach each rank | A frame in that rank's metal; Diamond is an animated cut gem |
| Quick Hard, Quick Master | Stopwatch and Rocket pictures |
| 5 wins in a row without mistakes | Animated Aurora color |
| Level 10, Level 25 | Cat picture, Laurel frame |
| 10 hours, 300 notes, 1,000 coins earned | Hourglass, Pencil and Coin pictures |
| Buy 10 things in the shop | Halo frame |

## Shop

Every win earns coins: 10, 20, 35, 60 or 100 from Easy to Master, and half as much again with no mistakes. Wins from before the shop existed are paid for once. The shop sells things that are never achievement prizes:

- 10 colors: six plain ones, and Sunset, Marble, Ocean and Neon with textures or movement
- 10 animated pictures, from a fox to a planet
- 10 animated frames: Pearls, Candy, Bloom, Hive, Crystal, Waves, Orbit, Neon ring, Flames and Comet
- 5 places: Beach, Volcano, Winter town, Zen garden and Carnival, for any difficulty

Every place has something moving round the board: a train on its own track in some, animals, boats, birds or planes in others. Nothing is placed on a track or in a path.

## Building

`build.sh` lists the packages it needs and signs with your own keystore. The game is in `app/src/main/assets`, and all scoring numbers are at the top of `engine.js`. Badges and frames are drawn in `art.js`, pictures in `avatars.js`, the 3D scene is in `scene.js` and `scenery.js`, and the sounds are generated in `sound.js`. Tests: `node tests/engine.test.js`, and `tests/ui.test.js` and `tests/sound.test.js` (these need Playwright), `tests/update.test.js` for the update screen, and `tests/java/UpdaterTest.java` for downloading and signature checks.

The font is [Overpass](FONT-LICENSE.txt), under the SIL Open Font License.
