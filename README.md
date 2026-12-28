# Ski Nadja Rental

A ski rental manager for one shop. It runs on the shop's own computer and works without internet.

## Moving the shop from the website to the installed app

The website (`timagined.github.io/Ski-Nadja-RENTAL`) keeps all data inside the browser that was used.
Do these steps on the shop's laptop, in the browser they normally use, while nobody is renting.

1. Install the app (next section), but don't enter anything in it yet.
2. Open the **website**, go to **Поставки** and click **Зачувај бекап (JSON)**. Keep a copy of the file on a USB stick.
3. Open the **installed app** at `http://localhost:3000`, go to **Поставки**, click **Врати од бекап (JSON)** and choose that file.
4. Compare both: active rentals, number of clients, prices.
5. From now on use only the installed app. Remove the website's bookmark, because the two don't share data.
6. Only now make the GitHub repository private. On a free GitHub plan this also takes the website down.

## Installing

1. Install the **LTS** version of [Node.js](https://nodejs.org) (22.13 or newer). This is needed once.
2. On GitHub choose **Code > Download ZIP** and unpack it, for example to `C:\SkiNadja`.
3. Double-click **START.bat** (Windows) or **START.command** (Mac). The browser opens the app.
4. Right-click START.bat and create a desktop shortcut.

If a Mac refuses to open START.command, open **Terminal**, type `bash` and a space, drag `start.sh` from the app
folder into the window and press Enter.

Keep the black window open while working. Closing it stops the app, and nothing that was saved is lost.

Nothing else is downloaded, so a laptop with no internet can be set up from a USB stick. You can also put
`node.exe` in a folder named `runtime` next to START.bat instead of installing Node.js.

## Installing a new version

1. Close the black window.
2. Replace the app folder with the new version.
3. Start it again.

The data is in a different folder, so replacing the app doesn't touch it.

## Where the data is

In the `SkiNadja-Data` folder in the user's home folder, for example `C:\Users\Name\SkiNadja-Data`:

| File | What it is |
| --- | --- |
| `ski_nadja.db` | The database |
| `backups\auto-...` | Every start, stop and hour with changes. The last 48 are kept |
| `backups\daily-...` | One for each day of use. The last 90 are kept |
| `backups\before-...` | Made just before a big delete or a restore |
| `backups\old-...` | Data found in an older version that was not the newest copy |

Any backup can be loaded with **Поставки > Врати од бекап (JSON)**.

These backups are on the same laptop, so they don't help if it breaks or gets stolen. To copy every backup
to a second place, such as a USB stick or a OneDrive folder, create `config.json` in `SkiNadja-Data`
(write `\\` for every `\`):

```json
{ "extraBackupDir": "D:\\" }
```

## For developers

No dependencies and no build step.

| File | What it does |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | The app |
| `shared.js` | Data checks and change tracking, used by both sides |
| `server.js`, `lib/http.js` | The local server, reachable only from the same computer |
| `lib/store.js` | Database, backups and import from old versions |

```
npm start    start on http://localhost:3000
npm test     run the tests
```

`PORT` and `SKI_DATA_DIR` change the port and the data folder, for example to try things without touching real data.

Never commit customer data. `.gitignore` blocks database, CSV, Excel and backup files.
