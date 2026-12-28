import { TestBed } from '@angular/core/testing';

import { provideTestApi, provideTestTranslations } from '../../../testing/test-providers';
import { Shell } from './shell';

// The component's styles as the browser gets them, with Angular's scoping attribute taken back out.
const styles = (): string =>
  (Shell as unknown as { ɵcmp: { styles: string[] } }).ɵcmp.styles
    .join('\n')
    .replace(/\[_ngcontent-[^\]]*\]/g, '');

describe('Shell', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [...provideTestApi(), ...provideTestTranslations('en')],
    });
  });

  // QA C-04: at 390px the bar was wider than the screen, the brand broke in two and the navigation was cut at the
  // edge, with Security off screen entirely. The bar now fits a phone by dropping what it can and scrolling the
  // navigation alone.
  it('fits a phone: one line, navigation scrolling on its own, labels kept for screen readers', async () => {
    const fixture = TestBed.createComponent(Shell);
    fixture.detectChanges();
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    // Each navigation link keeps a label element the small viewport can hide without losing the accessible name.
    const links = el.querySelectorAll('.shell-nav a');
    // Clinics, home offers, the platform's numbers, patient reports, platform settlement, platform coupons,
    // verifications, clinic requests, places, admins, security: every one keeps its label.
    expect(links.length).toBe(11);
    for (const link of Array.from(links)) {
      expect(link.querySelector('.shell-nav-label')?.textContent?.trim()).toBeTruthy();
    }

    const css = styles();
    expect(css).toContain('@media (max-width: 760px)');
    // The navigation is the only part that scrolls, and it is allowed to shrink.
    expect(css).toContain('overflow-x: auto');
    expect(css).toContain('min-inline-size: 0');
    // The labels are hidden by clipping, not by removing them from the page.
    expect(css).toContain('clip-path: inset(50%)');
    // The brand's second line goes, so the name fits beside the logo.
    expect(css).toContain('display: none');
  });

  // B21: the stats item in the menu showed the raw key `shell.stats` because the key was missing from both files.
  it('shows the menu labels translated, never a raw key', async () => {
    const fixture = TestBed.createComponent(Shell);
    fixture.detectChanges();
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    const labels = Array.from(el.querySelectorAll('.shell-nav-label')).map((label) =>
      label.textContent?.trim(),
    );
    expect(labels).toContain('Stats');
    for (const label of labels) expect(label).not.toContain('shell.');
  });
});
