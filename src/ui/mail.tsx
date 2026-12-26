// The author's e-mail address. It is not written in the pages or in readable form in the code,
// so search engines and address collectors do not find it. It is put together only after a real click.
import { Btn, Dialog, open } from './bits';
import { copy } from './library';
import { t } from './state';

const HIDDEN = [109, 96, 107, 105, 117, 111, 58, 112, 107, 95, 105, 63, 116, 102, 110, 108, 115, 98, 46, 95, 113, 108];
const read = () => HIDDEN.map((c, i) => String.fromCharCode(c - (i % 2 ? -(i % 5) : i % 3))).join('');
/** True while the mail app is being opened: the page stays, so nobody needs a warning about unsaved changes. */
export let mailing = false;

export function writeMail() {
  const to = read(), address = to.slice(to.indexOf(':') + 1);
  open(() => <Dialog title={t('writeMail')} actions={<Btn kind="main" icon="twin" data-focus onClick={() => copy(address)}>{t('copyAddress')}</Btn>}>
    <p>{t('mailHint')}</p><p class="address" dir="ltr" {...({ translate: 'no' } as any)}>{address}</p>
  </Dialog>);
  mailing = true; setTimeout(() => { mailing = false; }, 1000);
  location.href = to;
}
