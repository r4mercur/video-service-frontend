import { TestBed } from '@angular/core/testing';
import { StorageService } from '@core/storage/storage';
import { ImportSessionStore, PendingImport } from './import-session-store';

const NOW = Date.parse('2026-11-27T12:00:00Z');

function makeImport(overrides: Partial<PendingImport> = {}): PendingImport {
  return {
    videoId: 'video-1',
    title: 'Imported clip',
    sourceUrl: 'https://video.example/watch/1',
    startedAt: '2026-11-27T11:00:00Z',
    ...overrides,
  };
}

describe('ImportSessionStore', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({});
    TestBed.inject(ImportSessionStore).clear();
  });

  it('round-trips a pending import', () => {
    const store = TestBed.inject(ImportSessionStore);

    store.save(makeImport());

    expect(store.load(NOW)).toEqual(makeImport());
  });

  it('drops imports older than two days', () => {
    const store = TestBed.inject(ImportSessionStore);
    store.save(makeImport({ startedAt: '2026-11-24T11:00:00Z' }));

    expect(store.load(NOW)).toBeNull();
    expect(TestBed.inject(StorageService).getItem('pending-import')).toBeNull();
  });

  it('drops unreadable entries instead of throwing', () => {
    const store = TestBed.inject(ImportSessionStore);
    TestBed.inject(StorageService).setItem('pending-import', '{not json');

    expect(store.load(NOW)).toBeNull();
    expect(TestBed.inject(StorageService).getItem('pending-import')).toBeNull();
  });

  it('is empty after clear()', () => {
    const store = TestBed.inject(ImportSessionStore);
    store.save(makeImport());

    store.clear();

    expect(store.load(NOW)).toBeNull();
  });
});
