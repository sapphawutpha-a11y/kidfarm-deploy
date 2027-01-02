/* Title screen & Character creation (Phase 5.2.10: independent Local / Cloud slots + Save Manager).
 * Fixes Low #11: keeps "Esc" grouped with nowrap so it never orphans alone on line 3. */
import { getLang, setLang, t } from '../i18n';
import { $, esc, type UIHostCallbacks } from './dom';
import { summarizeState, type SaveMode, type SaveSummary } from '../core';
import { formatSummaryShort, type SaveOverview } from './saveManagerModal';
import { APP_VERSION, type UIManager } from './uiManager';

function formatHelp(raw: string): string {
  return esc(raw).replace(/\b(Esc|Space|WASD)\b/g, '<span class="nowrap">$1</span>');
}

export class TitleScreen {
  private renderToken = 0;

  constructor(private ui: UIManager, private host: UIHostCallbacks) {}

  async show(): Promise<void> {
    const el = $('#title');
    if (!el) return;
    const token = ++this.renderToken;
    el.classList.remove('hidden');
    el.style.backgroundImage = 'url(assets/title.jpg)';

    const cloud = this.host.getCloudInfo();
    // Instant local + cached overview (no network stall on first paint)
    let ov: SaveOverview | null = null;
    if (this.host.getSaveOverview) {
      try {
        ov = await this.host.getSaveOverview(false);
      } catch {
        ov = null;
      }
    }
    let localSummary: SaveSummary | null = ov?.local ?? null;
    if (!ov) {
      try {
        const st = await this.host.loadSave();
        localSummary = st ? summarizeState(st) : null;
      } catch {
        localSummary = null;
      }
    }
    if (token !== this.renderToken) return;

    this.renderTitle(el, localSummary, ov?.cloud ?? null, ov?.cloudSource ?? (cloud.user ? 'none' : 'none'), cloud.user ? !ov?.cloud : false);

    // If logged in, refresh cloud summary in background without blocking title paint
    if (cloud.user && this.host.getSaveOverview) {
      void this.host.getSaveOverview(true).then(fresh => {
        if (token !== this.renderToken || !this.ui.isTitleVisible()) return;
        this.renderTitle(el, fresh.local, fresh.cloud, fresh.cloudSource, false);
      }).catch(() => undefined);
    }
  }

  private renderTitle(
    el: HTMLElement,
    localSummary: SaveSummary | null,
    cloudSummary: SaveSummary | null,
    cloudSource: 'remote' | 'cache' | 'none' | 'offline',
    cloudChecking: boolean
  ): void {
    const L = getLang();
    const cloud = this.host.getCloudInfo();
    const hasAnyContinue = !!(localSummary || (cloud.user && cloudSummary));

    let continueBlock = '';
    if (cloud.user) {
      const localSub = localSummary ? formatSummaryShort(localSummary) : t('save_mgr.empty');
      const cloudSub = cloudChecking
        ? t('save_mgr.loading')
        : cloudSummary
          ? `${formatSummaryShort(cloudSummary)}${cloudSource === 'offline' ? ` (${t('save_mgr.offline_cache')})` : ''}`
          : cloudSource === 'offline'
            ? t('save_mgr.offline_cache')
            : t('save_mgr.empty');
      continueBlock = `
        <div class="title-slots">
          <button type="button" class="btn title-slot-btn ${localSummary ? 'pink' : ''}" id="tContinue"${localSummary ? '' : ' disabled'}>
            <span class="ts-main">${esc(t('save_mgr.continue_local'))}</span>
            <span class="ts-sub">${esc(localSub)}</span>
          </button>
          <button type="button" class="btn title-slot-btn ${cloudSummary ? 'sky' : ''}" id="tContinueCloud"${cloudSummary ? '' : ' disabled'}>
            <span class="ts-main">${esc(t('save_mgr.continue_cloud'))}</span>
            <span class="ts-sub">${esc(cloudSub)}</span>
          </button>
        </div>`;
    } else if (localSummary) {
      continueBlock = `
        <button type="button" class="btn pink title-slot-btn" id="tContinue">
          <span class="ts-main">${esc(t('save_mgr.continue_local'))}</span>
          <span class="ts-sub">${esc(formatSummaryShort(localSummary))}</span>
        </button>`;
    }

    el.innerHTML = `
      <div class="title-card">
        <h1>${esc(t('title'))}</h1>
        <div class="sub">${esc(t('subtitle'))}</div>
        <div class="col">
          <div class="title-primary">
            ${continueBlock}
            <button type="button" class="btn ${hasAnyContinue ? '' : 'pink'}" id="tNew">${esc(t('new_game'))}</button>
          </div>
          <div class="title-sep" aria-hidden="true"></div>
          <div class="title-sec-row">
            <button type="button" class="btn mint" id="tSaveMgr">${esc(t('save_mgr.btn'))}</button>
            <button type="button" class="btn sky" id="tImport">${esc(t('import'))}</button>
          </div>
          ${cloud.available ? (cloud.user
            ? `<button type="button" class="btn" id="tAcct">${esc(t('p34.acct_as', { u: cloud.user }))}</button>`
            : `<div class="title-sec-row"><button type="button" class="btn" id="tLogin">${esc(t('p34.acct_login'))}</button><button type="button" class="btn sky" id="tReg">${esc(t('p34.acct_new'))}</button></div>`) : ''}
          <div class="title-lang-row">
            <button type="button" class="btn small ${L === 'th' ? 'pink' : ''}" data-l="th">ไทย</button>
            <button type="button" class="btn small ${L === 'en' ? 'pink' : ''}" data-l="en">English</button>
          </div>
        </div>
        <div class="title-foot"><span id="tVer" role="button" tabindex="0">${APP_VERSION}</span>${this.host.isDevSave() ? ' (DEV)' : ''}<span class="tf-help">${this.host.isTouch() ? esc(t('help_touch')) : formatHelp(t('help'))}</span></div>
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
      if (this.host.onContinueLocal) void this.host.onContinueLocal();
      else void this.host.onContinueFromTitle();
    });
    el.querySelector('#tContinueCloud')?.addEventListener('click', () => {
      if (this.host.onContinueCloud) void this.host.onContinueCloud();
      else void this.host.onContinueFromTitle();
    });

    el.querySelector('#tSaveMgr')?.addEventListener('click', () => {
      void this.host.openSaveManager?.(true);
    });

    el.querySelector('#tAcct')?.addEventListener('click', () => this.host.openAccount());
    el.querySelector('#tLogin')?.addEventListener('click', () => this.host.openAccount('login'));
    el.querySelector('#tReg')?.addEventListener('click', () => this.host.openAccount('register'));

    el.querySelector('#tNew')?.addEventListener('click', () => {
      this.host.unlockAudio();
      if (cloud.user && this.host.openNewGameTarget) {
        void this.host.openNewGameTarget(target => {
          this.charSelect('f', target);
        });
        return;
      }
      if (!localSummary) {
        this.charSelect('f', 'local');
        return;
      }
      const p = this.ui.modal({
        title: t('new_game'),
        hideMoney: true,
        body: `<p class="note">${esc(t('save_mgr.new_replace_warn', { summary: formatSummaryShort(localSummary) }))}</p>`,
        foot: `<button type="button" class="btn small" data-cancel>${esc(getLang() === 'th' ? 'ยกเลิก' : 'Cancel')}</button><button type="button" class="btn pink" data-ok>${esc(t('new_game'))}</button>`,
      });
      p?.querySelector('[data-cancel]')?.addEventListener('click', () => this.ui.closeModal());
      p?.querySelector('[data-ok]')?.addEventListener('click', () => {
        this.ui.closeModal();
        this.charSelect('f', 'local');
      });
    });

    el.querySelector('#tImport')?.addEventListener('click', () => {
      if (cloud.user && this.host.openSaveManager) {
        void this.host.openSaveManager(false);
        return;
      }
      this.host.onImport(st => {
        this.host.onResume(st);
      });
    });
  }

  refreshIfVisible(): void {
    if (this.ui.isTitleVisible()) void this.show();
  }

  charSelect(initialGender: 'f' | 'm' = 'f', target: SaveMode = 'local'): void {
    const el = $('#title');
    if (!el) return;
    this.renderToken++; // cancel any pending async title refresh
    let gender: 'f' | 'm' = initialGender;
    const lang = getLang();
    const cloud = this.host.getCloudInfo();
    const effectiveTarget: SaveMode = target === 'cloud' && cloud.user ? 'cloud' : 'local';
    const defF = t('default_name_f') !== 'default_name_f' ? t('default_name_f') : (lang === 'th' ? 'พลอย' : 'Ploy');
    const defM = t('default_name_m') !== 'default_name_m' ? t('default_name_m') : (lang === 'th' ? 'ไนค์' : 'Nice');
    const targetBadge = cloud.user
      ? `<div style="margin-bottom:6px"><span class="tag ${effectiveTarget === 'cloud' ? 'sky' : 'mint'}">${esc(t('save_mgr.target_badge', { mode: t(effectiveTarget === 'cloud' ? 'save_mgr.mode_cloud' : 'save_mgr.mode_local') }))}</span></div>`
      : '';
    el.innerHTML = `
      <div class="title-card">
        <h1>${esc(t('new_game'))}</h1>
        ${targetBadge}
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
        this.charSelect(gender, effectiveTarget);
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
      this.host.onStartNew({ name, gender, lang, target: effectiveTarget });
    });
  }
}
