# Da Map - public transport

A train-first public transport planner for Singapore. Installable on a phone, with a street map, live location, live bus times, rain for the whole trip, sky, temperature, humidity and wind, and crowd levels.

## Deploy on Vercel

1. In Vercel, choose **Add New > Project** and import this repo. Leave every build setting as it is.
2. In [Google Cloud](https://console.cloud.google.com/), turn on the **Routes API** and create an API key restricted to that API. Set a daily quota so a surprise can't cost much.
3. In Vercel, under **Settings > Environment Variables**, add:

   | Name | Needed | What it does |
   |---|---|---|
   | `ONEMAP_EMAIL`, `ONEMAP_PASSWORD` | For OneMap | A [OneMap API account](https://www.onemap.gov.sg/apidocs/register). Routes come from OneMap first. Use a password used nowhere else. Stays on the server. |
   | `GOOGLE_MAPS_API_KEY` | Without OneMap | The backup when OneMap has no route, or the only source without a OneMap login. Stays on the server. |
   | `LTA_ACCOUNT_KEY` | For live data | [LTA DataMall](https://datamall.lta.gov.sg/) account key, for live bus times and crowd levels. Stays on the server. |
   | `APP_PASSCODE` | Strongly advised | Asked for once per device. Without it, anyone who finds the site can use your Google quota. |

4. Redeploy so the variables take effect.

## Stop alert with the phone locked (optional)

While you ride, the app books a banner for about one stop before yours. It is timed, not tracked: opening the app corrects the time from your position. It stays off until both of these are set in Vercel:

- `QSTASH_TOKEN`: from a free [Upstash QStash](https://upstash.com/docs/qstash/overall/getstarted) account. Set `QSTASH_URL` too if Upstash shows a regional address.
- `VAPID_PRIVATE_KEY` (or `upstash`): your own push key. Make one with `node -e "const c=require('crypto').createECDH('prime256v1');c.generateKeys();console.log(c.getPrivateKey().toString('base64url'))"`. Never commit it.

With Bot Protection on, also add a **Bypass** rule for the path `/api/push`, or QStash is blocked. That function only accepts calls sealed by this server. `SITE_URL` overrides the site's address.

The server is given the phone's push address and a delay. The stop's name stays on the phone, and no location is sent.

## Feedback box (optional)

The **Send feedback** button at the bottom of the Plan page needs two settings to send anything: `RESEND_API_KEY`, or `Resend` (from [Resend](https://resend.com), free up to 100 emails a day) and `FEEDBACK_TO`, the address to send to. Redeploy after adding them. Messages are sent from `onboarding@resend.dev`, which Resend only delivers to the address the Resend account was made with, so use that one (or verify your own domain and change the sender in `api/feedback.js`). People can attach one screenshot. Each person can send about 5 a day; the count is kept in memory, so it is not a hard limit.

## Install on a phone

- **iPhone:** open the site in Safari, then Share > Add to Home Screen. The **Add to Home Screen** button at the bottom of the Plan page shows the steps. From the second visit a small banner on the Plan page offers the same, until it is closed or used.
- **Android:** open it in Chrome, then tap **Install app** at the bottom of the page.

## How it works

- `api/route.js` asks OneMap for routes, and Google when OneMap has none, and returns them. `api/live.js` asks LTA about the buses and stations on the chosen route.
- Live bus times refresh every 30 seconds while the page is open, for up to 20 minutes after a search.
- A route that starts with a bus shows the first bus you can catch, and up to two after it, on its card, before you start. Times for routes you haven't chosen are up to six minutes old; the chosen one is read again every 30 seconds.
- Station crowd levels are LTA's live reading for trains leaving within 15 minutes, and LTA's half-hourly forecast after that. They describe the station, not each train. Each route's label is the most crowded of its rides; "Off-peak" means LTA has no level for some or all of them.
- **Bus** (`public/bus.html`) finds any stop by number, name, road, postal code or location and shows the next 3 buses for every service. `api/stop.js` asks LTA for the times and shares each answer for 15 seconds. They refresh every 30 seconds while the page is in view, for up to 20 minutes after the last tap. Up to 8 stops can be saved.
- `api/nea.js` serves NEA's wind and PM2.5 readings, kept by Vercel for 5 minutes, because data.gov.sg limits how often one connection may ask.
- `api/stops.js` serves LTA's public list of bus stops, kept by Vercel for a day. It holds nothing personal, so it needs no passcode.
- **Ride mode** (bus steps): `api/bus-routes.js` serves every service's stops in order from LTA DataMall, kept by Vercel for a day and by the phone. The phone matches it to Google's route and shows the stops. On a trip it follows your location along the route and says when to press the bell. It shows no number when it isn't sure, and it works only while the screen is on.
- **Start trip** (under the route choices) follows the whole trip after one tap: the compass on foot, the stop count on a bus, and where to get off on a train. `Trip.follow` in `public/walk.js` works out when you've boarded or got off; the button in the panel corrects it.
- **MRT map** (`public/mrt.html`) shows `public/mrt.svg`. Stations with class `soon` appear on the date set in `public/stations.js`. When a station opens, add it to both files; a test checks that the two match.
- `public/` is the app: plain HTML, CSS and JavaScript, with no build step. The Plan page loads `public/icons/plan.js`, which `npm run stamp` makes by joining its separate scripts; edit those, never that file. **After changing anything in it, run `npm run stamp`, then `npm test`.** Phones get a new version only when that name changes.
- `public/icons/words.js` has the Chinese, Malay and Tamil. The app itself is written in English, and each line there swaps one wording. After changing any wording in the app, change its line there too, or it shows in English. It is in `icons/` because the firewall lets phones download everything in that folder.
- Every page opens from the copy saved on the phone (`public/sw.js`), so a weak signal can't hold it up. A new version is saved whole in the background. The page then reloads itself if the app has just been opened and nothing is under way, or shows an **Update** button. The street map data is saved the first time a map needs it.
- If Vercel's Bot Protection asks for a check, `public/shell.js` runs it, or offers a button.
- Routes are ranked by fewest changes, then fewer buses, then shorter time, then less walking.
- `api/alerts.js` reads LTA's train disruptions, checked every minute while the page is open. LTA has no bus delay feed, so a bus counts as late when the first tracked one you can catch comes 5 or more minutes after the plan.
- **Turn on alerts** shows each new alert as a notification while the app is open in the background. Nothing is sent once the app is closed.
- Where LTA has no data, the app falls back to usual peak times (weekdays, not public holidays) and says so. Holiday dates in `public/peak.js` run to the end of 2027.
- Offline, the app opens but can't look up new routes. Old results are never shown as new.

### Firewall rules

With Bot Protection on, Vercel blocks files that a phone downloads outside a page. Two custom rules with the action **Bypass** let the logo and app updates through:

- **Let phones download the logo:** path starts with `/icons/`, or equals `/manifest.webmanifest`.
- **Let phones download updates:** path is any of the files below. Or: path is any of `/`, `/bus.html`, `/mrt.html` **and** the query `save` equals `1`.

Apart from `/api/push` above, never let `/api/` or plain page visits through: the check on page visits is what lets searches work. If you add a file to `SHELL` in `public/sw.js`, add it to the rule and to this list. A test compares the two.

<!-- update files -->
```
/sw.js
/style.css
/shell.js
/trip.js
/peak.js
/stations.js
/stops.js
/page.js
/stats.js
/bus.js
/mrt.js
/mrt.svg
/live.js
/walk.js
/sun.js
/sky.js
/map.js
/app.js
```

## Privacy

- Feedback, and any screenshot added to it, is emailed to the app’s maker through Resend. The app keeps no copy. A screenshot is redrawn on the phone first, which removes hidden details such as where a photo was taken. The internet address is held in the server’s memory only, to limit how many messages one person sends.
- The home address and passcode are saved only in the browser on that device. The address goes to OneMap (or Google, as the backup), through the server, when "home" is used in a trip.
- Live location is read only after "My location", or **Start trip** is used. Ride mode works out your stop on the phone, so your location is not sent anywhere. Map tiles for the area around you still load from OneMap.
- PM2.5 is NEA's 1-hour reading from data.gov.sg (no key) for the region nearest each end of the trip. Colours follow [NEA's bands](https://www.nea.gov.sg/service-and-information/pollution-control/air-quality/1-hour-pm2-5-readings): green 0 to 55, yellow 56 to 150, red 151 and above.
- Place suggestions (`public/icons/places.json`, © OpenStreetMap contributors, ODbL) are matched on the phone, so typing is not sent anywhere. A place picked from the list goes to OneMap or Google as a position. To refresh the list, post `scripts/places.txt` to Overpass and run `node scripts/places.mjs answer.json`.
- Street and HDB block suggestions (`public/icons/streets.json`) work the same way. Block numbers are from [HDB Property Information](https://data.gov.sg/datasets/d_17f5382f26140b1fdae0ba2ef6239d2f/view) on data.gov.sg (Open Data Licence), and positions are © OpenStreetMap contributors, ODbL. A block with no position yet goes to OneMap or Google as text. To refresh, see the top of `scripts/streets.mjs`.
- The map shows OneMap tiles, so OneMap can see roughly which area is on screen. The streets-*.json files are the backup when tiles can't load.
- Before a search, the Plan page shows NEA's wind and PM2.5 for all of Singapore, with the sun and moon. No location is sent for it.
- On a phone, swiping over the map scrolls the page. Tap it, or **Expand map**, for a full-screen map you can drag and pinch.
- On the walking parts of a trip, the app turns the map with the phone's compass and points straight at the bus stop, station or destination, so a shortcut through an estate works. A smaller arrow by your dot on the map follows Google's path. The turns come from Google; the direction is worked out on the phone.
- The sun side of each ride is worked out from the sun's position and the route's direction. It is left out at night, underground and when the forecast is cloudy or wet.
- The sky picture shows NEA's wind stations (readings every minute, 10-minute averages) and where the sun and moon really are. The moon is drawn in its real phase.
- Station suggestions come from a list inside the app, so nothing is sent while typing. Favourite places are kept in the browser's own storage on that device.
- Bus stop searches and "Stops near me" run on the phone against the downloaded list, so neither the words nor the location are sent. The exception is a full 6-digit postal code, which goes to OneMap (or Google) through `api/route.js` to find where it is. Each lookup counts towards the route request limit. LTA is asked only for the stops shown. Saved stops stay in the browser.
- Vercel Web Analytics counts visits to each page. `public/stats.js` removes everything after the page name first, so searches, stops and places are never sent, and it sends nothing for browsers with Do Not Track or Global Privacy Control on. To stop it, turn off Web Analytics in Vercel.
- Weather lookups use coordinates rounded to about 1 km.
- With the stop alert on, the server passes the phone’s push address and a delay to Upstash QStash. The banner’s words never leave the phone.

## Test

```bash
npm test
```

## Credits

The MRT map (`public/mrt.svg`) is adapted from [Singapore MRT and LRT System Map](https://commons.wikimedia.org/wiki/File:Singapore_MRT_and_LRT_System_Map.svg) by Aforl, and both are under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). The changes are listed at the top of the file. Streets © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the ODbL. Weather by [Open-Meteo](https://open-meteo.com/), CC BY 4.0. Routes by Google Maps. Bus arrivals, crowd levels and station codes from [LTA DataMall](https://datamall.lta.gov.sg/).
