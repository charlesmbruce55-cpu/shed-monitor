# Adding Dashboard.gs to the Sheet (one-off, about 10 minutes)

Nothing here changes how the gateway's readings arrive: `doPost`, the SECRET and the `readings` tab stay as they are.

1. Open the **Shed Monitor** Sheet → **Extensions → Apps Script**.
2. Next to *Files*, click **+ → Script**, name it **Dashboard**, delete the starter text, and paste the whole of
   [`Dashboard.gs`](Dashboard.gs). Save (Cmd + S).
3. In **Code.gs**, delete the old function at the bottom-ish:
   ```js
   function doGet() {
     return ContentService.createTextOutput('Shed monitor receiver is running.');
   }
   ```
   (the new `doGet` in Dashboard.gs replaces it — two functions with one name would clash). Save.
4. In the function list at the top choose **setupDashboard** → **Run** → allow the permissions it asks for
   (it needs to add tabs and set a timer). It creates the `nodes`, `hourly`, `daily`, `events` and `dictionary`
   tabs, starts an hourly timer and builds the summaries from all history. Check the log says `Set-up done`.
5. **Deploy → Manage deployments → (pencil) Edit → Version: New version → Deploy.**
   Use *Edit* on the existing deployment, **not** *New deployment* — the web-app URL must stay the same for the gateway.
6. Copy the **Web app URL** (ends in `/exec`) and test it in a browser with `?view=meta` on the end:
   you should see `"ok":true` and the number of readings.
7. Send the `/exec` URL to Claude (or paste it on the dashboard's Data page) so the dashboard uses it.

Optional: in the `nodes` tab, set each node's `name`, `position`, and `x`/`y` (0–1 across / down the shed plan)
to place it on the shed map. After changing a node's `interval_min`, run **rebuildSummaries** once.
After deleting rows from `readings` (e.g. test rows for nodes 18/19), also run **rebuildSummaries**.


## Outside weather (added 30 Nov 2026)
Needs the steps above first.
1. In the Apps Script editor click **+ → Script**, name it `Private`, and put in one line:
   `const FARM_LOCATION = { lat: -12.34, lon: 56.78 };`
   (The farm's location stays in the Sheet's script only. It is not in this public repository.)
2. Select `setupWeather` → **Run** → allow "connect to an external service".
   It makes the `weather` tab, fetches the last 92 days plus a 3-day forecast from Open-Meteo, and starts an hourly timer (`updateWeather`).
3. **Deploy → Manage deployments → Edit → New version → Deploy** (same link) so the link has `?view=weather`.
4. Check: `/exec?view=meta` shows a `weather` count.

The dashboard's **Weather** page then compares the shed with outside, learns how the shed follows the weather
(after 72 matching hours), and forecasts tonight's low and tomorrow's heat-stress peak inside the shed.
Data: Open-Meteo.com, free for non-commercial use, CC BY 4.0.
