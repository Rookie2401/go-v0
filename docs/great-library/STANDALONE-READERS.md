# Standalone reader catalogue — December 8, 2026

This change starts from master 985f1d7cc in an isolated local worktree. The former timeline is no longer mounted or imported by the live Library screen. Its source records and utilities remain historical material, not catalogue entries in the shipped screen. The current screen imports only standalone-readers.json and the two applicable approved images, retaining their credits.

The requested seven-reader catalogue is **blocked**, not complete: Homer has no verified released destination. Six verified destinations are prepared; Homer is omitted from the UI instead of adding a placeholder or an invented link. Augustine, Herodotus, Ecclesia, Vetus, and the wider reference catalogue are not offered.

| Reader | Verified released destination |
| --- | --- |
| Biblia in the original languages | https://rookie2401.github.io/biblia/ |
| Spanish Biblia | https://rookie2401.github.io/biblia-spanish/ |
| Hindi Biblia | https://rookie2401.github.io/biblia-hindi/ |
| German Biblia | https://rookie2401.github.io/biblia-german/ |
| Thai Biblia | https://rookie2401.github.io/biblia-thai/ |
| Euclid’s Elements | https://rookie2401.github.io/euclid-elements/ |
| Homer | BLOCKED — no verified released standalone URL or matching App Store listing |

Each of the six addresses returned HTTP 200 and the corresponding reader/edition title. Local release documentation agrees with those destinations. The original reader identifies the Hebrew Bible and Greek New Testament; Hindi identifies IRV 2019; Thai identifies Open Thai Common Version 2025. No verified App Store listing belonging to these exact readers was found; unrelated products were excluded. No internal invitation is exposed.

The local Homer project at C:/Users/CJWal/dev/go-v0-homer/packages/homer has the standalone reader source but its release documentation does not establish a signed/uploaded native release or a hosted standalone reader. Releasing Homer is outside this assignment's no-deploy/no-TestFlight boundary. A verified existing released URL would unblock the final seventh entry; then append Homer after Euclid and reuse the approved Homer artwork/credit.

GoLearn stays the hosted setup homepage. Its web shell now offers GoLearn, GoReview and The Great Library as sibling destinations; its extension bar is unchanged. No scheduler, session, sync or review behavior was changed. The Library keeps the existing #/library route, including historical deep routes, which now show the direct reader list.

Verification: real mobile-shell route integration, GoReview home regression tests, GoLearn shell tests, catalogue/stylesheet/extension tests, TypeScript. Browser inspection at a 390 px emulated viewport confirmed the responsive reader list and following its direct original-language link opened the Hebrew/Greek reader. This is not physical iPhone testing. Other destinations were verified by HTTP and source/release evidence; their complete sign-in, reading and sync flows were not exercised. No changes have been pushed, merged, deployed or submitted to TestFlight.

Results: 76 relevant tests passed across six files (75 in the combined run, plus the added sibling-navigation test in the final 27-test GoLearn run). TypeScript passed. The local developer web build passed after supplying the existing local lexicons. The built Library chunk contains the six reader links and no Augustine, Herodotus or bibliography placeholders. The build is local developer output, not a release or deployment.
