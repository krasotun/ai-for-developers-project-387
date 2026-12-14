import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('the features card opens the admin area', async ({ page }) => {
  await page.goto('/');
  const card = page.locator('.features-card');
  await expect(card).toBeVisible();
  await expect(card.getByRole('link', { name: 'Открыть админку' })).toHaveAttribute(
    'href',
    '/admin',
  );
  await card.getByRole('link', { name: 'Открыть админку' }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Админка' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Предстоящие записи' })).toBeVisible();
});

test('the card admin link opens the admin area from the keyboard', async ({ page }) => {
  await page.goto('/');
  const link = page.locator('.features-card').getByRole('link', { name: 'Открыть админку' });
  await expect(link).toHaveAttribute('href', '/admin');
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole('region', { name: 'Предстоящие записи' })).toBeVisible();
});

test('the hero call to action opens the booking page', async ({ page }) => {
  await page.goto('/');
  const link = page.locator('main').getByRole('link', { name: 'Записаться' });
  await expect(link).toHaveAttribute('href', '/booking');
  await link.click();
  await expect(page).toHaveURL(/\/booking$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Запись' })).toBeVisible();
});

test('a booking appears in the Moscow schedule and leaves nonoverlapping slots available', async ({
  page: owner,
  context,
}) => {
  const moscowDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Moscow' }).format(
    new Date(),
  );
  const tomorrow = new Date(moscowDate);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const date = tomorrow.toISOString().slice(0, 10);

  await owner.goto('/admin');
  const schedule = owner.getByRole('region', { name: 'Предстоящие записи' });
  await expect(schedule).toContainText('Предстоящих записей нет.');
  await owner.getByLabel('Идентификатор').fill('..');
  await owner.getByLabel('Название').fill('Консультация');
  await owner.getByLabel('Описание').fill('Обсудим вопрос');
  await owner.getByLabel('Длительность (минуты)').fill('45');
  await owner.getByRole('button', { name: 'Создать тип встречи' }).click();
  await expect(owner.getByRole('status')).toContainText('Создан тип встречи «Консультация»');

  const guest = await context.newPage();
  await guest.goto('/booking');
  await guest.getByRole('button', { name: 'Выбрать тип встречи «Консультация»' }).click();
  await guest.getByLabel('Дата').selectOption(date);
  await guest.getByRole('button', { name: '10:00–10:45', exact: true }).click();
  await guest.getByRole('button', { name: 'Подтвердить запись' }).click();
  await expect(
    guest.getByText(`Запись подтверждена: «Консультация», ${date}, 10:00–10:45 по Москве.`),
  ).toBeVisible();

  await owner.reload();
  await expect(schedule.getByRole('listitem')).toHaveText([`Консультация — ${date}, 10:00–10:45`]);
  expect(
    (
      await new AxeBuilder({ page: owner })
        .include('section[aria-labelledby="upcoming-bookings-title"]')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze()
    ).violations,
  ).toEqual([]);

  await guest.reload();
  await guest.getByRole('button', { name: 'Выбрать тип встречи «Консультация»' }).click();
  await guest.getByLabel('Дата').selectOption(date);
  await expect(guest.getByRole('button', { name: '11:00–11:45', exact: true })).toBeVisible();
  await expect(guest.getByRole('button', { name: /^10:(00|30)–/ })).toHaveCount(0);
});
