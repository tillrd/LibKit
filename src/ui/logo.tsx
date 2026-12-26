// The logo. The plain HTML pages (pages/, React) and the app (Preact) draw the same one, so it is there from the first moment.
// scripts/icons.mjs reads these two shapes. The ribbon slips into the book when a file opens.
export const BOOK = 'M7.25 2h13v15h-13a1.5 1.5 0 000 3h13v2h-13a3.5 3.5 0 01-3.5-3.5v-13A3.5 3.5 0 017.25 2z', RIBBON = 'M13.25 2v8l2-1.7 2 1.7V2z';
export const Logo = () => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d={BOOK} /><path className="ribbon" d={RIBBON} /></svg>;
