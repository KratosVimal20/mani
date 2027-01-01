import { Component, inject, signal } from '@angular/core';
import { Store } from './core/store';
import { longDate } from './core/util';
import { SheetShell } from './shared';

/** Where to open the apps MANI knows by name. */
const LINKS: Record<string, string> = { Claude: 'https://claude.ai', ChatGPT: 'https://chatgpt.com', Gemini: 'https://gemini.google.com', Cursor: 'https://cursor.com/agents' };

/** "Use MANI from your AI app": which apps are connected, and one way to connect any of them. */
@Component({
  selector: 'app-ai-apps',
  imports: [SheetShell],
  template: `<app-sheet-shell><span sheet-title>Your AI apps</span>
    @if (ai().apps.length) {<p class="hs-s">Connected to MANI now. Tap one to see more.</p>
      <div class="ai-list">@for (a of ai().apps; track a.id) {<div>
        <button type="button" class="mi" [attr.aria-expanded]="shown() === a.id" (click)="shown.set(shown() === a.id ? '' : a.id)"><i class="ph-light ph-plugs-connected"></i><span class="ai-name">{{ a.name }}<span class="sub sm">Since {{ day(a.since) }}</span></span><i class="ph-light" [class.ph-caret-down]="shown() !== a.id" [class.ph-caret-up]="shown() === a.id"></i></button>
        @if (shown() === a.id) {<div class="ai-more"><p>It can look things up, add transactions and correct them. It cannot delete.</p><p>Try asking it: “How much did I spend this week?”</p>
          <div>@if (links[a.name]; as l) {<a class="btn sm dark" [href]="l" target="_blank" rel="noopener">Open {{ a.name }}</a>}<button type="button" class="btn sm" (click)="disconnect(a)">Disconnect</button></div></div>}
      </div>}</div>
      <h3 class="ai-h">Connect another app</h3>}
    @else {<p class="hs-s">No app is connected yet. These steps work for Claude, ChatGPT, Gemini and others.</p>}
    <div class="hs-step"><span class="hs-n">1</span><b>Copy MANI’s address</b><div class="hs-pic"><code>{{ ai().url }}</code><button type="button" class="btn sm" (click)="copy()">Copy</button></div></div>
    <div class="hs-step"><span class="hs-n">2</span><b>Add it in your AI app</b><small>Look in its settings for Connectors, Plugins or MCP servers, add a custom one and paste the address. If it asks how to sign in, choose OAuth.</small></div>
    <div class="hs-step"><span class="hs-n">3</span><b>Log in to MANI and tap Allow</b><small>The app then shows up here.</small></div>
    <p class="sub ai-note">Some apps only offer this on certain plans or in certain countries. The company behind an app sees the data it reads.</p></app-sheet-shell>`
})
export class AiAppsSheet {
  store = inject(Store); ai = this.store.aiApps; links = LINKS; day = longDate;
  shown = signal('');
  copy() { navigator.clipboard.writeText(this.ai().url).then(() => this.store.toast('Copied'), () => this.store.toast('Select the address and copy it')); }
  async disconnect(a: { id: string; name: string }) {
    if (!await this.store.ask(`Disconnect ${a.name}? It can no longer see or change anything here.`, 'Disconnect')) return;
    try { await this.store.disconnectApp(a.id); this.store.toast('Disconnected'); } catch { this.store.toast('Could not disconnect. Try again.'); }
    this.store.loadAiApps();
  }
}
