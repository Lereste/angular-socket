import { inject, Injectable } from '@angular/core';
import { signal } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { Subject } from 'rxjs';
import { io, Socket } from 'socket.io-client';
import { environment } from '../../../environment/dev.environment';

export interface NewMessage {
  from: string;
  message: string;
}

@Injectable({ providedIn: 'root' })
export class SocketService {
  private socket: Socket = io(environment.socketUrl);

  private _onlineUsers = signal<string[]>([]);
  private _allUsers = signal<string[]>([]);
  private _typingUsers = signal<Set<string>>(new Set());
  private _messagesMap = signal<Map<string, string[]>>(new Map());
  private _previousOnlineUsers = signal<Set<string>>(new Set<string>());

  private currentUserName: string = '';
  private hasJoined: boolean = false;

  private toastr = inject(ToastrService);

  newMessage$ = new Subject<NewMessage>();

  constructor() {
    this.listenEvents();
  }

  join(name: string, allUsernames: string[]) {
    this.currentUserName = name;

    this.restoreMessagesFromStorage(); // 🔁 Load nếu có dữ liệu sẵn
    this.listenStorageEvent();         // 🔄 Đồng bộ các tab

    if (this.socket.connected) {
      this.socket.emit('join', { name, allUsernames });
      this.hasJoined = true;
    } else {
      this.socket.on('connect', () => {
        this.socket.emit('join', { name, allUsernames });
        this.hasJoined = true;
      });
    }
  }

  sendMessage(to: string, from: string, message: string) {
    this.appendMessage(to, `${from}: ${message}`);
    this.socket.emit('message', { to, from, message });
  }

  sendTyping(to: string) {
    this.socket.emit('typing', { to, from: this.currentUserName });
  }

  onlineUsers() {
    return this._onlineUsers();
  }

  allUsers() {
    return this._allUsers();
  }

  typingUsers() {
    return this._typingUsers();
  }

  messagesMap() {
    return this._messagesMap();
  }

  // ----------------------
  // 🔁 Khôi phục tin nhắn từ localStorage
  // ----------------------
  private restoreMessagesFromStorage() {
    if (!this.currentUserName) return;

    // Only load this user’s own chat key
    const raw = localStorage.getItem(`chat_messages_${this.currentUserName}`);
    if (!raw) return;

    try {
      const plain: Record<string, string[]> = JSON.parse(raw);
      const restored = new Map<string, string[]>();
      Object.entries(plain).forEach(([user, msgs]) => restored.set(user, msgs));
      this._messagesMap.set(restored);
    } catch (e) {
      console.error('❌ Failed to restore messages:', e);
    }
  }

  // ----------------------
  // 💾 Lưu tin nhắn vào localStorage
  // ----------------------
  private saveMessagesToStorage(map: Map<string, string[]>) {
    if (!this.currentUserName) return;

    const plainObject: Record<string, string[]> = {};
    map.forEach((messages, user) => {
      plainObject[user] = messages;
    });

    localStorage.setItem(`chat_messages_${this.currentUserName}`, JSON.stringify(plainObject));
  }

  // ----------------------
  // 🔄 Đồng bộ khi các tab khác cập nhật localStorage
  // ----------------------
  private listenStorageEvent() {
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (event) => {
        if (event.key === `chat_messages_${this.currentUserName}`) {
          this.syncMessagesFromStorage();
        }
      });
    }
  }

  // ----------------------
  // 📥 Đồng bộ lại từ localStorage (gọi khi có event storage)
  // ----------------------
  private syncMessagesFromStorage() {
    if (!this.currentUserName) return;

    const raw = localStorage.getItem(`chat_messages_${this.currentUserName}`);
    if (!raw) return;

    try {
      const plain: Record<string, string[]> = JSON.parse(raw);
      const restored = new Map<string, string[]>();
      Object.entries(plain).forEach(([user, msgs]) => restored.set(user, msgs));
      this._messagesMap.set(restored);
    } catch (e) {
      console.error('❌ Failed to sync messages from storage:', e);
    }
  }

  // ----------------------
  // 📡 Lắng nghe sự kiện từ socket server
  // ----------------------
  private listenEvents() {
    this.socket.on('onlineUsers', (newUsers: string[]) => {
      const newOnlineSet = new Set(newUsers);
      const previousOnlineSet = this._previousOnlineUsers();

      if (this.hasJoined) {
        const newlyJoinedUsers = newUsers.filter(user =>
          !previousOnlineSet.has(user) && user !== this.currentUserName
        );

        for (const user of newlyJoinedUsers) {
          this.toastr.success(`${user} is now online`, 'User Online');
        }
      }

      // Cập nhật sau so sánh
      this._onlineUsers.set(newUsers);
      this.updateAllUsers(newUsers);
      this._previousOnlineUsers.set(newOnlineSet);
    });


    this.socket.on('allUsers', (users: string[]) => {
      this.updateAllUsers(users);
    });

    this.socket.on('message', ({ from, message }) => {
      this.appendMessage(from, `${from}: ${message}`);
      this.newMessage$.next({ from, message });
    });

    this.socket.on('typing', ({ from }) => {
      const set = new Set(this._typingUsers());
      set.add(from);
      this._typingUsers.set(set);

      setTimeout(() => {
        set.delete(from);
        this._typingUsers.set(new Set(set));
      }, 3000);
    });
  }

  // ----------------------
  // ➕ Thêm tin nhắn mới vào bộ nhớ
  // ----------------------
  private appendMessage(user: string, message: string) {
    const map = new Map(this._messagesMap());

    if (!map.has(user)) map.set(user, []);
    map.get(user)!.push(message);

    this._messagesMap.set(map);
    this.saveMessagesToStorage(map); // 💾
  }

  // ----------------------
  // 🔁 Cập nhật danh sách user
  // ----------------------
  private updateAllUsers(latestOnline: string[]) {
    const existing = new Set(this._allUsers());
    latestOnline.forEach(u => existing.add(u));
    this._allUsers.set(Array.from(existing));
  }

  disconnect() {
    if (this.socket.connected) {
      this.socket.disconnect();
    }

    this._onlineUsers.set([]);
    this._typingUsers.set(new Set());
    this._messagesMap.set(new Map());
    this._allUsers.set([]);
    this.currentUserName = '';

    // Nếu muốn kết nối lại sau đó, cần khởi tạo lại socket:
    this.socket = io(environment.socketUrl);
    this.listenEvents(); // Lắng nghe lại socket mới
  }

}
