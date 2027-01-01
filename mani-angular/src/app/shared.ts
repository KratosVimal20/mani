import { Component, Pipe, PipeTransform, computed, inject, input, model, output, signal } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { FormsModule } from '@angular/forms';
import { Store } from './core/store';
import { allIcons, ico, searchIcons } from './core/icons';

/** Chart SVG strings are built in code with all text escaped, so they are trusted here. */
@Pipe({ name: 'trust' })
export class TrustPipe implements PipeTransform {
  private s = inject(DomSanitizer);
  transform(v: string): SafeHtml { return this.s.bypassSecurityTrustHtml(v); }
}

/** Dialog frame for forms: title, body (projected), and Delete / Cancel / Save buttons. */
@Component({
  selector: 'app-form-shell',
  template: `<div class="back" (mousedown)="back($event)"><form class="modal" (submit)="submit($event)"><h2>{{ title() }}</h2><ng-content />
    <div class="actions">@if (deletable()) {<button type="button" class="btn danger" style="margin-right:auto" (click)="del()">Delete</button>}<button type="button" class="btn" (click)="store.close()">Cancel</button><button class="btn primary" [class.danger]="danger()">{{ saveLabel() }}</button></div></form></div>`
})
export class FormShell {
  store = inject(Store);
  title = input('');
  saveLabel = input('Save');
  danger = input(false);
  deletable = input(false);
  deleteText = input('Delete this item?');
  save = output<void>();
  remove = output<void>();
  back(e: MouseEvent) { if ((e.target as HTMLElement).classList.contains('back')) this.store.close(); }
  submit(e: Event) { e.preventDefault(); this.save.emit(); }
  async del() { if (await this.store.ask(this.deleteText())) { this.remove.emit(); this.store.close(); } }
}

/** Dialog frame for sheets (menu, alerts, goal detail): a title and content. */
@Component({
  selector: 'app-sheet-shell',
  template: `<div class="back" [class.pop]="pop()" (mousedown)="back($event)"><div class="modal sheet" [class.can-x]="closable() && !pop()"><div class="sheet-top"><h2><ng-content select="[sheet-title]" /></h2>@if (closable() && !pop()) {<button type="button" class="sheet-x" aria-label="Close" (click)="store.close()"><i class="ph-light ph-x"></i></button>}</div><ng-content /></div></div>`
})
export class SheetShell {
  store = inject(Store);
  /** Opens as a small menu under the top-right corner on tablets and desktops. */
  pop = input(false);
  /** Shows a close button that stays in view while the content scrolls. */
  closable = input(true);
  back(e: MouseEvent) { if ((e.target as HTMLElement).classList.contains('back')) this.store.close(); }
}

/** The "are you sure?" box behind store.ask(). */
@Component({
  selector: 'app-question',
  template: `@if (store.question(); as q) {<div class="back ask" (mousedown)="back($event)"><div class="modal" role="alertdialog" aria-modal="true"><p>{{ q.text }}</p>
    <div class="actions"><button type="button" class="btn" (click)="store.answer(false)">Cancel</button><button type="button" class="btn primary danger" (click)="store.answer(true)">{{ q.yes }}</button></div></div></div>}`
})
export class QuestionBox {
  store = inject(Store);
  back(e: MouseEvent) { if ((e.target as HTMLElement).classList.contains('back')) this.store.answer(false); }
}

@Component({
  selector: 'app-color-picker',
  template: `<div class="colors" style="display:flex;flex-wrap:wrap;gap:8px">@for (c of colors(); track c) {<span [class.on]="c === value()" [style.background]="c" (click)="value.set(c)"></span>}</div>`
})
export class ColorPicker {
  colors = input.required<string[]>();
  value = model('');
}

@Component({
  selector: 'app-icon-picker',
  imports: [FormsModule],
  template: `<input type="search" class="isearch" [placeholder]="'Search ' + total + '+ icons (e.g. food, car, gift)…'" autocomplete="off" [ngModel]="q()" (ngModelChange)="q.set($event)" (keydown.enter)="$event.preventDefault()">
    <div class="icons" style="display:flex;flex-wrap:wrap;gap:8px">
      @for (v of shown(); track v) {<span [class.on]="v === value()" [title]="v" (click)="value.set(v)"><i [class]="ico(v)"></i></span>}
      @empty {<div class="sub" style="padding:10px 4px">No icons match “{{ q() }}”.</div>}
    </div>
    <div class="sub" style="font-size:12px;margin-top:6px">{{ note() }}</div>`
})
export class IconPicker {
  readonly MAX = 120;
  ico = ico;
  total = allIcons().length;
  items = input.required<string[]>();
  value = model('');
  q = signal('');
  results = computed(() => searchIcons(this.q()));
  shown = computed(() => { const r = this.results(); return r === null ? this.items() : r.slice(0, this.MAX); });
  note = computed(() => {
    const r = this.results(); if (r === null) return '';
    return r.length > this.MAX ? `Showing ${this.MAX} of ${r.length} — type more to narrow down` : (r.length ? `${r.length} icon${r.length > 1 ? 's' : ''}` : '');
  });
}
