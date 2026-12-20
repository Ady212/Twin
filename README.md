# Twin

Your best mate for getting stuff done. Version 1 does one thing: **clean my room**.

Prop your phone up, Twin splits the room into 3 to 5 zones, watches you clean, ticks each zone off, calls you out when you grab your phone or wander off, and hypes you up out loud. At the end you get a before and after picture to share, and your streak goes up.

## How it works (and why it costs nothing)

Everything runs **in the browser, on the phone**. There's no server and no paid AI.

- **Zones**: an on-device object detector (TensorFlow.js COCO-SSD, `public/model/`) finds furniture (bed, desk, chair, sofa...) and turns it into zones, plus the floor; empty corners fill the rest. See `src/lib/zones.ts`.
- **Watching**: every 1.5 s the app compares tiny greyscale copies of the frame: what moved since last look (who's working where) and what changed since the start photo (ignoring pixels covered by a person). See `src/lib/vision.ts`.
- **Deciding**: `src/lib/engine.ts` (pure logic, unit tested) ticks a zone when you've worked in it ~20 s, it looks different, you've stepped away, and there's no more loose clutter than at the start. You can also tap a zone; Twin trusts real work and asks once if it saw none.
- **Distractions**: phone held near a person for 4 s, nobody in frame for 40 s, or standing still for 60 s.
- **Voice**: lines come from a bank in Twin's voice (`src/lib/lines.ts`) and are spoken with the browser's built-in speech.
- **Data**: profile, streaks and session counts live in `localStorage`. Camera frames never leave the phone.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000 (camera works on localhost)
npm test           # unit tests (engine, zones, streaks)
npm run build      # static site in out/
```

Phones need HTTPS for the camera, so test on a phone through the deployed link.

## Tester tools

| What | How |
| --- | --- |
| Debug view (detections, per-zone numbers, timestamps) | add `?debug=1` to `/session/` |
| Feed a video file instead of the camera | add `?video=1` to `/session/` |
| Fake today's date (streaks, weekly limit) | `?today=2026-12-24` on any page (remembered), `?today=off` to clear |
| Unlimited sessions | tester pass `TWINFAM` or `WEATE` on `/unlimited/` |
| Start fresh | clear the site's data in the browser |

Free plan: 3 cleans in any 7 days. Payments aren't built yet.

## Hosting

`next.config.ts` exports a static site (`out/`). It's deployed free on Vercel (import the repo, no settings needed). For a sub-folder host such as GitHub Pages, build with `NEXT_PUBLIC_BASE_PATH=/twin`.

## Known limits

- The detector knows furniture and common objects, not "tidy". Clothes on the floor aren't an object class, so the floor zone relies on change detection.
- Buddy art is a placeholder set (see project notes: brand marks to remove, higher resolution, more girl poses).
