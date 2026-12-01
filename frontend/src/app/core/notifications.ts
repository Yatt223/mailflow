import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class Notifications {
  private readonly texte = signal<string | null>(null);
  private minuteur: ReturnType<typeof setTimeout> | undefined;

  readonly message = this.texte.asReadonly();

  afficher(message: string): void {
    clearTimeout(this.minuteur);
    this.texte.set(message);
    this.minuteur = setTimeout(() => this.texte.set(null), 6000);
  }
}
