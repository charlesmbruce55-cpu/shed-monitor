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
