import { Injectable, inject } from '@angular/core';
import { StorageService } from '@core/storage/storage';

/**
 * A URL import whose progress this browser is following. Unlike an upload, nothing has to be
 * resumed client-side — the download runs on the server — so after a reload the page only
 * needs the videoId to pick the status polling up again.
 */
export interface PendingImport {
  videoId: string;
  title: string;
  sourceUrl: string;
  startedAt: string;
}

const STORAGE_KEY = 'pending-import';

/** Older entries are dropped: an import that long ago has finished or failed either way. */
const MAX_AGE_MS = 2 * 24 * 60 * 60 * 1000;

@Injectable({ providedIn: 'root' })
export class ImportSessionStore {
  private readonly storage = inject(StorageService);

  load(now = Date.now()): PendingImport | null {
    const raw = this.storage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }
    try {
      const pending = JSON.parse(raw) as PendingImport;
      const startedAt = Date.parse(pending.startedAt);
      if (!pending.videoId || Number.isNaN(startedAt) || now - startedAt > MAX_AGE_MS) {
        this.clear();
        return null;
      }
      return pending;
    } catch {
      this.clear();
      return null;
    }
  }

  save(pending: PendingImport): void {
    this.storage.setItem(STORAGE_KEY, JSON.stringify(pending));
  }

  clear(): void {
    this.storage.removeItem(STORAGE_KEY);
  }
}
