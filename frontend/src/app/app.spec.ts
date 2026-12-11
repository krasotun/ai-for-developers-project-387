import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { provideTestTranslations, seedRussianTranslations } from '../testing/i18n-testing';
import '../testing/setup';

describe('App (smoke)', () => {
  it('renders the header and the main content area', async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), provideTestTranslations()],
    }).compileComponents();

    const fixture = TestBed.createComponent(App);
    seedRussianTranslations();
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-header')).not.toBeNull();
    expect(compiled.querySelector('main')).not.toBeNull();
  });
});
