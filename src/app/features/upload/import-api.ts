import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { components } from '@core/api/schema';
import { isApiProblem } from '@core/http/api-problem';
import { firstValueFrom } from 'rxjs';

export type ImportPreviewResponse = components['schemas']['ImportPreviewResponse'];
export type ImportVideoRequest = components['schemas']['ImportVideoRequest'];
export type ImportVideoResponse = components['schemas']['ImportVideoResponse'];
export type ImportSettingsResponse = components['schemas']['ImportSettingsResponse'];

/** Read endpoints - consumed through `httpResource` by the components that need them. */
export const IMPORT_SETTINGS_URL = '/api/admin/imports/settings';
export const IMPORT_PREVIEW_URL = '/api/admin/imports/preview';

/** Mirrors the backend's `@Size(max = 2048)` on `ImportVideoRequest.sourceUrl`. */
export const MAX_LINK_LENGTH = 2048;

/** A link the admin checked and confirmed, carried from the link step into the metadata step. */
export interface ConfirmedImport {
  url: string;
  preview: ImportPreviewResponse;
}

/**
 * URL import (backend CLAUDE.md §9.9) — admins only, guarded by the backend's
 * `@PreAuthorize`. Only the mutation lives here; preview and settings are plain reads.
 */
@Injectable({ providedIn: 'root' })
export class ImportApi {
  private readonly http = inject(HttpClient);

  /** 202 Accepted: the video exists in `IMPORTING`, the download runs on the server. */
  async start(request: ImportVideoRequest): Promise<string> {
    const response = await firstValueFrom(
      this.http.post<ImportVideoResponse>('/api/admin/imports', request),
    );
    if (!response.videoId) {
      throw new Error(
        $localize`The import could not be started: incomplete response from the server.`,
      );
    }
    return response.videoId;
  }
}

/**
 * The admin-facing message of a failed preview or import. The backend answers with a
 * ProblemDetail whose `detail` is written for the admin (never raw yt-dlp output), so it is
 * shown as it is. `httpResource` usually hands the problem over directly, but a non-Error
 * value may also arrive wrapped in Angular's `ResourceWrappedError` — hence the `cause` check.
 */
export function describeImportError(error: unknown): string {
  const problem = unwrapProblem(error);
  if (problem) {
    if (problem.status === 503) {
      return $localize`Importing from links is currently switched off.`;
    }
    return problem.detail ?? problem.title;
  }
  return $localize`The link could not be checked. Please try again.`;
}

function unwrapProblem(error: unknown) {
  if (isApiProblem(error)) {
    return error;
  }
  // Without errorInterceptor (e.g. a request outside the app's HttpClient setup).
  if (error instanceof HttpErrorResponse && isApiProblem(error.error)) {
    return error.error;
  }
  if (error instanceof Error && isApiProblem(error.cause)) {
    return error.cause;
  }
  return null;
}
