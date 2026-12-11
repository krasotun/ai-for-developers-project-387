import type { HttpResponse } from '@angular/common/http';
import { DOCUMENT, effect, inject, type ResourceRef } from '@angular/core';

interface CalendarSnapshot<T> {
  data: T;
  refreshAt: number | null;
}

export function calendarSnapshot<T>(response: HttpResponse<T> & { body: T }): CalendarSnapshot<T> {
  const header = response.headers.get('Calendar-Refresh-After');
  return {
    data: response.body,
    refreshAt: header === null ? null : performance.now() + Number(header),
  };
}

export function refreshCalendar<T>(
  resource: ResourceRef<CalendarSnapshot<T> | undefined>,
  canRefresh = () => true,
): void {
  const document = inject(DOCUMENT);

  effect((onCleanup) => {
    if (!canRefresh() || resource.isLoading() || !resource.hasValue()) {
      return;
    }

    const { refreshAt } = resource.value();
    if (refreshAt !== null && Number.isFinite(refreshAt)) {
      const timeout = setTimeout(
        () => {
          if (canRefresh()) {
            resource.reload();
          }
        },
        Math.max(0, Math.ceil(refreshAt - performance.now())),
      );
      onCleanup(() => clearTimeout(timeout));
    }
  });

  effect((onCleanup) => {
    const refreshOnReturn = () => {
      if (canRefresh() && document.visibilityState === 'visible') {
        resource.reload();
      }
    };
    document.addEventListener('visibilitychange', refreshOnReturn);
    document.defaultView?.addEventListener('pageshow', refreshOnReturn);
    onCleanup(() => {
      document.removeEventListener('visibilitychange', refreshOnReturn);
      document.defaultView?.removeEventListener('pageshow', refreshOnReturn);
    });
  });
}
