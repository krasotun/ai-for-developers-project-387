import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Home } from './home';
import {
  provideTestTranslations,
  RU,
  seedRussianTranslations,
} from '../../../testing/i18n-testing';
import '../../../testing/setup';

describe('Home (smoke)', () => {
  it('renders the hero with a call to action and the features card', async () => {
    await TestBed.configureTestingModule({
      imports: [Home],
      providers: [provideRouter([]), provideTestTranslations()],
    }).compileComponents();

    const fixture = TestBed.createComponent(Home);
    seedRussianTranslations();
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain(RU.home.title);
    expect(compiled.querySelector('.lead')?.textContent).toContain(RU.home.lead);
    expect(compiled.querySelector('h2')?.textContent).toContain(RU.home.featuresTitle);

    const cta = compiled.querySelector<HTMLAnchorElement>('.hero-intro a[href="/booking"]');
    expect(cta?.textContent).toContain(RU.home.cta);
  });

  it('links to the admin area from the features card', async () => {
    await TestBed.configureTestingModule({
      imports: [Home],
      providers: [provideRouter([]), provideTestTranslations()],
    }).compileComponents();

    const fixture = TestBed.createComponent(Home);
    seedRussianTranslations();
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    const card = compiled.querySelector('.features-card');
    expect(card).not.toBeNull();

    const list = card?.querySelector('.features-list');
    expect(list).not.toBeNull();
    expect(card?.querySelectorAll('.features-list li')).toHaveLength(3);

    const adminLinks = card?.querySelectorAll<HTMLAnchorElement>('a[href="/admin"]');
    expect(adminLinks).toHaveLength(1);
    const adminLink = adminLinks?.[0];
    expect(adminLink).not.toBeNull();
    expect(adminLink?.getAttribute('href')).toBe('/admin');
    expect(adminLink?.textContent).toContain(RU.home.adminLink);
    expect(list?.contains(adminLink ?? null)).toBe(false);
    if (list && adminLink) {
      expect(
        list.compareDocumentPosition(adminLink) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }

    const cta = card?.querySelector<HTMLAnchorElement>('a[href="/booking"]');
    expect(cta).toBeNull();
    const mainCta = compiled.querySelector<HTMLAnchorElement>('.hero-intro a[href="/booking"]');
    expect(mainCta?.textContent).toContain(RU.home.cta);
  });
});
