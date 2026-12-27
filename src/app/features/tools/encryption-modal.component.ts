import {Component, HostListener, inject, OnInit, signal} from '@angular/core';
import {invoke} from '@tauri-apps/api/core';
import {LucideLock, LucideUnlock} from '@lucide/angular';
import {LangService} from '../../core/lang.service';
import {ToastService} from '../../core/toast.service';
import {UiService} from '../../core/ui.service';
import {HelpBtnComponent} from '../../shared/help-btn.component';

@Component({
    selector: 'app-encryption-modal',
    standalone: true,
    imports: [LucideLock, LucideUnlock, HelpBtnComponent],
    template: `
    <div class="modal-overlay" (click)="close()">
      <div class="modal modal-encryption" (click)="$event.stopPropagation()">
          <h2 style="display: flex; align-items: center; gap: 8px">
              🔐 {{ lang.t('encryption.title') }}
              <app-help-btn section="encryption" />
          </h2>

          <p class="confirm-message" style="margin-bottom: 16px">{{ lang.t('settings.encryptBackupsDesc') }}</p>

        @if (hasPassword()) {
          <p class="confirm-message" style="color: var(--success)">
            ✓ {{ lang.t('encryption.sessionActive') }}
          </p>
        }

        <div class="form-group">
          <label>{{ lang.t('encryption.password') }}</label>
          <input class="text-input" type="password"
                 [value]="password()"
                 (input)="password.set($any($event.target).value)"
                 [placeholder]="lang.t('encryption.passwordPlaceholder')" autofocus/>
        </div>
        <div class="form-group">
          <label>{{ lang.t('encryption.confirmPassword') }}</label>
          <input class="text-input" type="password"
                 [value]="confirmPassword()"
                 (input)="confirmPassword.set($any($event.target).value)"/>
        </div>

        <div class="modal-actions">
          @if (hasPassword()) {
            <button class="btn-danger" (click)="clear()">
              <svg lucideUnlock [size]="14"></svg> <span>{{ lang.t('encryption.clearPassword') }}</span>
            </button>
          }
          <span style="flex: 1"></span>
          <button (click)="close()">{{ lang.t('preview.cancel') }}</button>
          <button class="btn-primary" (click)="save()"
                  [disabled]="!password() || !confirmPassword()">
            <svg lucideLock [size]="14"></svg> <span>{{ lang.t('encryption.setPassword') }}</span>
          </button>
        </div>
      </div>
    </div>
  `,
})
export class EncryptionModalComponent implements OnInit {
    lang = inject(LangService);
    hasPassword = signal(false);
    password = signal('');
    confirmPassword = signal('');
    private toast = inject(ToastService);
    private ui = inject(UiService);

    async ngOnInit() {
        try {
            this.hasPassword.set(await invoke<boolean>('has_session_password'));
        } catch {
        }
    }

    @HostListener('document:keydown.escape')
    onEscape() {
        this.close();
    }

    close() {
        this.ui.showEncryption.set(false);
    }

    async save() {
        if (this.password().length < 4) {
            this.toast.warn(this.lang.t('encryption.passwordTooShort'));
            return;
        }
        if (this.password() !== this.confirmPassword()) {
            this.toast.warn(this.lang.t('encryption.passwordMismatch'));
            return;
        }
        try {
            await invoke('set_session_password', {password: this.password()});
            this.hasPassword.set(true);
            this.password.set('');
            this.confirmPassword.set('');
            this.toast.success(this.lang.t('encryption.passwordSet'));
            this.close();
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }

    async clear() {
        try {
            await invoke('clear_session_password');
            this.hasPassword.set(false);
            this.toast.info(this.lang.t('encryption.passwordCleared'));
            this.close();
        } catch (e) {
            this.toast.error(String(e).split('\n')[0]);
        }
    }
}