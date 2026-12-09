# Privacy Policy

In force from 8 December 2026. Last updated 9 December 2026. This policy covers GoLearn (the browser extension and its setup app), GoReview (the review and writing app: on the web, inside the extension and on iPhone), and the sync service they use if you create an account.

## The short version

- **Without an account, your learning record stays on your device.** The apps still fetch their own files (the app itself, dictionary data), and the hosts that serve those files see the request, as any website does.
- **With an account**, your learning record is copied to a sync service so that it follows you between devices. That is the only reason an account exists.
- We keep **what you looked up, not what you read**. The text of the pages you read is never stored or sent.
- We do not sell your information, show advertising, or use third-party analytics or tracking.
- You can download everything we hold about you and delete your account at any time.

## Who is responsible

GoLearn, GoReview and the sync service (the "service") are operated by GoLearn, based in Arizona, United States. Contact: GoLearntech@outlook.com.

## What is kept on your device

Whether or not you have an account, the apps keep on your device:

- the words and phrases you looked up: the dictionary form, the language, the time, and the kind of lookup;
- for a lookup on a web page, only **hashes** of the sentence and of the page's address (so repeated meetings with a word can be recognised), never the sentence, the page title, the address or the page itself. A hash hides the address from someone reading the record; someone who already has an address could still test whether it matches. Keeping the sentence is a separate switch; it is off, and this version cannot turn it on;
- which reader you used: "an ordinary web page", or the name of a supported reading site (for example Kindle for Web);
- on a supported Bible site, **the Bible reference you were reading, in readable form**: the site, the translation, the book, chapter and verse, and the address of that passage, so that a word can be connected with the passage you met it in. What you read in the Bible can say something about your beliefs; it is not used for anything else;
- for a book in the local reader, its title and your position in the file; for a passage you share into GoLearn, the sending app, the title and the path of the link, never the rest of the link or the text;
- your language choices, settings and privacy switches;
- dictionary files: the small files your lookups used, and a whole language's dictionary only if you choose "Download for offline use";
- your reviews, preferences and any drafts you write;
- a random device identifier created the first time the app runs;
- if you are signed in, a sign-in token (never your password).

You can clear this under Privacy → Local data on this device.

## The browser extension

- **It reads a page only when you ask.** Until you press its toolbar button, its keyboard shortcut or its right-click item, the extension has no access to the page you are on, and that access ends when you leave the page.
- **GoLearn Active is optional and off by default.** If you switch it on, the browser asks you for permission to read the pages you open. The extension then reads the visible text of a page on your device in order to underline the words you have met. The page's text stays in the tab. What is recorded is which words you met and when, and the kind of reader, not the page, its address or its sentences. Switching Active off gives the permission back.
- **Reading Analysis** (how much of a page you already know) is worked out on your device and records nothing.
- **Limited use.** What the extension reads or records is used only to provide the lookup, reading and review features described here. It is not sold, not used for advertising, not used to judge creditworthiness or for lending, and not passed to anyone except the providers named below, who handle it only to run the service. Nobody reads your record except where you ask for help with it, where it is necessary for security, or where the law requires it.

## What the sync service keeps, if you create an account

- **Your email address**, used to sign you in, to confirm that it is yours, to reset a forgotten password and to tell you about the account (for example a scheduled deletion). We do not use it for marketing.
- **Your password**, stored only as a salted one-way hash (scrypt). We cannot read it.
- **Your learning record**: the lookup events and word encounters described above, including the readable Bible references and book titles, your enrolments (which languages you study), knowledge estimates computed from your events, review results, preferences, and the consent choices you made.
- **Your private documents**, such as writing drafts, if you use the writing practice.
- **Reports you send about a word.** If you report that a word was analysed wrongly, the report (the word, what you say it should be, and your reason) stays in your learning record. Whoever reviews the word list reads it, counted with other reports and without your name, and decides whether to correct the word. Your report changes nothing for other learners. A correction a reviewer makes stays in the word list after you delete your account; it holds nothing about you.
- **Devices and sessions**: the device identifier and a label for each device or browser you sign in from, when it was created and when it was last used.
- **Security events** about the account, such as sign-ins, password changes and session revocations, shown to you under Settings.
- **Technical logs**: the service's host may record request metadata (time, address of the connecting network, route and result) for security and fault-finding. The service uses the network address to limit repeated sign-in attempts and does not store it with your account.

If you sign in with the same account in a separate reader app that offers it (for example Biblia and its translation editions, or Euclid's Elements), the words you look up and meet there join the same learning record, with the reference of the passage or the title of the work.

## What we do not keep

The text of the pages or books you read, the sentences around your lookups, the titles and addresses of ordinary web pages, your contacts, your location, advertising identifiers, or recordings of your voice.

## What is shared

Nothing is shared for advertising or sold. The service depends on a few providers that necessarily handle data on our behalf:

- **Hosting provider.** The sync service and everything it keeps about you are held on Render, on a server in Oregon, United States. Render's network runs through Cloudflare, so traffic to the service passes through Cloudflare's network as well.
- **Backup storage.** Backups of the service's data are kept on the service's own storage at Render, beside the data. No other provider holds them.
- **App hosting.** The web apps are served from GitHub Pages, and the iPhone app is delivered by Apple. Each sees the network address of the device fetching the app. Apple may pass on crash reports, and any feedback you choose to send, so that the app can be fixed.
- **Dictionary hosting.** Dictionary files and word tables are served from Hugging Face, which sees the network address of the device and which file was asked for. A file holds many words, so a request does not name the word you looked up.
- **Email provider.** Confirmation and password-reset emails are sent through an email delivery provider, which sees your address and the email.
- **Speech provider, only if you switch it on.** Remote speech is off by default. If you turn it on, the single word, phrase or sentence you ask to hear is sent, through the service or the speech backend you set up, to the text-to-speech provider (Microsoft Azure) to produce audio. Nothing else is sent. Switching it on is recorded as a consent event you can withdraw at any time.

We may also disclose information when the law requires it.

## Dictionary content

The dictionaries in GoLearn's language packs come from several sources. Many are derived from **Wiktionary** (via kaikki.org) and are licensed **CC BY-SA 4.0**; the licence applies to that content, not to your own data or drafts. Each entry names its source, and the sources and their licences are listed in the [third-party notices](https://github.com/Rookie2401/go-v0/blob/master/THIRD-PARTY-NOTICES.md). Language packs are machine-drafted and have not been reviewed by native speakers; they can be wrong.

## Where the service runs

The sync service runs on Render, in Oregon, United States, and is reached at go-v0.onrender.com and repo.golearn-global-languages.com. The operator is in Arizona, United States. If you use the service from another country, your information is sent to and kept in the United States, whose data-protection law may differ from the law where you live. If the service moves, this policy will say where before the move.

## How long we keep things

- **Your account and learning record:** until you delete them.
- **Sessions** expire after 30 days, or sooner if you end them; an ended session's record is removed 30 days later.
- **Security events** are kept for up to 400 days.
- **Deletion.** When you delete your account there is a **14-day grace period** during which nothing is removed and you can cancel by signing in; after that the account and everything the service holds about you are erased.
- **Backups.** Erased data can remain in backups for up to 30 days after that, and is then gone.
- **Technical logs** are kept by the hosting provider for a short period set by its own retention, and are not copied elsewhere.

## Your rights

- **Access and portability:** Settings → Download my data gives you one JSON file with everything the service holds about you.
- **Deletion:** Settings → Delete my account, confirmed with your password, as described above.
- **Correction:** you can change your language choices and preferences in the apps. To change your email address, contact us.
- **Withdraw consent:** the privacy switches can be turned off at any time.
- **Complain:** you may complain to the data-protection authority of the place where you live.

We use your information only to provide the account and the sync you asked for. If you have a question about your information, or want something done that the apps do not offer, write to the contact address below.

## Security

Connections to the service use HTTPS. Passwords are stored hashed. Sessions are separate for each device and can be ended from Settings. No system is perfectly secure; if something goes wrong that affects your account, we will tell you by email without undue delay.

## Children

GoLearn and GoReview can be used at any age without an account; nothing about you is then collected by us. An account keeps an email address and a learning record on the service. United States law does not let a service collect that from a child under 13 without a parent's verified consent, which we have no means of obtaining, so accounts are for people aged 13 or over. If you believe a child under 13 has made an account, contact us and we will delete it.

## Changes

If this policy changes, the new text will be published at the same address and in the apps, and the date at the top will change. If a change matters to how your information is used, we will tell account holders by email before it applies.

## Contact

GoLearn, Arizona, United States. GoLearntech@outlook.com
