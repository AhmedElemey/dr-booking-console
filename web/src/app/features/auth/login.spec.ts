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

  // At 390px the subtitle broke between "Dr" and "booking", so the name the platform is called by sat on two lines.
  it('keeps the platform name from breaking across lines', () => {
    expect(styles()).toMatch(/\.product-name\s*\{[^}]*white-space:\s*nowrap/);
  });

  // The login button's focus was a state layer the same purple as the button: nothing to see. The language button
  // beside it showed its focus, so both now carry one ring.
  it('gives the buttons a focus ring that is not only a colour shift', () => {
    const css = styles();
    expect(css).toMatch(/button:focus-visible\s*\{[^}]*outline:\s*3px solid/);
    expect(css).toMatch(/button:focus-visible\s*\{[^}]*outline-offset:\s*2px/);
  });
});
