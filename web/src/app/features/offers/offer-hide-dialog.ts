import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';

/** What the dialog asks about: the offer coming off the home screen, as the row names it. */
export interface OfferHideData {
  title: string;
  code: string;
  /** The platform's own offer: its reason is kept for the record, not read by a clinic. */
  platformOffer?: boolean;
}

/**
 * Hiding an offer needs a reason. The clinic made the offer and cannot work out "why not" on its own, so the console says
 * it in a line the clinic reads in its dashboard.
 */
@Component({
  selector: 'app-offer-hide-dialog',
  imports: [FormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, TranslatePipe],
  template: `
    <h2 mat-dialog-title>{{ 'offers.hideReasonTitle' | translate }}</h2>
    <mat-dialog-content>
      <p class="offer">{{ data.title }} <code>{{ data.code }}</code></p>
      <mat-form-field appearance="outline" class="reason">
        <mat-label>{{ 'offers.hideReasonLabel' | translate }}</mat-label>
        <textarea
          matInput
          rows="3"
          maxlength="300"
          [ngModel]="note()"
          (ngModelChange)="note.set($event)"
          [name]="'note'"
          cdkFocusInitial
        ></textarea>
        <mat-hint>{{
          (data.platformOffer ? 'offers.hideReasonHintPlatform' : 'offers.hideReasonHint') | translate
        }}</mat-hint>
      </mat-form-field>
      @if (missing()) {
        <p class="error">{{ 'offers.hideReasonRequired' | translate }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" [mat-dialog-close]="null">{{ 'common.cancel' | translate }}</button>
      <button mat-flat-button type="button" (click)="confirm()">{{ 'offers.hideReasonConfirm' | translate }}</button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      .offer {
        margin: 0 0 12px;
        font-weight: 500;
      }
      .reason {
        width: 100%;
      }
      .error {
        color: var(--mat-sys-error, #b3261e);
        margin: 4px 0 0;
      }
    `,
  ],
})
export class OfferHideDialog {
  protected readonly data = inject<OfferHideData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<OfferHideDialog, string | null>);

  protected readonly note = signal('');
  protected readonly missing = signal(false);

  protected confirm(): void {
    const reason = this.note().trim();
    // An empty reason is not a reason: the dialog stays open rather than sending nothing.
    if (reason.length === 0) {
      this.missing.set(true);
      return;
    }

    this.ref.close(reason);
  }
}
