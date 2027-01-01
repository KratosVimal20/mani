import { Component, inject, signal } from '@angular/core';
import { Store } from './core/store';
import { askLater, askNever, browser, install, installOffer } from './core/install';
import { SheetShell } from './shared';

/** "Use MANI like an app": first the question, then the steps for this phone. Opened with 'how' it goes straight to the steps. */
@Component({
  selector: 'app-install',
  imports: [SheetShell],
  template: `@if (!how()) {<app-sheet-shell [closable]="false"><div class="hs-top"><img src="icons/icon-192.png" alt=""><h2>Use MANI like an app</h2><p>Add it to your home screen. It opens full screen and can remind you about bills.</p></div>
    <button type="button" class="btn primary block" (click)="how.set(true)">Show me how</button><button type="button" class="btn block" (click)="store.close()">Not now</button><button type="button" class="hs-no" (click)="never()">Don’t ask again</button></app-sheet-shell>}
  @else {<app-sheet-shell><span sheet-title>Add MANI to your home screen</span>
    @if (b?.os === 'iphone') {
      <p class="hs-s">{{ b?.app === 'other' ? 'Open MANI in Safari first, then follow these steps.' : b?.app === 'chrome' ? 'A few taps in Chrome.' : 'A few taps in Safari.' }}</p>
      <div class="hs-step"><span class="hs-n">1</span><b>Tap Share</b><small>{{ b?.app === 'chrome' ? 'It’s in the address bar.' : 'Can’t see it? Tap the three dots first.' }}</small>
        <div class="hs-pic" aria-hidden="true"><span class="hs-url">{{ host }}</span>@if (b?.app !== 'chrome') {<span class="hs-hit dot"><i class="ph-light ph-dots-three"></i></span><i class="ph-light ph-caret-right"></i>}<span class="hs-hit"><i class="ph-light ph-export"></i>Share</span></div></div>
      <div class="hs-step"><span class="hs-n">2</span><b>Choose “Add to Home Screen”</b><small>Scroll down a little to find it.</small>
        <div class="hs-pic" aria-hidden="true"><span class="hs-hit wide">Add to Home Screen<i class="ph-light ph-plus-square"></i></span></div></div>
      <div class="hs-step"><span class="hs-n">3</span><b>Tap Add</b>
        <div class="hs-pic" aria-hidden="true"><span class="hs-l">Cancel</span><span class="hs-m">Add to Home Screen</span><span class="hs-hit">Add</span></div></div>
      <div class="hs-note"><img src="icons/icon-192.png" alt=""><span>Then open MANI from its new icon and log in once more.</span></div>
      <button type="button" class="btn primary block" (click)="never()">Got it</button>
    } @else {
      @if (offer()) {<p class="hs-s">One tap does it.</p><button type="button" class="btn primary block" (click)="add()">Install MANI</button><div class="hs-or">or do it yourself{{ b?.app === 'chrome' ? ' in Chrome' : '' }}</div>}
      @else {<p class="hs-s">{{ b?.app === 'chrome' ? 'A few taps in Chrome.' : 'These are the steps in Chrome. Other browsers have the same choice in their menu.' }}</p>}
      <div class="hs-step"><span class="hs-n">1</span><b>Tap the three dots</b>
        <div class="hs-pic" aria-hidden="true"><span class="hs-url">{{ host }}</span><span class="hs-hit dot"><i class="ph-light ph-dots-three-vertical"></i></span></div></div>
      <div class="hs-step"><span class="hs-n">2</span><b>Tap “Add to home screen”</b>
        <div class="hs-pic" aria-hidden="true"><span class="hs-hit wide">Add to home screen<i class="ph-light ph-device-mobile"></i></span></div></div>
      <div class="hs-step"><span class="hs-n">3</span><b>Tap Install</b>
        <div class="hs-pic" aria-hidden="true"><span class="hs-m left">MANI</span><span class="hs-hit">Install</span></div></div>
      <button type="button" class="btn block" [class.primary]="!offer()" (click)="never()">Got it</button>
    }</app-sheet-shell>}`
})
export class InstallSheet {
  store = inject(Store); b = browser; host = location.host; offer = installOffer;
  how = signal(this.store.dialog()?.data === 'how');
  constructor() { if (!this.how()) askLater(); } // closing it in any way means "not now"
  never() { askNever(); this.store.close(); }
  async add() {
    try { if (await install()) { askNever(); this.store.close(); this.store.toast('MANI is on its way to your home screen'); } }
    catch { /* the phone refused: the steps stay on screen */ }
  }
}
