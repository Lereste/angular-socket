import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { User } from '../../models/user.model';
import { MOCK_USERS } from '../../data/mock-users';
import { Router } from '@angular/router';
import { SocketService } from './socket.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly mockUsers: User[] = MOCK_USERS;
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly tabKey: string = 'app_tab_id';

  private router = inject(Router);
  private socketService = inject(SocketService);

  private tabId: string = '';
  private storageKey: string = '';

  private currentUser = signal<User | null>(null);


  isLoggedIn = computed(() => !!this.currentUser());
  user = computed(() => this.currentUser());

  constructor() {
    if (this.isBrowser) {
      // 🧠 Step 1: Giữ tabId cố định trong sessionStorage
      this.tabId = sessionStorage.getItem(this.tabKey) || `${Date.now()}_${Math.random()}`;
      sessionStorage.setItem(this.tabKey, this.tabId);

      this.storageKey = `currentUser_${this.tabId}`;

      // 🧠 Step 2: Load user từ localStorage theo tabId
      const userStr = localStorage.getItem(this.storageKey);
      if (userStr) {
        try {
          const user = JSON.parse(userStr);
          this.currentUser.set(user);
        } catch {
          localStorage.removeItem(this.storageKey);
        }
      }
    }
  }

  getAllUsernames(): string[] {
    return this.mockUsers.map(u => u.name);
  }

  login(email: string, password: string): boolean {
    const found = this.mockUsers.find(u => u.email === email && u.password === password);
    if (found) {
      this.currentUser.set(found);
      if (this.isBrowser) {
        localStorage.setItem(this.storageKey, JSON.stringify(found));
      }
      return true;
    }
    return false;
  }

  logout(): void {
    this.currentUser.set(null);
    this.socketService.disconnect();
    this.router.navigateByUrl('/login');
    if (this.isBrowser) {
      localStorage.removeItem(this.storageKey);
    }
  }
}
