# Standalone reader Library — illustrated timeline (December 8, 2026)

The Great Library (`#/library`) is an illustrated, chronological screen of exactly seven released standalone readers, grouped in three stops. It replaces the flat grid of six cards that PR #33 introduced. The reference catalogue (`data/gl-catalogue.json`, `gl-shelves.json`) and the older timeline helpers (`library.css`, `panels.ts`, ...) are kept on disk but are not mounted; `index.ts` imports only `data/standalone-readers.json`, `readers.css` and the three pictures in `stage/` (named gl-stage-*, so the worker keeps them on demand, like the other Library pictures).

| Stop | Dates shown | Picture (credit as recorded by PR #30, public domain) | Readers |
| --- | --- | --- | --- |
| The Bible | First millennium BC – first century AD | Philippe de Champaigne, Moses with the Ten Commandments (1648), Hermitage | Biblia (Hebrew Bible and Greek New Testament) /biblia/; Spanish (Reina-Valera 1909) /biblia-spanish/; Hindi (IRV 2019) /biblia-hindi/; German (Schlachter 1951) /biblia-german/; Thai (Open Thai Common Version 2025) /biblia-thai/ |
| Homer | Traditionally the eighth century BC | Rembrandt, Homerus (1663), Mauritshuis | /homer/ (Iliad, Odyssey, Homeric Hymns, in Greek) |
| Euclid's Elements | About 300 BC | Raphael, School of Athens (geometry group), photograph by Marie-Lan Nguyen | /euclid-elements/ |

Order is by the beginning of each span (the Bible's span starts earliest and overlaps the other two). Homer is no longer blocked: https://rookie2401.github.io/homer/ was opened by the release manager on 2026-12-08 (#/read/Iliad/1, #/read/Odyssey/1, #/read/Hymns/1 showed Greek lines). Every address is on the page as a normal link; no App Store link, no placeholder, no other work.

Behaviour: the pictures stand in one sticky stage (height `100svh`, `100vh` before it) behind the text, each absolutely placed so nothing shifts when it loads. An IntersectionObserver (no scroll handler) and keyboard focus choose the stop in focus; the incoming picture fades in over the outgoing one (opacity only, 0.85 s). With `prefers-reduced-motion: reduce` there is no transition and the picture just changes. Every picture's credit, licence and source address are printed in its stop (as plain text; the source is not a link, so the screen links to nothing but the readers and the sibling destinations).

Rights note: the credits, sources and the "Public domain" line are copied from PR #30's `greatLibraryCatalogue.ts`; they were not re-checked against Wikimedia Commons here. The Euclid picture is a photograph of a fresco by Marie-Lan Nguyen, whose own licence on Commons should be confirmed before release. The old Rembrandt Moses (`art/gl-moses.webp`) remains for the GoReview home tile.
