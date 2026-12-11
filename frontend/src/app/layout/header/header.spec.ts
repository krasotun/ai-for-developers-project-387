import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Header } from './header';
import {
  provideTestTranslations,
  RU,
  seedRussianTranslations,
} from '../../../testing/i18n-testing';
import '../../../testing/setup';

describe('Header (smoke)', () => {
  it('renders the brand and navigation links', async () => {
    await TestBed.configureTestingModule({
      imports: [Header],
      providers: [provideRouter([]), provideTestTranslations()],
    }).compileComponents();

    const fixture = TestBed.createComponent(Header);
    seedRussianTranslations();
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('a.brand')?.textContent).toContain('Calendar');
    expect(compiled.querySelector('a[href="/booking"]')?.textContent).toContain(RU.header.booking);
    expect(compiled.querySelector('a[href="/admin"]')?.textContent).toContain(RU.header.admin);
  });
});
