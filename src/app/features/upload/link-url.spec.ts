import { isImportableLink } from './link-url';

describe('isImportableLink', () => {
  it('accepts http and https links, ignoring surrounding whitespace', () => {
    expect(isImportableLink('https://www.youtube.com/watch?v=abc&list=xyz')).toBe(true);
    expect(isImportableLink('  http://video.example/clip.mp4  ')).toBe(true);
  });

  it('rejects other schemes', () => {
    expect(isImportableLink('ftp://video.example/clip.mp4')).toBe(false);
    expect(isImportableLink('file:///etc/passwd')).toBe(false);
    expect(isImportableLink('javascript:alert(1)')).toBe(false);
  });

  it('rejects text that is not a URL', () => {
    expect(isImportableLink('')).toBe(false);
    expect(isImportableLink('   ')).toBe(false);
    expect(isImportableLink('youtube.com/watch?v=abc')).toBe(false);
    expect(isImportableLink('not a link')).toBe(false);
  });

  it('rejects links longer than the backend accepts', () => {
    expect(isImportableLink(`https://video.example/${'a'.repeat(2048)}`)).toBe(false);
  });
});
