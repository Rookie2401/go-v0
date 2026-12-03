# GoReview TestFlight build 18 (2026-12-03)

Status: Expo cloud build FINISHED and the App Store Connect upload SUCCEEDED ("Submitted your app to Apple App Store Connect!").
Apple's processing and the TestFlight page decide the rest: https://appstoreconnect.apple.com/apps/6822923834/testflight/ios

The owner chose it on 2026-12-03, when asked when the dictionaries may leave GitHub Pages: "After iPhone build 18".
Builds 14 to 17 read their dictionaries from GitHub Pages; this one reads them from the Language Store, so Pages can let them go
once this build is on the owner's phone.

| | |
|---|---|
| EAS build id | `386e044a-6a22-4d38-81ca-ba885cc697dd` |
| EAS submission | `84b1554c-4525-409e-b1b2-8948fd18e5c9` |
| staged version | 1.0.0 (18), bundle `com.cjwalker.goreview`, Expo project `668babc5-29cc-4185-b101-b963fce37ea1` |
| built from | master `e70003432` (clean tree) |
| Repository address in the bundle | `https://go-v0.onrender.com` (Render at `5ecf9a6dab25`, healthy at staging) |
| dictionaries | not bundled (`GOREVIEW_DICT=`); read from the Language Store at the pinned revision, `GOREVIEW_ASSET_BASE=https://huggingface.co/datasets/GoLearn/language-store/resolve/24b7b982479578277329eb103245a65c08ff2794/` |

## What is new since build 17 (`38209f15`)

- Dictionaries come from the Language Store on Hugging Face, and are kept on the phone once read (`2048a5fe6`, `ff9872a90`).
- The card's dictionary line leads with the entry the dictionary files the reading under, and the lemma's own "form of" line
  decides before the page form's (`5ad6b48c9`, `b4a0b8881`).
- The language-data fixes of 2026-12-02 (branches 1 and 3 to 7 of the audit, master `29970036d`).

## Checked before the upload

- `app.json` buildNumber 18; the release manifest names commit `e70003432`, not dirty; `web/config.json` has the Render address
  and the Store address above; no `web/dict`; `web/lexicon` holds ar, el, he, ko, ru; 1,297 payload files.
- The staged payload verifies with its decomposable file names renamed to NFD, as the macOS build host lists them.
- `validate-staged-release.mjs` against the live service's health endpoint.
- The Store answers a request from `capacitor://localhost` with a matching `Access-Control-Allow-Origin`, through its redirect
  to the file itself.
- CI on `e70003432`: success.

## Not verified

- The app on a device: a dictionary read from the Store on a phone, and a card shown offline afterwards.
- EAS lists the build number as 2 in its own record, as it did for build 17; the number is set in the cloud build
  (`scripts/set-build-version.mjs`), and TestFlight shows the real one.

## What waits on it

- The removal of `dict/` and `app/dict/` from GitHub Pages (prepared, not pushed) goes out once the owner says this build is installed.

The next GoReview build is 19 or higher.
