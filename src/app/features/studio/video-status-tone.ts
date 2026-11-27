/** `IMPORTING`: an admin URL import is downloading the source (backend CLAUDE.md §9.9). */
export type VideoLifecycleStatus =
  'UPLOADING' | 'IMPORTING' | 'PROCESSING' | 'READY' | 'FAILED' | 'BLOCKED' | 'DELETING';

export function videoStatusTone(
  status: VideoLifecycleStatus | undefined,
): 'accent' | 'danger' | 'success' | 'neutral' {
  switch (status) {
    case 'READY':
      return 'success';
    case 'FAILED':
    case 'BLOCKED':
      return 'danger';
    default:
      return 'neutral';
  }
}
