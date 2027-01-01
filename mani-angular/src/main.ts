import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

// Safari on iPhones may ignore the viewport's zoom setting, but it does listen to this. Zooming on a computer keeps working.
if (navigator.maxTouchPoints > 0) document.addEventListener('gesturestart', e => e.preventDefault(), { passive: false });

bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));
