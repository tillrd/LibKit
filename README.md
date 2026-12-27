<div align="center">

<img src="public/icon.svg" width="88" alt="LibKit logo">

# LibKit

**See, edit, merge and repair everything inside a JW Library backup.**<br>
Your file is processed on your device and is never uploaded.

[![License: GPL v3 or later](https://img.shields.io/badge/license-GPL--3.0--or--later-blue.svg)](LICENSE)
![Node.js 26](https://img.shields.io/badge/node-26-339933.svg)
![41 languages](https://img.shields.io/badge/languages-41-8a63d2.svg)

[Features](#features) · [Quick start](#quick-start) · [Guides](#guides) · [Command line](#command-line) · [Privacy](#privacy-and-security) · [Development](#development)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/notes-dark.png">
  <img src="docs/images/notes-light.png" width="840" alt="LibKit with sample data: sections on the left, a list of notes with colors, tags and dates in the middle">
</picture>

</div>

> [!NOTE]
> LibKit is an independent project. It is not affiliated with or approved by Jehovah's Witnesses or JW.ORG. It contains no publications and downloads nothing from that site. JW Library and JW.ORG are names that belong to their owner and are used only to say which files the app works with. LibKit is free, does not change the JW Library app and does not replace it. For publications, please use [JW.ORG](https://www.jw.org) and JW Library.

## Why LibKit

JW Library can save your notes, highlights, bookmarks, tags and playlists to a `.jwlibrary` file. Restoring that file replaces everything on the device, so two devices with different notes are hard to bring together. LibKit opens the file, shows what is inside, lets you change it or join it with other backups, and saves a new backup that you can restore.

- **Private.** The app has no server that receives your file, and no account.
- **Careful.** The original is never changed. Every edit can be undone.
- **Everywhere.** Phone, tablet and computer, online or offline, in 41 languages.

## Features

| Area | What you can do |
| --- | --- |
| **Browse and edit** | Notes, highlights, bookmarks, tags, form answers, playlists and media files, with search, filters and bulk actions |
| **Compare and merge** | Join backups from several devices, bring back deleted notes, choose between texts that differ |
| **Check and repair** | Find broken links, duplicates and leftovers. Nothing is changed until you choose |
| **Review changes** | See everything that differs from the file you opened and put back single items |
| **Statistics** | Highlights by color, a Bible map, activity over time and frequent words |
| **Clean up** | Sort notes one by one, join similar notes, find and replace |
| **Import** | CSV, Markdown, plain text and JSON |
| **Save for reading** | Word, PDF through the print window, Markdown, Obsidian, CSV, JSON and plain text |
| **Share notes** | A small file with only the chosen notes, by tag or date, that another person adds to their own backup |
| **Private copies** | A copy with a password, or a copy without your words for asking for help |
| **Move to another language** | Bible notes and bookmarks. The text of notes is not translated |
| **Automate** | Saved actions, SQL in expert mode and a [command line tool](#command-line) |

<details>
<summary>See it on a phone</summary>
<br>
<img src="docs/images/notes-phone.png" width="300" alt="The list of notes on a phone, with the main sections at the bottom">
</details>

## Quick start

You need [Node.js](https://nodejs.org) 24. In the project folder:

```bash
npm install
npm run build
npm run preview
```

Open <http://localhost:4173> and press **Try it with sample data**, or open your own backup.

### From JW Library and back

1. In JW Library, open **Personal Study**, then the menu, then **Backup and Restore**, and create a backup.
2. Open the `.jwlibrary` file in LibKit.
3. Make your changes and look through them in **Changes**.
4. Press **Export** and save the new file.
5. Make one more fresh backup in JW Library and keep it. Then restore the new file.

> [!WARNING]
> Restoring replaces everything in JW Library on that device. Anything added after the backup was made will be lost, so always keep a fresh backup made by JW Library itself.

## Guides

### Join notes from two devices

1. Make a fresh backup on **each** device.
2. Open both files in LibKit, or open one and add the other in **Compare & merge**.
3. Merge, then check the notes whose text was different.
4. Export one file and restore it on **both** devices.

If an item is in both backups and differs, you decide what happens:

| Choice | Command line | Result |
| --- | --- | --- |
| Keep the newest | `newest` | Best for most people. Items without a date stay as they are in the open backup |
| Keep the open backup | `mine` | Only adds what is missing |
| Take the other backup | `theirs` | Replaces what differs |
| Keep both | `both` | Different notes are added as copies |

Something you deleted on one device can come back if it is still in the other backup.

### Share some of your notes

1. In **Notes**, select the notes. The filters find them by tag or date.
2. Press **More**, then **Share notes**, choose which tags go along and send the file.
3. The other person opens **their own** backup in LibKit and adds your file in **Compare & merge**.

The file must not be restored in JW Library: it holds only the shared notes and would replace everything on the device.

### Bring back deleted notes

Open your current backup, go to **Compare & merge**, add an older backup that still has the notes and bring in only those.

### Tidy up a large collection

Start with **Check & repair**, then use **Similar notes** and **Sort notes one by one**. Put steps that you repeat into a **Saved action**. One undo takes back all of its steps.

### Ask for help without sharing your notes

Use **Private copies → Copy without your words**. Letters and digits in your notes become `x`, and tag names, your own files and the device name are removed. Places, colors and dates stay, so the copy still shows which passages you marked.

### Keyboard

| Keys | Action |
| --- | --- |
| <kbd>Ctrl</kbd>/<kbd>⌘</kbd> <kbd>K</kbd> | Find a command or note |
| <kbd>Ctrl</kbd>/<kbd>⌘</kbd> <kbd>S</kbd> | Export |
| <kbd>Ctrl</kbd>/<kbd>⌘</kbd> <kbd>Z</kbd> | Undo |
| <kbd>Ctrl</kbd>/<kbd>⌘</kbd> <kbd>Shift</kbd> <kbd>Z</kbd> | Redo |
| <kbd>/</kbd> | Search |

## Command line

The command line tool uses the same core as the app. It never changes the original and refuses to write over an existing file. Build it once after `npm install`:

```bash
npm run engine
```

```bash
# What is inside, and is it healthy? "check" exits with 1 when there are problems.
node cli/libkit.mjs info phone.jwlibrary
node cli/libkit.mjs check phone.jwlibrary

# Fix everything that is safe to fix
node cli/libkit.mjs repair phone.jwlibrary -o repaired.jwlibrary

# Join two or more backups
node cli/libkit.mjs merge phone.jwlibrary tablet.jwlibrary -o merged.jwlibrary --policy newest

# Notes for Obsidian (a zip file) and highlights as a table
node cli/libkit.mjs export phone.jwlibrary -o notes.zip --format obsidian
node cli/libkit.mjs export phone.jwlibrary -o highlights.csv --kind marks

# Ask the database
node cli/libkit.mjs sql phone.jwlibrary "SELECT Title, LastModified FROM Note ORDER BY LastModified DESC LIMIT 3"

# A copy without your words
node cli/libkit.mjs anonymous phone.jwlibrary -o anonymous.jwlibrary
```

`lock` and `unlock` make and open copies with a password, taken from the `BACKUP_PASSWORD` environment variable. Run `node cli/libkit.mjs help` for all options.

## Privacy and security

**Your file**

- It is read, changed and saved on your device. The [security headers](vercel.json) allow the page to connect only to its own address.
- Export creates a new file, opens it again and checks it before offering it.
- Media files are copied byte for byte, and the file version is kept.
- Triggers hidden in a backup are removed when it is opened, except the usual ones made by JW Library.

**On your device**

- A draft of the open backup is kept in the browser so that a closed tab loses nothing. It is **not encrypted**. It is deleted when you close the backup and can be turned off in the settings, which is wise on a shared computer. Files with a password never get a draft.

**Copies with a password**

- They use AES-256-GCM with a key made by PBKDF2-SHA-256 (600,000 rounds). Only LibKit can open them, and a forgotten password cannot be recovered.

**Visits**

- When hosted on Vercel, the site can count page views with Vercel Web Analytics and measure loading speed with Vercel Speed Insights, without cookies and without anything from your backup. Both start only after a visitor allows it in the thin line at the bottom, and Global Privacy Control and Do Not Track count as a no. Local builds contain neither.

You can check this yourself: load the app, turn off the internet, and open, edit and export a backup.

## Compatibility and limits

| | |
| --- | --- |
| **Backup versions** | Database schemas 13 to 16. Older ones from 5 on are brought to schema 14 when their structure is known. Newer and unknown ones are refused instead of guessed |
| **Browsers** | Built for iOS 12, Chrome 64, Firefox 78, Edge 79 and newer. Falls back to plain JavaScript where WebAssembly is missing |
| **Highlights** | A backup stores the place and color of a highlight, not its text |
| **Large files** | Backups with many videos need a lot of memory. A computer works best |

JW Library can change at any time, so no tool can promise that every future version will accept an edited file.

## Development

```bash
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server that rebuilds and reloads on changes |
| `npm run build` | Complete static site in `out/` |
| `npm run preview` | Serves `out/` with the same headers as on Vercel |
| `npm run typecheck` | TypeScript checks |
| `npm test` | Core, command line, security and large file tests |
| `npm run lang` | Checks that all translations are complete |
| `npm run e2e` | Browser and accessibility tests of the built site. Needs Google Chrome |

To include a personal backup in the tests, set `BACKUP=/path/to/file.jwlibrary`. It is only read. Git ignores `*.jwlibrary` files.

### How it is put together

```mermaid
flowchart LR
  UI["Interface<br>src/ui"] --> W["Browser worker"]
  W --> S["Studio.call(name, args)<br>src/core"]
  CLI["Command line<br>cli"] --> S
  S --> DB["SQLite<br>sql.js"]
  S --> ZIP[".jwlibrary file"]
```

| Part | What it does |
| --- | --- |
| [`src/core`](src/core) | Everything about backups, without interface code. [`studio.ts`](src/core/studio.ts) is the single entry point |
| [`src/ui`](src/ui) | The interface (Preact) |
| [`src/i18n`](src/i18n) | Interface texts, one JSON file per language |
| [`src/docs`](src/docs) | Text of the help, privacy, terms, cookies and about pages |
| [`pages`](pages) | Static pages in every language (Next.js), shipped without the Next.js runtime |
| [`cli`](cli) | Command line tool |

[`scripts/build-engine.mjs`](scripts/build-engine.mjs) builds the editor separately because Next.js 16 supports only recent browsers.

### Hosting on Vercel

Import the repository. No settings are needed: `vercel.json` holds the security and cache headers, `engines` in `package.json` picks Node.js 26, and Vercel serves the static files from the location nearest to the visitor.

`vercel.json` publishes the folder `out` as a plain static site. With the Next.js preset Vercel takes the files right after `next build` and misses those that `scripts/finish.mjs` writes later: `sw.js`, `robots.txt`, `sitemap.xml`, `llms.txt` and the license texts.

The install and build commands in `vercel.json` remove one variable that Vercel sets and npm does not know, so that the build log has no warnings. `allowScripts` in `package.json` allows the install script of one exact esbuild version: after an esbuild update run `npm install-scripts approve esbuild`.

To count visits, turn on Web Analytics once in the project's Analytics tab and deploy again. Only the production site counts, preview deployments and the page for wrong addresses do not. After the first deployment check that `/_vercel/insights/script.js` loads. If the Analytics tab shows another address for the script, change it in `public/theme.js`, and also exclude it in `scripts/sw.js` like `/_vercel/`.

To measure speed, turn on Speed Insights in the project's Speed Insights tab and deploy again. The same rules apply, and its script is `/_vercel/speed-insights/script.js`. The package `@vercel/speed-insights` is not needed: its component runs in the Next.js client, and the built pages do not load that client.

The build writes `robots.txt` and, when Vercel gives the address of the site, `sitemap.xml`. This needs "Automatically expose System Environment Variables" in the project settings, which is on by default.

When the privacy, terms or cookies text changes, also change `UPDATED` in `src/ui/doc.tsx`. When the app stores something new in the browser, add it to the cookies page.

### More documentation

- [Adding or improving a language](docs/languages.md)
- [Packaging as a native app](docs/native.md) (a plan that has not been tried yet)

## Contributing

Bug reports, ideas and corrections to translations are welcome. Translations other than English and Russian were made by a language model, so the eye of a native speaker helps a lot.

Fork the repository, make your change and open a pull request. [CONTRIBUTING.md](CONTRIBUTING.md) explains the checks to run and the terms for contributions.

> [!IMPORTANT]
> Never attach your real backup to a public issue. It contains personal notes and can reveal your beliefs. Describe the problem with the sample data, or see [how to ask for help](#ask-for-help-without-sharing-your-notes).

## License

Copyright © 2026 [@tillrd](https://github.com/tillrd).

LibKit is open source. You can redistribute it and/or modify it under the terms of the [GNU General Public License](LICENSE) as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. It comes without any warranty.

| You may | If you share a copy or a changed version, you must |
| --- | --- |
| Use LibKit for any purpose | Keep the license and the copyright notices |
| Read, study and change the code | Make its source code available under the same license |
| Share or sell copies and changed versions | Say that you changed it, and when |

This table is only a summary. The [license](LICENSE) is what counts. If you need other terms, please ask.

The license covers the code of LibKit. Libraries keep [their own licenses](THIRD_PARTY_NOTICES.md). It gives no rights to the names JW Library and JW.ORG or to any publications.

## Credits

LibKit is built with [SQLite](https://sqlite.org), [sql.js](https://github.com/sql-js/sql.js), [fflate](https://github.com/101arrowz/fflate), [Preact](https://preactjs.com) and [Next.js](https://nextjs.org). The list of publication languages comes from [JWLManager](https://github.com/erykjj/jwlmanager) by Eryk J. (MIT).
