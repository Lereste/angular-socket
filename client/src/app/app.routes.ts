import { Routes } from '@angular/router';
import { LoginComponent } from './features/login/login';
import { ChatComponent } from './features/chat/chat';
import { isUserAuthenticated } from './core/guards/auth.guard';

export const routes: Routes = [
  { path: '', component: ChatComponent, canActivate: [isUserAuthenticated] },
  { path: 'login', component: LoginComponent },
  { path: '**', component: LoginComponent}
];
