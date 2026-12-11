import { TestBed } from '@angular/core/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import ru from '../../public/i18n/ru.json';

export const RU = ru;

export function provideTestTranslations() {
  return provideTranslateService();
}

export function seedRussianTranslations(): void {
  const translate = TestBed.inject(TranslateService);
  translate.setTranslation('ru', ru);
  translate.use('ru');
}
