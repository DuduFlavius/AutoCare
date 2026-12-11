# SmartDrive Signature 40 QA

Stable baseline: `9fcffe7`. QA starts with the two existing SmartDrive follow-up commits, then adds a bounded spatial shortcut to the route progress search. The production branch and public package are outside this release.

## Architecture and limits

| Layer | Current implementation and limits |
| --- | --- |
| Map | MapLibre GL vector tiles from OpenFreeMap when supported, with adaptive pixel ratio/camera cadence and a 2D Leaflet fallback if WebGL fails. The Camera projects trusted fixes at the lower portion of the map and only enables real pitch on the vector renderer. |
| Routing and search | Configurable OSRM and Photon endpoints. Includes alternatives, provider maneuvers and lane metadata when supplied. Supports one intermediate stop in the server request. Stops need connectivity. The default public OSRM endpoint is for limited use, not a commercial SLA. A production rollout at scale needs an authorized endpoint or self-hosting. |
| Fix acquisition and speed | Android foreground location services with nominal one-second updates. Web location comes from browser geolocation where the feature is enabled. Frequency and accuracy depend on the receiver and OS. The speed instrument uses valid provider speed or distance/time from accepted fixes, independent of animation. |
| Map matching | Guidance matches route geometry with heading and progress constraints. Recorded-track display matching uses observed road geometry and rejects ambiguous or broken connections. Validated distance uses accepted observations and is independent of route snapping. |
| Voice | Browser speech synthesis where supported; Android TextToSpeech with locale selection and Android audio focus. Native volume follows Android media controls. Bluetooth output and background announcements require physical checks. |
| Sessions | Native snapshots and local drafts keep session state. Pending writes retry after reconnect, and persisted trips use a stable identifier and transactional mileage synchronization. The 20-session QA fixture verifies separate records and retry idempotency in local test storage. |
| Offline | Recording can retain valid fixes locally with permissions. New routes, reroutes, geocoding and uncached map content require connectivity. PWA background tracking is not validated. |
| Road limits and traffic | Direction-aware OSM tags from Overpass when known. Unknown limits stay unknown. No traffic, incident, closure or dynamic limit feed is activated. |

## QA and rollback

1. Build on the isolated Preview branch. Verify the signed QA APK certificate, application ID `ro.autocare.garage.signature263.qa`, version code `40001` and target SDK 36 against the CI identity file.
2. On real Android with a passenger operating the phone, test urban streets, roundabouts, motorway, bad GPS, offline travel, Bluetooth, locked screen, app restart and synchronization. Log timestamp, reported accuracy, frame times, memory and battery. Repeat browser voice/permission checks and iPhone PWA checks independently.
3. Keep the stable Production source `9fcffe7` and its deployment ID `dpl_5Uj8B7dWkjoF21fXgLszGjmRfFpi`. If future release recovery requires an alternative to an eligible Instant Rollback, rebuild that exact commit with production configuration after explicit approval and verify the production domain. No rollback has been executed.

## Measured route-processing comparison

Local Node benchmark, single 12,000-segment synthetic step, 600 observed fixes per pass, warmed up before measurement. Three p95 runs on stable `9fcffe7` gave 3.78–4.01 ms; the QA candidate gave 0.90–0.92 ms. This measures route matching only. It does not measure rendered FPS, real GPS accuracy, startup, battery or memory on a device.

The one-hour deterministic replay reports 3,601 fixes, 30 rejected weak fixes, a maximum synthetic display deviation of 3.34 m and one reroute decision. It does not represent live road or handset measurements.
