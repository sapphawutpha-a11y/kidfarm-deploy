/* Title screen & Character creation (Phase 5.0).
 * Fixes Low #11: keeps "Esc" grouped with nowrap so it never orphans alone on line 3. */
import { getLang, setLang, t } from '../i18n';
import { $, esc, type UIHostCallbacks } from './dom';
import { Cloud } from '../core/save/cloud';
import { SAVE_PREFIX, serialize } from '../core/save/save';
import type { GameState } from '../core';
import { APP_VERSION, type UIManager } from './uiManager';

function formatHelp(raw: string): string {
  return esc(raw).replace(/\b(Esc|Space|WASD)\b/g, '<span class="nowrap">$1</span>');
}

export class TitleScreen {
  constructor(private ui: UIManager, private host: UIHostCallbacks) {}

  async show(): Promise<void> {
    const el = $('#title');
    if (!el) return;
    el.classList.remove('hidden');
    el.style.backgroundImage = 'url(assets/title.jpg)';
    let save = null;
    try {
      save = await this.host.loadSave();
    } catch {
      save = null;
    }
    const L = getLang();
    const cloud = this.host.getCloudInfo();
    el.innerHTML = `
      <div class="title-card">
        <h1>${esc(t('title'))}</h1>
        <div class="sub">${esc(t('subtitle'))}</div>
        <div class="col">
          ${save || cloud.user ? `<button type="button" class="btn pink" id="tContinue">${esc(t('continue'))}</button>` : ''}
          <button type="button" class="btn ${save || cloud.user ? '' : 'pink'}" id="tNew">${esc(t('new_game'))}</button>
          <button type="button" class="btn sky" id="tImport">${esc(t('import'))}</button>
          ${cloud.available ? (cloud.user
            ? `<button type="button" class="btn" id="tAcct">${esc(t('p34.acct_as', { u: cloud.user }))}</button>`
            : `<div style="display:flex;gap:8px"><button type="button" class="btn" id="tLogin" style="flex:1">${esc(t('p34.acct_login'))}</button><button type="button" class="btn sky" id="tReg" style="flex:1">${esc(t('p34.acct_new'))}</button></div>`) : ''}
          <div style="display:flex;gap:8px;justify-content:center">
            <button type="button" class="btn small ${L === 'th' ? 'pink' : ''}" data-l="th">ไทย</button>
            <button type="button" class="btn small ${L === 'en' ? 'pink' : ''}" data-l="en">English</button>
          </div>
        </div>
        <div class="title-foot"><span id="tVer" role="button" tabindex="0">${APP_VERSION}</span>${this.host.isDevSave() ? ' · DEV' : ''} · ${this.host.isTouch() ? esc(t('help_touch')) : formatHelp(t('help'))}</div>
      </div>
    `;

    el.querySelectorAll<HTMLButtonElement>('[data-l]').forEach(b => {
      b.addEventListener('click', () => {
        const lang = b.dataset.l === 'en' ? 'en' : 'th';
        setLang(lang);
        try { localStorage.setItem('mae-ploy-chicken-v2:lang', lang); } catch { /* ignore */ }
        void this.show();
      });
    });

    el.querySelector('#tContinue')?.addEventListener('click', () => {
      void this.host.onContinueFromTitle();
    });

    el.querySelector('#tAcct')?.addEventListener('click', () => this.host.openAccount());
    el.querySelector('#tLogin')?.addEventListener('click', () => this.host.openAccount('login'));
    el.querySelector('#tReg')?.addEventListener('click', () => this.host.openAccount('register'));
    if (cloud.user && save) void this.offerUpload(save, cloud.user);

    el.querySelector('#tNew')?.addEventListener('click', () => {
      this.host.unlockAudio();
      if (!save) {
        this.charSelect();
        return;
      }
      const p = this.ui.modal({
        title: t('new_game'),
        hideMoney: true,
        body: `<p class="note">${esc(t('confirm_new'))}</p>`,
        foot: `<button type="button" class="btn small" data-cancel>${esc(getLang() === 'th' ? 'ยกเลิก' : 'Cancel')}</button><button type="button" class="btn pink" data-ok>${esc(t('new_game'))}</button>`,
      });
      p?.querySelector('[data-cancel]')?.addEventListener('click', () => this.ui.closeModal());
      p?.querySelector('[data-ok]')?.addEventListener('click', () => {
        this.ui.closeModal();
        this.charSelect();
      });
    });

    el.querySelector('#tImport')?.addEventListener('click', () => {
      this.host.onImport(st => {
        this.host.onResume(st);
      });
    });
  }

  private offering = false;

  /** First login/register on this device: offer to upload the existing local save (never overwrites automatically). */
  private async offerUpload(save: GameState, user: string): Promise<void> {
    const key = `${SAVE_PREFIX}cloudAsked:${user}`;
    try {
      if (this.offering || localStorage.getItem(key)) return;
    } catch { return; }
    this.offering = true;
    const expectedEpoch = Cloud.epoch;
    try {
      const remote = await Cloud.pull();
      if (Cloud.epoch !== expectedEpoch || Cloud.user !== user) return;
      if (!remote.ok || remote.data) return; // cloud already has a save: Continue handles the conflict choice
      Cloud.setRev(remote.rev ?? 0);
      const p = this.ui.modal({
        title: t('p34.acct_title'),
        hideMoney: true,
        body: `<p class="note">${esc(t('p34.upload_ask'))}</p>`,
        foot: `<button type="button" class="btn small" data-no>${esc(t('p34.upload_no'))}</button><button type="button" class="btn pink" data-yes>${esc(t('p34.upload_yes'))}</button>`,
      });
      const done = (): void => { try { localStorage.setItem(key, '1'); } catch { /* ignore */ } this.ui.closeModal(); };
      p?.querySelector('[data-no]')?.addEventListener('click', done);
      p?.querySelector('[data-yes]')?.addEventListener('click', () => {
        if (Cloud.epoch === expectedEpoch && Cloud.user === user) {
          Cloud.queue(serialize(save));
          this.ui.toast(t('p34.sync_up'), 'good');
        }
        done();
      });
    } finally {
      this.offering = false;
    }
  }

  refreshIfVisible(): void {
    if (this.ui.isTitleVisible()) void this.show();
  }

  charSelect(initialGender: 'f' | 'm' = 'f'): void {
    const el = $('#title');
    if (!el) return;
    let gender: 'f' | 'm' = initialGender;
    const lang = getLang();
    const defF = t('default_name_f') !== 'default_name_f' ? t('default_name_f') : (lang === 'th' ? 'พลอย' : 'Ploy');
    const defM = t('default_name_m') !== 'default_name_m' ? t('default_name_m') : (lang === 'th' ? 'ไนค์' : 'Nice');
    el.innerHTML = `
      <div class="title-card">
        <h1>${esc(t('new_game'))}</h1>
        <div style="display:flex;gap:8px;justify-content:center;margin-bottom:8px;">
          <button type="button" class="btn small ${lang === 'th' ? 'pink' : ''}" data-cl="th">ไทย</button>
          <button type="button" class="btn small ${lang === 'en' ? 'pink' : ''}" data-cl="en">English</button>
        </div>
        <div class="chars">
          <button type="button" class="char${gender === 'f' ? ' sel' : ''}" data-g="f"><img src="assets/portraits/player_f.jpg" alt="f"><span>${esc(lang === 'th' ? `แม่${defF}` : defF)}</span></button>
          <button type="button" class="char${gender === 'm' ? ' sel' : ''}" data-g="m"><img src="assets/portraits/player_m.jpg" alt="m"><span>${esc(lang === 'th' ? `พ่อ${defM}` : defM)}</span></button>
        </div>
        <div class="field">
          <label for="cName">${esc(t('your_name'))}</label>
          <input id="cName" type="text" maxlength="16" value="${esc(gender === 'm' ? defM : defF)}">
        </div>
        <div class="col">
          <button type="button" class="btn pink" id="cStart">${esc(t('start'))}</button>
          <button type="button" class="btn" id="cBack">${esc(t('back'))}</button>
        </div>
      </div>
    `;
    const inp = el.querySelector<HTMLInputElement>('#cName')!;
    el.querySelectorAll<HTMLButtonElement>('[data-cl]').forEach(b => {
      b.addEventListener('click', () => {
        const nextLang = b.dataset.cl === 'en' ? 'en' : 'th';
        if (nextLang === lang) return;
        setLang(nextLang);
        try { localStorage.setItem('mae-ploy-chicken-v2:lang', nextLang); } catch { /* ignore */ }
        this.charSelect(gender);
      });
    });
    el.querySelectorAll<HTMLButtonElement>('[data-g]').forEach(b => {
      b.addEventListener('click', () => {
        gender = b.dataset.g === 'm' ? 'm' : 'f';
        el.querySelectorAll('.char').forEach(c => c.classList.toggle('sel', c === b));
        const cur = inp.value.trim();
        if (!cur || cur === defF || cur === defM) {
          inp.value = gender === 'm' ? defM : defF;
        }
      });
    });
    el.querySelector('#cBack')?.addEventListener('click', () => void this.show());
    el.querySelector('#cStart')?.addEventListener('click', () => {
      const raw = inp.value.trim();
      if (!raw) {
        inp.value = gender === 'm' ? defM : defF;
        inp.focus();
        this.ui.toast(lang === 'th' ? 'กรุณากรอกชื่อตัวละคร (ตั้งชื่อเริ่มต้นให้แล้ว)' : 'Please enter a valid name (reset to default)', 'bad');
        return;
      }
      const name = raw.slice(0, 16);
      this.host.onStartNew({ name, gender, lang });
    });
  }
}
