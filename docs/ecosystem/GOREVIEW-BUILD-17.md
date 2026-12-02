# GoReview TestFlight build 17 (2026-12-01)

Status: Expo cloud build FINISHED and the App Store Connect upload SUCCEEDED ("Submitted your app to Apple App Store Connect!").
Apple's processing and the TestFlight page decide the rest: https://appstoreconnect.apple.com/apps/6822923834/testflight/ios

The owner asked for it on 2026-12-01: "Build an iPhone TestFlight build with the photos".

| | |
|---|---|
| EAS build id | `5c6fb58b-8e98-442d-9bdd-4f0c304608c8` |
| EAS submission | `1f45b27f-8249-4db7-9bcd-44e89ca86d95` |
| staged version | 1.0.0 (17), bundle `com.cjwalker.goreview`, Expo project `668babc5-29cc-4185-b101-b963fce37ea1` |
| built from | master `38209f15` (clean tree) |
| Repository address in the bundle | `https://go-v0.onrender.com` (Render at `5ecf9a6dab25`, healthy at staging) |
| dictionaries | not bundled (`GOREVIEW_DICT=`, `GOREVIEW_ASSET_BASE=https://rookie2401.github.io/go-v0/`) |

## What is new since build 16 (`5f001d20`)

- Home photographs for Korean (Seoul), Arabic (Cairo), French (Paris) and Russian (Moscow): every language now has one (`38209f15`).
- The beta fixes (`4b8c76ed`): held words explained in plain English, the deck tiles count only cards the session asks,
  "New deck" and the details page agree, "no meaning found" in My Vocabulary, fewer repeated German unit requests.
- The GoReview iOS safe-area bands fix (#29).

## Checked before the upload

- `app.json` buildNumber 17; the release manifest names commit `38209f15`, not dirty; the four photographs are in `web/assets`;
  `config.json` has the Render address and the hosted dictionary address.
- The staged payload verifies with its decomposable file names renamed to NFD, as the macOS build host lists them.
- `validate-staged-release.mjs` against the live service's health endpoint.

## Not verified

- The app on a device, including the photographs' crop on a phone screen.

The next GoReview build is 18 or higher.
