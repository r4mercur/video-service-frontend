import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { errorInterceptor } from '@core/http/error';
import { ConfirmedImport, IMPORT_PREVIEW_URL, ImportPreviewResponse } from '../import-api';
import { LinkImport } from './link-import';

const LINK = 'https://video.example/watch?v=abc';

const PREVIEW: ImportPreviewResponse = {
  title: 'Fixture clip',
  uploader: 'Fixture uploader',
  siteName: 'video.example',
  durationSeconds: 125,
  estimatedSizeBytes: 42_000_000,
  height: 1080,
};

/** Settles pending signal effects/renders once no HTTP request is left unflushed. */
async function settle(fixture: ComponentFixture<LinkImport>): Promise<void> {
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

function element<T extends HTMLElement>(
  fixture: ComponentFixture<LinkImport>,
  selector: string,
): T {
  return fixture.nativeElement.querySelector(selector) as T;
}

function typeLink(fixture: ComponentFixture<LinkImport>, value: string): void {
  const input = element<HTMLInputElement>(fixture, '#import-link');
  input.value = value;
  input.dispatchEvent(new Event('input'));
  fixture.detectChanges();
}

function submit(fixture: ComponentFixture<LinkImport>): void {
  element<HTMLFormElement>(fixture, 'form').dispatchEvent(
    new Event('submit', { cancelable: true }),
  );
  fixture.detectChanges();
}

function buttonWithText(fixture: ComponentFixture<LinkImport>, text: string): HTMLButtonElement {
  const buttons = Array.from(
    fixture.nativeElement.querySelectorAll('button'),
  ) as HTMLButtonElement[];
  return buttons.find((button) => button.textContent?.trim() === text) as HTMLButtonElement;
}

describe('LinkImport', () => {
  let fixture: ComponentFixture<LinkImport>;
  let http: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [LinkImport],
      // The real error interceptor, so errors arrive as in the app: as the ProblemDetail itself.
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    fixture = TestBed.createComponent(LinkImport);
    http = TestBed.inject(HttpTestingController);
    await settle(fixture);
  });

  afterEach(() => http.verify());

  it('does not ask the backend about text that is not a link', async () => {
    typeLink(fixture, 'youtube.com/watch?v=abc');
    submit(fixture);
    await settle(fixture);

    http.expectNone(() => true);
    expect(element(fixture, '.link-import__error').textContent).toContain('complete http(s) link');
  });

  it('shows the preview and emits the checked link on continue', async () => {
    const emitted: ConfirmedImport[] = [];
    fixture.componentInstance.confirmed.subscribe((value) => emitted.push(value));

    typeLink(fixture, `  ${LINK}  `);
    submit(fixture);
    TestBed.tick();

    const request = http.expectOne((req) => req.url === IMPORT_PREVIEW_URL);
    expect(request.request.params.get('url')).toBe(LINK);
    request.flush(PREVIEW);
    await settle(fixture);

    const preview = element(fixture, '.link-import__preview');
    expect(preview.textContent).toContain('Fixture clip');
    expect(preview.textContent).toContain('video.example');
    expect(preview.textContent).toContain('2:05');
    expect(preview.textContent).toContain('1080p');

    buttonWithText(fixture, 'Continue').click();

    expect(emitted).toEqual([{ url: LINK, preview: PREVIEW }]);
  });

  it("shows the backend's own message when the link can't be imported", async () => {
    typeLink(fixture, LINK);
    submit(fixture);
    TestBed.tick();

    http
      .expectOne((req) => req.url === IMPORT_PREVIEW_URL)
      .flush(
        {
          title: 'Unprocessable Content',
          status: 422,
          detail: 'This link is a playlist or channel - paste the link of a single video.',
          reason: 'PLAYLIST',
        },
        {
          status: 422,
          statusText: 'Unprocessable Content',
          headers: { 'Content-Type': 'application/problem+json' },
        },
      );
    await settle(fixture);

    expect(element(fixture, '[role="alert"]').textContent).toContain('playlist or channel');
    expect(element(fixture, '.link-import__preview')).toBeNull();
  });

  it('says so when importing is switched off', async () => {
    typeLink(fixture, LINK);
    submit(fixture);
    TestBed.tick();

    http
      .expectOne((req) => req.url === IMPORT_PREVIEW_URL)
      .flush(
        { title: 'Service Unavailable', status: 503, detail: 'URL import is currently disabled.' },
        { status: 503, statusText: 'Service Unavailable' },
      );
    await settle(fixture);

    expect(element(fixture, '[role="alert"]').textContent).toContain('switched off');
  });

  /** The preview must always describe exactly the link that would be imported. */
  it('blocks continue once the link is edited after the check', async () => {
    const emitted: ConfirmedImport[] = [];
    fixture.componentInstance.confirmed.subscribe((value) => emitted.push(value));

    typeLink(fixture, LINK);
    submit(fixture);
    TestBed.tick();
    http.expectOne((req) => req.url === IMPORT_PREVIEW_URL).flush(PREVIEW);
    await settle(fixture);

    typeLink(fixture, 'https://video.example/watch?v=other');
    await settle(fixture);

    const continueButton = buttonWithText(fixture, 'Continue');
    expect(continueButton.disabled).toBe(true);
    continueButton.click();
    expect(emitted).toEqual([]);
  });
});
