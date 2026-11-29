import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MetadataForm, MetadataFormMode, MetadataFormValue, UploadMetadata } from './metadata-form';

function createFixture(mode: MetadataFormMode, initialTitle = ''): ComponentFixture<MetadataForm> {
  TestBed.configureTestingModule({
    imports: [MetadataForm],
    // CategorySelect loads /api/categories; the request is simply left unanswered here.
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(MetadataForm);
  fixture.componentRef.setInput('fileName', 'Fixture clip');
  fixture.componentRef.setInput('mode', mode);
  fixture.componentRef.setInput('initialTitle', initialTitle);
  fixture.detectChanges();
  return fixture;
}

/** The genre picker is its own component; for these tests the value is set directly. */
function fillRequiredFields(fixture: ComponentFixture<MetadataForm>): void {
  const formValue = (
    fixture.componentInstance as unknown as { formValue: WritableSignal<MetadataFormValue> }
  ).formValue;
  formValue.update((value) => ({ ...value, title: value.title || 'A title', categoryId: 3 }));
  fixture.detectChanges();
}

function submit(fixture: ComponentFixture<MetadataForm>): void {
  (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(
    new Event('submit', { cancelable: true }),
  );
  fixture.detectChanges();
}

describe('MetadataForm', () => {
  it('asks no rights question for a regular upload', () => {
    const fixture = createFixture('upload');
    const emitted: UploadMetadata[] = [];
    fixture.componentInstance.submitted.subscribe((value) => emitted.push(value));

    expect(fixture.nativeElement.querySelector('input[type="checkbox"]')).toBeNull();
    fillRequiredFields(fixture);
    submit(fixture);

    expect(emitted).toHaveLength(1);
    expect(emitted[0].rightsConfirmed).toBeUndefined();
  });

  it('prefills the title from the import preview', () => {
    const fixture = createFixture('import', 'Title the preview found');

    const title = fixture.nativeElement.querySelector('#upload-title') as HTMLInputElement;
    expect(title.value).toBe('Title the preview found');
  });

  it('refuses to start an import until the rights are confirmed', () => {
    const fixture = createFixture('import', 'Imported clip');
    const emitted: UploadMetadata[] = [];
    fixture.componentInstance.submitted.subscribe((value) => emitted.push(value));
    fillRequiredFields(fixture);

    submit(fixture);

    expect(emitted).toEqual([]);
    expect(fixture.nativeElement.textContent).toContain('Confirm the rights to import this video.');

    const checkbox = fixture.nativeElement.querySelector(
      'input[type="checkbox"]',
    ) as HTMLInputElement;
    checkbox.click();
    fixture.detectChanges();
    submit(fixture);

    expect(emitted).toHaveLength(1);
    expect(emitted[0]).toMatchObject({
      title: 'Imported clip',
      categoryId: 3,
      rightsConfirmed: true,
    });
    expect(fixture.nativeElement.textContent).not.toContain(
      'Confirm the rights to import this video.',
    );
  });
});
