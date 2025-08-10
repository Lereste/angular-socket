import { Component, signal, inject, OnInit, OnDestroy, computed } from "@angular/core";
import { SocketService, NewMessage } from "../../core/services/socket.service";
import { AuthService } from "../../core/services/auth.service";
import { ToastrService } from "ngx-toastr";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { Subscription } from "rxjs";

@Component({
  selector: "app-chat",
  templateUrl: "./chat.html",
  styleUrls: ["./chat.scss"],
  imports: [CommonModule, FormsModule],
})
export class ChatComponent implements OnInit, OnDestroy {
  private toastr = inject(ToastrService);
  private socketService = inject(SocketService);
  private authService = inject(AuthService);
  private subs: Subscription[] = [];

  selectedUserSignal = signal<string | null>(null);
  messageMap: { [key: string]: string } = {};
  currentUserName = this.authService.user()?.name ?? "Guest";

  isUserTypingComputed = computed(() => {
    const user = this.selectedUserSignal();
    if (!user) return false;
    return this.socketService.typingUsers().has(user);
  });


  get userName(): string {
    return this.authService.user()?.name as string;
  }

  get otherUsers(): string[] {
    return this.socketService
      .allUsers()
      .filter((u) => u !== this.currentUserName);
  }

  ngOnInit() {
    const allUsers = this.authService.getAllUsernames();
    if (this.currentUserName) {
      this.socketService.join(this.currentUserName, allUsers);
    }

    this.subs.push(
      this.socketService.newMessage$.subscribe((msg: NewMessage) => {
        if (msg.from !== this.selectedUserSignal()) {
          this.toastr.info(
            `From: ${msg.from}`,
            "New message"
          );
        }
      })
    );
  }

  ngOnDestroy() {
    this.subs.forEach((s) => s.unsubscribe());
  }

  selectUser(user: string) {
    this.selectedUserSignal.set(user === this.selectedUserSignal() ? null : user);
  }

  getMessages(user: string): string[] {
    return this.socketService.messagesMap().get(user) ?? [];
  }

  isUserOnline(user: string): boolean {
    return this.socketService.onlineUsers().includes(user);
  }

  sendMessage(user: string) {
    const msg = this.messageMap[user];
    const from = this.currentUserName;

    if (msg && user) {
      this.socketService.sendMessage(user, from, msg);
      this.messageMap[user] = "";
    }
  }

  onTyping(to: string) {
    if (to) this.socketService.sendTyping(to);
  }

  isSelfMessage(msg: string): boolean {
    return msg.startsWith(`${this.currentUserName}:`);
  }

  getDisplayMessages(user: string) {
    return this.getMessages(user).map((msg) => {
      const prefix = `${this.currentUserName}:`;
      if (msg.startsWith(prefix)) {
        return {
          isSelf: true,
          label: "Me:",
          content: msg.slice(prefix.length),
        };
      } else {
        return {
          isSelf: false,
          label: "",
          content: msg,
        };
      }
    });
  }

  onLogOut(): void {
    this.socketService.disconnect();
    this.authService.logout();
  }
}
