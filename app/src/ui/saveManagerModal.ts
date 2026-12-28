/* Save Manager & Auto-Backup Modal (Phase 5.2.10).
 * Keeps Local and Cloud saves strictly independent with explicit manual copy,
 * 3-slot Auto-Backup restore, and target-aware JSON export/import. */
import type { AutoBackupMeta, BackupReason, SaveMode, SaveSummary } from '../core';
import { isThai, t } from '../i18n';
import { esc } from './dom';
import type { UIManager } from './uiManager';

export interface SaveOverview {
  activeMode: SaveMode;
  playing: boolean;
  cloudAvailable: boolean;
  cloudUser: string | null;
  local: SaveSummary | null;
  cloud: SaveSummary | null;
  cloudSource: 'remote' | 'cache' | 'none' | 'offline';
  cloudUpdatedAt: string | null;
  backups: AutoBackupMeta[];
}

export interface SaveManagerHost {
  getSaveOverview: (refreshCloud?: boolean) => Promise<SaveOverview>;
  copyLocalToCloud: () => Promise<boolean>;
  copyCloudToLocal: () => Promise<boolean>;
  restoreBackup: (backupId: string, target: SaveMode) => Promise<boolean>;
  exportSlot: (target: SaveMode) => Promise<void>;
  importToSlot: (target: SaveMode) => void;
  openAccount?: (mode?: 'login' | 'register') => void;
}

export function formatSummaryShort(s: SaveSummary | null): string {
  if (!s) return t('save_mgr.empty');
  const th = isThai();
  const yd = th ? `ปี ${s.year} วันที่ ${s.date}` : `Y${s.year} D${s.date}`;
  const money = `${s.money.toLocaleString()} ${th ? 'บาท' : 'THB'}`;
  return `${yd} · ${money} · ${s.name}`;
}

export function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return '';
  }
}

function reasonLabel(reason: BackupReason): string {
  return t(`save_mgr.reason_${reason}`);
}

export class SaveManagerModal {
  constructor(private ui: UIManager, private host: SaveManagerHost) {}

  async open(refreshCloud = true): Promise<void> {
    const ov = await this.host.getSaveOverview(refreshCloud);
    this.render(ov);
  }

  private render(ov: SaveOverview): void {
    const th = isThai();
    const localTime = formatTimestamp(ov.local?.savedAt);
    const cloudTime = formatTimestamp(ov.cloudUpdatedAt ?? ov.cloud?.savedAt);
    const cloudLoggedIn = !!ov.cloudUser;
    const activeBadge = ov.playing
      ? `<div class="sm-active-bar">
          <span>${esc(t('save_mgr.mode_label'))}:</span>
          <b class="tag ${ov.activeMode === 'cloud' ? 'sky' : 'mint'}">${esc(t(ov.activeMode === 'cloud' ? 'save_mgr.mode_cloud' : 'save_mgr.mode_local'))}</b>
        </div>`
      : '';

    const cloudStatusSub = !cloudLoggedIn
      ? esc(t('save_mgr.not_logged_in'))
      : ov.cloudSource === 'offline'
        ? esc(t('save_mgr.offline_cache'))
        : ov.cloud
          ? `${esc(formatSummaryShort(ov.cloud))}${cloudTime ? ` · ${esc(cloudTime)}` : ''}`
          : esc(t('save_mgr.empty'));

    const cloudExtra = cloudLoggedIn && ov.cloudSource === 'offline' && ov.cloud
      ? `<div class="sub">${esc(formatSummaryShort(ov.cloud))}${cloudTime ? ` · ${esc(cloudTime)}` : ''}</div>`
      : '';

    const localStatusSub = ov.local
      ? `${esc(formatSummaryShort(ov.local))}${localTime ? ` · ${esc(localTime)}` : ''}`
      : esc(t('save_mgr.empty'));

    const backupsHtml = ov.backups.length
      ? ov.backups
          .map(b => {
            const ts = formatTimestamp(b.createdAt);
            const srcLbl = b.source === 'cloud' ? t('save_mgr.mode_cloud') : t('save_mgr.mode_local');
            return `<div class="sm-bak-row">
              <div class="grow">
                <div class="sm-bak-head">
                  <span class="tag ${b.source === 'cloud' ? 'sky' : 'mint'}">${esc(srcLbl)}</span>
                  <b>${esc(reasonLabel(b.reason))}</b>
                  ${ts ? `<span class="sub">${esc(ts)}</span>` : ''}
                </div>
                <div class="sub">${esc(formatSummaryShort(b.summary))}</div>
              </div>
              <div class="sm-bak-acts">
                <button type="button" class="btn small mint" data-res-local="${esc(b.id)}">${esc(t('save_mgr.restore_local'))}</button>
                ${cloudLoggedIn ? `<button type="button" class="btn small sky" data-res-cloud="${esc(b.id)}">${esc(t('save_mgr.restore_cloud'))}</button>` : ''}
              </div>
            </div>`;
          })
          .join('')
      : `<div class="empty">${esc(t('save_mgr.no_backups'))}</div>`;

    const body = `
      ${activeBadge}
      <p class="note">${esc(t('save_mgr.independent_note'))}</p>
      <div class="sm-sec-head">
        <h3 class="book-h">${esc(t('save_mgr.section_compare'))}</h3>
        ${cloudLoggedIn ? `<button type="button" class="btn small" id="smRefresh">${esc(t('save_mgr.refresh_cloud'))}</button>` : ''}
      </div>
      <div class="sm-grid">
        <div class="sm-card${ov.playing && ov.activeMode === 'local' ? ' active' : ''}">
          <div class="sm-card-title"><b>${esc(t('save_mgr.mode_local'))}</b></div>
          <div class="sub">${localStatusSub}</div>
        </div>
        <div class="sm-card${ov.playing && ov.activeMode === 'cloud' ? ' active' : ''}">
          <div class="sm-card-title"><b>${esc(t('save_mgr.mode_cloud'))}</b>${ov.cloudUser ? ` <span class="sub">@${esc(ov.cloudUser)}</span>` : ''}</div>
          <div class="sub">${cloudStatusSub}</div>
          ${cloudExtra}
        </div>
      </div>
      ${
        cloudLoggedIn
          ? `<div class="btnrow sm-copy-row">
              <button type="button" class="btn small sky" id="smL2C"${ov.local ? '' : ' disabled'}>${esc(t('save_mgr.copy_l2c'))}</button>
              <button type="button" class="btn small mint" id="smC2L"${ov.cloud ? '' : ' disabled'}>${esc(t('save_mgr.copy_c2l'))}</button>
            </div>`
          : ov.cloudAvailable && this.host.openAccount
            ? `<div class="btnrow"><button type="button" class="btn small sky" id="smLogin">${esc(t('p34.acct_login'))}</button></div>`
            : ''
      }
      <h3 class="book-h">${esc(t('save_mgr.section_backups'))}</h3>
      <div class="sm-bak-list">${backupsHtml}</div>
      <h3 class="book-h">${esc(t('save_mgr.section_file'))}</h3>
      <div class="btnrow sm-file-row">
        <button type="button" class="btn small" id="smExpLocal"${ov.local ? '' : ' disabled'}>${esc(t('save_mgr.export_local'))}</button>
        ${cloudLoggedIn ? `<button type="button" class="btn small" id="smExpCloud"${ov.cloud ? '' : ' disabled'}>${esc(t('save_mgr.export_cloud'))}</button>` : ''}
        <button type="button" class="btn small mint" id="smImpLocal">${esc(t('save_mgr.import_local'))}</button>
        ${cloudLoggedIn ? `<button type="button" class="btn small sky" id="smImpCloud">${esc(t('save_mgr.import_cloud'))}</button>` : ''}
      </div>
    `;

    const p = this.ui.modal({
      title: t('save_mgr.title'),
      body,
      wide: true,
      hideMoney: true,
    });
    if (!p) return;

    p.querySelector('#smRefresh')?.addEventListener('click', () => {
      void this.open(true);
    });
    p.querySelector('#smLogin')?.addEventListener('click', () => {
      this.host.openAccount?.('login');
    });
    p.querySelector('#smL2C')?.addEventListener('click', () => {
      if (!ov.local) return;
      this.confirmAction(
        t('save_mgr.confirm_l2c', {
          source: formatSummaryShort(ov.local),
          target: formatSummaryShort(ov.cloud),
        }),
        async () => {
          const ok = await this.host.copyLocalToCloud();
          if (ok) this.ui.toast(t('save_mgr.copied_l2c'), 'good');
          await this.open(true);
        }
      );
    });
    p.querySelector('#smC2L')?.addEventListener('click', () => {
      if (!ov.cloud) return;
      this.confirmAction(
        t('save_mgr.confirm_c2l', {
          source: formatSummaryShort(ov.cloud),
          target: formatSummaryShort(ov.local),
        }),
        async () => {
          const ok = await this.host.copyCloudToLocal();
          if (ok) this.ui.toast(t('save_mgr.copied_c2l'), 'good');
          await this.open(false);
        }
      );
    });

    p.querySelectorAll<HTMLButtonElement>('[data-res-local]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.resLocal ?? '';
        const entry = ov.backups.find(b => b.id === id);
        if (!entry) return;
        this.confirmAction(
          t('save_mgr.confirm_restore', {
            source: formatSummaryShort(entry.summary),
            target: t('save_mgr.mode_local'),
          }),
          async () => {
            const ok = await this.host.restoreBackup(id, 'local');
            if (ok) this.ui.toast(t('save_mgr.restored_local'), 'good');
            await this.open(false);
          }
        );
      });
    });

    p.querySelectorAll<HTMLButtonElement>('[data-res-cloud]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.resCloud ?? '';
        const entry = ov.backups.find(b => b.id === id);
        if (!entry) return;
        this.confirmAction(
          t('save_mgr.confirm_restore', {
            source: formatSummaryShort(entry.summary),
            target: t('save_mgr.mode_cloud'),
          }),
          async () => {
            const ok = await this.host.restoreBackup(id, 'cloud');
            if (ok) this.ui.toast(t('save_mgr.restored_cloud'), 'good');
            await this.open(true);
          }
        );
      });
    });

    p.querySelector('#smExpLocal')?.addEventListener('click', () => {
      void this.host.exportSlot('local');
    });
    p.querySelector('#smExpCloud')?.addEventListener('click', () => {
      void this.host.exportSlot('cloud');
    });
    p.querySelector('#smImpLocal')?.addEventListener('click', () => {
      this.host.importToSlot('local');
    });
    p.querySelector('#smImpCloud')?.addEventListener('click', () => {
      this.host.importToSlot('cloud');
    });

    // Keep cancel label consistent if needed
    void th;
  }

  private confirmAction(message: string, onConfirm: () => Promise<void>): void {
    const th = isThai();
    const cp = this.ui.modal({
      title: t('save_mgr.confirm_title'),
      body: `<p class="note">${esc(message)}</p>`,
      foot: `<button type="button" class="btn small" data-back>${esc(th ? 'ยกเลิก' : 'Cancel')}</button><button type="button" class="btn pink" data-go>${esc(t('save_mgr.confirm_btn'))}</button>`,
      hideMoney: true,
    });
    cp?.querySelector('[data-back]')?.addEventListener('click', () => {
      void this.open(false);
    });
    cp?.querySelector('[data-go]')?.addEventListener('click', () => {
      void onConfirm();
    });
  }

  openNewGameTargetModal(ov: SaveOverview, onPicked: (target: SaveMode) => void): void {
    const th = isThai();
    const localWarn = ov.local
      ? `<div class="sub sm-warn">${esc(t('save_mgr.new_replace_warn', { summary: formatSummaryShort(ov.local) }))}</div>`
      : `<div class="sub">${esc(t('save_mgr.empty'))}</div>`;
    const cloudWarn = ov.cloud
      ? `<div class="sub sm-warn">${esc(t('save_mgr.new_replace_warn', { summary: formatSummaryShort(ov.cloud) }))}</div>`
      : `<div class="sub">${esc(t('save_mgr.empty'))}</div>`;
    const body = `
      <p class="note">${esc(t('save_mgr.new_choose_note'))}</p>
      <div class="sm-grid">
        <div class="sm-card">
          <div class="sm-card-title"><b>${esc(t('save_mgr.mode_local'))}</b></div>
          ${localWarn}
          <button type="button" class="btn small mint" id="ngLocal" style="margin-top:8px;width:100%">${esc(t('save_mgr.new_in_local'))}</button>
        </div>
        <div class="sm-card">
          <div class="sm-card-title"><b>${esc(t('save_mgr.mode_cloud'))}</b></div>
          ${cloudWarn}
          <button type="button" class="btn small sky" id="ngCloud" style="margin-top:8px;width:100%">${esc(t('save_mgr.new_in_cloud'))}</button>
        </div>
      </div>
    `;
    const p = this.ui.modal({
      title: t('save_mgr.new_choose_title'),
      body,
      foot: `<button type="button" class="btn small" data-cancel>${esc(th ? 'ยกเลิก' : 'Cancel')}</button>`,
      hideMoney: true,
      wide: true,
    });
    p?.querySelector('[data-cancel]')?.addEventListener('click', () => this.ui.closeModal());
    p?.querySelector('#ngLocal')?.addEventListener('click', () => {
      this.ui.closeModal();
      onPicked('local');
    });
    p?.querySelector('#ngCloud')?.addEventListener('click', () => {
      this.ui.closeModal();
      onPicked('cloud');
    });
  }
}
