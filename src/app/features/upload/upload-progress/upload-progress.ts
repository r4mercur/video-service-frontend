import { Component, computed, input, output } from '@angular/core';
import { FileSizePipe } from '@shared/pipes/file-size';
import { etaSeconds } from '../upload-progress-math';

/** `importing`: a URL import's download on the server (backend CLAUDE.md §9.9). */
export type UploadStep = 'transferring' | 'importing' | 'processing' | 'published' | 'failed';

interface StepView {
  readonly title: string;
  readonly note: string;
  readonly state: 'done' | 'active' | 'pending' | 'failed';
}

@Component({
  selector: 'app-upload-progress',
  imports: [FileSizePipe],
  templateUrl: './upload-progress.html',
  styleUrl: './upload-progress.scss',
})
export class UploadProgress {
  readonly fileName = input.required<string>();
  readonly totalBytes = input.required<number>();
  readonly loadedBytes = input.required<number>();
  readonly speedBytesPerSecond = input(0);
  readonly paused = input(false);
  readonly step = input.required<UploadStep>();
  readonly errorMessage = input<string | null>(null);
  readonly thumbnailWarning = input<string | null>(null);

  /**
   * Percentage from the transcode worker (a pixel-count-weighted estimate across the pipeline
   * stages, not a byte counter) — hence no MB display during "processing", just the bar.
   */
  readonly processingPercent = input<number | null>(null);
  readonly currentStep = input<string | null>(null);

  /**
   * `link`: the bytes come from a URL import on the server, not from this browser — no speed,
   * no pause/cancel, and the first step reads "Downloaded" instead of "File transferred".
   */
  readonly source = input<'file' | 'link'>('file');

  readonly pauseToggle = output<void>();
  readonly cancelRequested = output<void>();

  /** Progress reported by the server (import download or transcode), not a local byte count. */
  protected readonly isProcessing = computed(
    () => this.step() === 'processing' || this.step() === 'importing',
  );
  protected readonly isImport = computed(() => this.source() === 'link');

  protected readonly heading = computed(() => {
    switch (this.step()) {
      case 'transferring':
        return 'Uploading 1 video';
      case 'importing':
        return $localize`Importing 1 video`;
      default:
        return this.fileName();
    }
  });

  protected readonly barLabel = computed(() => {
    switch (this.step()) {
      case 'transferring':
        return 'Uploading';
      case 'importing':
        return $localize`Importing`;
      default:
        return this.step();
    }
  });

  protected readonly footerNote = computed(() =>
    this.step() === 'importing'
      ? (this.currentStep() ?? $localize`Downloading from the link…`)
      : (this.currentStep() ?? 'Converting your video…'),
  );

  protected readonly percent = computed(() => {
    if (this.isProcessing()) {
      return Math.min(100, Math.max(0, this.processingPercent() ?? 0));
    }
    return this.totalBytes() > 0
      ? Math.min(100, Math.round((this.loadedBytes() / this.totalBytes()) * 100))
      : 0;
  });

  protected readonly remainingSeconds = computed(() => {
    const remaining = this.totalBytes() - this.loadedBytes();
    return etaSeconds(remaining, this.speedBytesPerSecond());
  });

  protected readonly etaLabel = computed(() => {
    const seconds = this.remainingSeconds();
    if (this.paused() || seconds === null) {
      return null;
    }
    const minutes = Math.ceil(seconds / 60);
    return minutes <= 1 ? 'less than a minute left' : `about ${minutes} minutes left`;
  });

  protected readonly steps = computed<StepView[]>(() => {
    const current = this.step();
    const firstStepRunning = current === 'transferring' || current === 'importing';
    return [
      this.isImport()
        ? {
            title: $localize`Downloaded from the link`,
            note: current === 'importing' ? `${this.percent()}% — in progress` : $localize`Done`,
            state: current === 'importing' ? 'active' : 'done',
          }
        : {
            title: 'File transferred',
            note: current === 'transferring' ? `${this.percent()}% — in progress` : 'Done',
            state: current === 'transferring' ? 'active' : 'done',
          },
      {
        title: 'Processing',
        note: firstStepRunning
          ? this.isImport()
            ? $localize`Waiting for the download`
            : 'Waiting for the transfer'
          : current === 'processing'
            ? (this.currentStep() ?? 'Converting your video')
            : current === 'failed'
              ? 'Failed'
              : 'Done',
        state:
          current === 'processing'
            ? 'active'
            : current === 'published'
              ? 'done'
              : current === 'failed'
                ? 'failed'
                : 'pending',
      },
      {
        title: 'Published',
        note:
          current === 'published'
            ? 'Live now'
            : current === 'failed'
              ? 'Not reached'
              : 'Waiting for processing',
        state: current === 'published' ? 'done' : current === 'failed' ? 'failed' : 'pending',
      },
    ];
  });
}
