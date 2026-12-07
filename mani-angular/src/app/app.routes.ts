import { Routes } from '@angular/router';
import { Budgets, Categories, Goals, Overview, Recurring, Reports, Settings, Transactions, Wallets } from './pages';

export const routes: Routes = [
  { path: 'overview', component: Overview },
  { path: 'transactions', component: Transactions },
  { path: 'budgets', component: Budgets },
  { path: 'goals', component: Goals },
  { path: 'wallets', component: Wallets },
  { path: 'categories', component: Categories },
  { path: 'recurring', component: Recurring },
  { path: 'reports', component: Reports },
  { path: 'settings', component: Settings },
  { path: '', pathMatch: 'full', redirectTo: 'overview' },
  { path: '**', redirectTo: 'overview' }
];
