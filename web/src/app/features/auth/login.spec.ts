import { Login } from './login';

const styles = (): string =>
  (Login as unknown as { ɵcmp: { styles: string[] } }).ɵcmp.styles
    .join('\n')
    .replace(/\[_ngcontent-[^\]]*\]/g, '');

describe('Login', () => {
  // QA C-11: at 390px the card filled the screen and its rounded corners were cut. Its width is capped at the screen
  // minus its margins, but the card's own 32px side padding was added on top of that cap, so it was wider than the
  // screen. Border-box makes the cap include the padding.
  it('sizes the card inside the screen, padding included', () => {
    const css = styles();
    expect(css).toContain('box-sizing: border-box');
    expect(css).toMatch(/\.login-card\s*\{/);
  });
});
