# Native apps

The built site in `out/` is self-contained: HTML, one script, one worker, SQLite. It makes no outside requests, so any shell that shows a web view can use it unchanged. These steps have not been run yet. Check the current documentation of each tool first.

## Windows, macOS, Linux: Tauri

1. `npx tauri init` in this folder.
2. Set `frontendDist` to `../out` and `beforeBuildCommand` to `npm run build`.
3. Copy the policy from `vercel.json` into `app.security.csp`. The worker needs `'wasm-unsafe-eval'`.
4. Register `.jwlibrary` under `bundle.fileAssociations`.

## iOS and Android: Capacitor

1. `npm i @capacitor/core @capacitor/cli`, then `npx cap init` with `out` as the web folder.
2. `npx cap add ios`, `npx cap add android`, `npx cap copy`.
3. Saving files: web views often ignore downloads. Use the Filesystem and Share plugins in `download()` in `src/ui/state.ts`. That is the only place that saves files.
4. Register the `.jwlibrary` document type in `Info.plist` and an intent filter in `AndroidManifest.xml`.

## What a shell must provide

| Need | Place in the code |
| --- | --- |
| Open a file | `openFile(file)` in `src/ui/app.tsx` |
| Save a file | `download(blob, name)` in `src/ui/state.ts` |
| Pages served from the root path | `/engine/...` addresses |
| HTTPS or a custom app scheme treated as secure | needed only for password protected copies |

## Replacing SQLite

`src/core/db.ts` is the only file that talks to the database driver. A native SQLite needs the same small set of calls: prepare, step, get, run, exec, `create_function` and export.

## Stores

The names JW Library and JW.ORG belong to their owner. Use a neutral app name and icon and keep the "independent tool" note in the store text.
