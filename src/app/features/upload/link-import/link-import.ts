import { httpResource } from '@angular/common/http';
import { Component, computed, output, signal } from '@angular/core';
import { form, FormField, required, schema, validate } from '@angular/forms/signals';
import { Button } from '@shared/button/button';
import { DurationPipe } from '@shared/pipes/duration';
import { FileSizePipe } from '@shared/pipes/file-size';
import {
  ConfirmedImport,
  IMPORT_PREVIEW_URL,
  ImportPreviewResponse,
  describeImportError,
} from '../import-api';
import { isImportableLink } from '../link-url';

interface LinkValue {
  url: string;
}

const linkSchema = schema<LinkValue>((path) => {
  required(path.url, { message: $localize`Paste the link to a video.` });
  validate(path.url, ({ value }) =>
    !value().trim() || isImportableLink(value())
      ? null
      : { kind: 'link', message: $localize`Enter a complete http(s) link, e.g. https://…` },
  );
});

/**
 * The "From a link" source of the upload page (admins only, backend CLAUDE.md §9.9): paste a
 * link, let the backend check it (`GET /api/admin/imports/preview`, which runs yt-dlp's
 * metadata lookup), then confirm. The preview deliberately shows no thumbnail — it would be
 * loaded from the third-party site, handing the admin's IP to it and needing a CSP exception.
 */
@Component({
  selector: 'app-link-import',
  imports: [FormField, Button, DurationPipe, FileSizePipe],
  templateUrl: './link-import.html',
  styleUrl: './link-import.scss',
})
export class LinkImport {
  readonly confirmed = output<ConfirmedImport>();

  protected readonly linkValue = signal<LinkValue>({ url: '' });
  protected readonly linkForm = form(this.linkValue, linkSchema);

  /** The link the preview belongs to — set on "Check link", not on every keystroke. */
  protected readonly checkedUrl = signal<string | null>(null);

  protected readonly preview = httpResource<ImportPreviewResponse>(() => {
    const url = this.checkedUrl();
    return url ? { url: IMPORT_PREVIEW_URL, params: { url } } : undefined;
  });

  // value() throws while the resource is in its error state, hence the hasValue() guard.
  protected readonly previewValue = computed(() =>
    this.preview.hasValue() ? this.preview.value() : undefined,
  );
  protected readonly previewError = computed(() => {
    const error = this.preview.error();
    return error ? describeImportError(error) : null;
  });

  /** Edited after the check — the preview no longer describes what would be imported. */
  protected readonly stale = computed(() => {
    const checked = this.checkedUrl();
    return checked !== null && this.linkValue().url.trim() !== checked;
  });

  protected onCheck(event: SubmitEvent): void {
    event.preventDefault();
    this.linkForm().markAsTouched();
    if (!this.linkForm().valid() || this.preview.isLoading()) {
      return;
    }
    const url = this.linkValue().url.trim();
    if (url === this.checkedUrl()) {
      // Same link again, typically after a transient failure — ask the backend once more.
      this.preview.reload();
      return;
    }
    this.checkedUrl.set(url);
  }

  protected onContinue(): void {
    const url = this.checkedUrl();
    const preview = this.previewValue();
    if (!url || !preview || this.stale()) {
      return;
    }
    this.confirmed.emit({ url, preview });
  }
}
