import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';

import { ClinicReportState } from '../../core/api/models';

/** What the dialog is about: the report being moved, and the state it is being moved to. */
export interface ReportStatusData {
  clinic: string;
  reasonKey: string;
  status: ClinicReportState;
}

/** The move the console chose, with the note it wants to keep on the report. */
export interface ReportStatusResult {
  status: ClinicReportState;
  note: string | null;
}

/**
 * Moving a report to another state. The note is the console's own: it stays on the report for the next admin who opens it
 * and never travels to the clinic, which is why it is optional here and not a message to anyone.
 */
@Component({
  selector: 'app-report-status-dialog',
  imports: [FormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, TranslatePipe],
  template: `
    <h2 mat-dialog-title>{{ titleKey() | translate }}</h2>
    <mat-dialog-content>
      <p class="report">{{ data.clinic }} · {{ data.reasonKey | translate }}</p>
      <mat-form-field appearance="outline" class="note">
        <mat-label>{{ 'reports.internalNote' | translate }}</mat-label>
        <textarea
          matInput
          rows="3"
          maxlength="1000"
          [ngModel]="note()"
          (ngModelChange)="note.set($event)"
          [name]="'note'"
          cdkFocusInitial
        ></textarea>
        <mat-hint>{{ 'reports.internalNoteHint' | translate }}</mat-hint>
      </mat-form-field>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" [mat-dialog-close]="null">{{ 'common.cancel' | translate }}</button>
      <button mat-flat-button type="button" (click)="confirm()">
        {{ 'reports.saveStatus' | translate }}
      </button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      .report {
        margin: 0 0 12px;
        font-weight: 500;
      }
      .note {
        width: 100%;
      }
    `,
  ],
})
export class ReportStatusDialog {
  protected readonly data = inject<ReportStatusData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<ReportStatusDialog, ReportStatusResult | null>);

  protected readonly note = signal('');

  protected titleKey(): string {
    return this.data.status === 'Closed'
      ? 'reports.closeTitle'
      : this.data.status === 'Reviewed'
        ? 'reports.reviewTitle'
        : 'reports.reopenTitle';
  }

  protected confirm(): void {
    const note = this.note().trim();
    // An empty note is a real answer: the state is the point, and most moves need no words.
    this.ref.close({ status: this.data.status, note: note.length > 0 ? note : null });
  }
}
