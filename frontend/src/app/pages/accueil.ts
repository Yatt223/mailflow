import { HttpClient } from '@angular/common/http';
import { DatePipe, JsonPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { AuthService } from '../core/auth.service';
import { messageErreur } from '../core/erreurs';
import { Moi } from '../core/models';

@Component({
  selector: 'app-accueil',
  imports: [DatePipe, JsonPipe],
  template: `
    <h1>Bienvenue</h1>

    @if (auth.session(); as session) {
      <section class="carte">
        <h2>Votre session</h2>
        <dl>
          <dt>Email</dt>
          <dd>{{ session.email }}</dd>
          <dt>Rôle</dt>
          <dd>{{ session.role }}</dd>
        <dt>Jeton d'accès valable jusqu'à</dt>
          <dd>{{ session.expireLe | date: 'HH:mm' }}</dd>
        </dl>
      </section>
    }

    <section class="carte">
      <h2>Test de la liaison avec l'API</h2>
      <p>Appelle <code>GET /api/moi</code> avec le jeton de votre session.</p>
      <button type="button" (click)="tester()" [disabled]="chargement()">Tester l'API</button>
      @if (reponse(); as moi) {
        <pre>{{ moi | json }}</pre>
      }
      @if (erreur(); as message) {
        <p class="alerte erreur" role="alert">{{ message }}</p>
      }
    </section>
  `,
})
export class Accueil {
  private readonly http = inject(HttpClient);
  protected readonly auth = inject(AuthService);

  protected readonly reponse = signal<Moi | null>(null);
  protected readonly erreur = signal<string | null>(null);
  protected readonly chargement = signal(false);

  protected tester(): void {
    this.erreur.set(null);
    this.chargement.set(true);
    this.http.get<Moi>('/api/moi').subscribe({
      next: (moi) => {
        this.reponse.set(moi);
        this.chargement.set(false);
      },
      error: (e: unknown) => {
        this.chargement.set(false);
        this.erreur.set(messageErreur(e));
      },
    });
  }
}
