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

    const cta = compiled.querySelector<HTMLAnchorElement>('a[href="/booking"]');
    expect(cta?.textContent).toContain(RU.home.cta);
  });
});
