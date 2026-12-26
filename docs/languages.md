# Languages

1. Copy `src/i18n/en.json` to a file with the language code and translate the values. Keep `{n}` and other parts in braces.
2. `books` holds the 66 Bible book names in order.
3. Add the language and its own name to `LANGS` in `src/ui/state.ts`. For right to left scripts also extend `isRtl` there and the check in `pages/_document.tsx`.
4. Copy `src/docs/en.json` in the same way. Keep the `id` and `add` values, the `- ` and `1. ` at the start of lines, `**`, the link targets in round brackets and the parts in braces, which become names of buttons.
5. Run `npm run lang`.

Translations other than English and Russian were made by a language model and should be read by a native speaker.

The guides for people who come from a search are in `src/guides`. They exist only in the languages that have a file there. To add one, translate `src/guides/en.json` and keep the addresses, ids and marks as they are; `npm run lang` checks that. The pages, the links on the start page and the site map follow by themselves.
