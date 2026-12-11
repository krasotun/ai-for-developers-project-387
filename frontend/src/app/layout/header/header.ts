import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { MenuItem } from 'primeng/api';
import { Menubar } from 'primeng/menubar';
import { map, startWith } from 'rxjs';

@Component({
  selector: 'app-header',
  imports: [Menubar, RouterLink],
  templateUrl: './header.html',
  styleUrl: './header.scss',
})
export class Header {
  private readonly translate = inject(TranslateService);

  protected readonly menuItems = toSignal(
    this.translate.onLangChange.pipe(
      startWith(null),
      map((): MenuItem[] => [
        { label: this.translate.instant('header.booking'), routerLink: '/booking' },
        { label: this.translate.instant('header.admin'), routerLink: '/admin' },
      ]),
    ),
    { initialValue: [] },
  );
}
