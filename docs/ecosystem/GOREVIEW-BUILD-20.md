# GoReview TestFlight build 20 (2026-12-07)

Status: Expo cloud build FINISHED and the App Store Connect upload SUCCEEDED ("Submitted your app to Apple App Store Connect!").
Apple's processing and the TestFlight page decide the rest: https://appstoreconnect.apple.com/apps/6822923834/testflight/ios

The owner asked for it on 2026-12-07: the Great Library on the phone, built from master and not from the draft pull request #30
(whose build, 19, was made from that branch and was not submitted), with the language data left in the Language Store and the app
kept light. The same day the owner set the hierarchy: GoLearn is the homepage, with GoReview and the Great Library as its two
peer destinations.

| | |
|---|---|
| EAS build | `7b25717d-7000-4949-8d27-54e74c78e733` |
| EAS submission | `cd8f2dd6-5ac3-4d3a-b6fc-1328dc606140` |
| staged version | 1.0.0 (20), bundle `com.cjwalker.goreview`, Expo project `668babc5-29cc-4185-b101-b963fce37ea1` |
| built from | branch `release/goreview-ios-thin-2026-12-07` at `463d0ac63` (clean tree), three commits on master `985f1d7cc`; NOT merged to master |
| signed IPA | 8,758,268 bytes |
| web payload in the app | 105 files, 18,156,412 bytes |
| Repository address in the bundle | `https://go-v0.onrender.com` (healthy at staging) |
| language data | none in the app: dictionaries, word charts, the Latin and French full word lists and the Bible text are read from the Language Store at `51d635c90349e8bcc4996c2c292bdce326b7ea9e` when first needed, and kept on the phone |
| Great Library | the catalogue is in the app; of its 171 pictures only `gl-moses` is, the other 170 are read from the hosted GoReview (`https://rookie2401.github.io/go-v0/review/assets/`) |

## What is new since build 18 (`e70003432`)

- The GoLearn home (`#/home`): two doors of one kind, GoReview and the Great Library. The app opens there, a sign-in lands there,
  and the Go mark returns there. The Library's tile left the GoReview home; nothing else of GoReview changed (`c930f4fd8`).
- The Great Library (master `3cc144a4f`, `dee67f4c1`, `98d5657bd`) and the Biblical Aramaic fix in Biblia (pull request #31).
- The thin payload: the packaging commit of pull request #30 (`836db783b`, here `cdf541410`) taken alone, then made to pass the
  charter rules, to read Arabic, and to leave the Library's pictures out (`44a547fa7`).
- The Store pin moves from `24b7b982` to `51d635c9` on this branch, in every place that names it. `dict/` and `lexicon/` are
  byte-identical at the two revisions; the newer one adds `grammar/` and `scripture/`, which the thin Biblia reads.

## Checked before the upload

- On `463d0ac63` from a clean tree with no generated data: `npx tsc -b` clean, and the whole CI command
  (`GO_CI_NO_LOCAL_DATA=1 npx vitest run`) 21,874 passed, 0 failed; CI's Aramaic rights gate, report and analyser build exit 0.
- With the generated data: goreview-app, biblia, audit, language-store, ecosystem, extension, golearn-app: 3,790 passed, 0 failed.
- The stage: `app.json` buildNumber 20; both manifests name `463d0ac63`, not dirty, release eligible, remote references; no
  `web/dict`, `web/lexicon`, `web/biblia/data` or service worker; one Library picture; no file name outside ASCII.
- All 170 picture addresses the build names are files of the live hosted GoReview (gh-pages `2a10a1e98`).
- The Store answers a request from `capacitor://localhost` with a matching `Access-Control-Allow-Origin` for a Bible book, the
  canon, a Hebrew and a Greek index, an Arabic and an Albanian dictionary manifest, and the Latin and French word lists.
- `validate-staged-release.mjs` against the live service's health endpoint.
- In a desktop browser, with a stub standing in for the iPhone shell, on a copy of the staged payload: Biblia starts from the
  Store's canon alone, and Genesis 1 opens with its text, index and word shards read from the Store; GoReview starts on its
  sign-in page, and its Go mark leads to `#/home`. The GoLearn home was looked at on a development page at phone and desktop widths.

## Not verified

- GitHub's own CI did not run on this branch: it runs for master and for pull requests, and no pull request was opened.
- Apple's processing of the upload, and whether the build is offered to the internal TestFlight group.
- Anything on a device: the GoLearn home and the Library behind a sign-in, a dictionary or a Bible book read from the Store on
  a phone and shown offline afterwards, the Library's pictures arriving from the hosted site.
- EAS lists the build number as 2 in its own record, as it did for builds 17 and 18; the number is set in the cloud build
  (`scripts/set-build-version.mjs`).

## Known limits

- A language's data, a Bible book or a Library picture needs a connection the first time it is opened. The pictures are kept
  only by the web view's own cache, so the Library may show fewer of them offline.
- The pictures are addressed by the hashed names the hosted GoReview serves. A picture changed or removed there later is not
  shown by this build (the picture before stays on screen).
- The hosted GoReview and the extension are unchanged: there the Library's tile is still on the GoReview home, and the Store pin
  is still `24b7b982`. They follow only if this branch is merged, and the extension must then be rebuilt for the new pin.

The next GoReview build is 21 or higher.
