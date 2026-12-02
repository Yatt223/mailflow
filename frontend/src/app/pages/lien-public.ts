import { Component, computed, inject, input, signal } from '@angular/core';
import { messageErreur } from '../core/erreurs';
import { LiensApi } from '../core/liens-api';
import { declencherTelechargement } from '../core/telechargement';

const MOTIF_JETON = /^[A-Za-z0-9_-]{43}$/;

@Component({
  selector: 'app-lien-public',
  template: `
    <main class="carte-centree">
      <h1>MailFlow</h1>

      @if (!valide()) {
        <p class="alerte erreur" role="alert">Ce lien n'est pas valide.</p>
      } @else {
        <p class="sous-titre">Un fichier a été partagé avec vous.</p>

        @if (erreur(); as message) {
          <p class="alerte erreur" role="alert">{{ message }}</p>
        }
        @if (termine()) {
          <p class="alerte info" role="status">
            Téléchargement lancé. Si rien ne se passe, vérifiez les téléchargements de votre
            navigateur.
          </p>
        }

        <button type="button" [disabled]="occupe()" (click)="telecharger()">
          {{ occupe() ? 'Téléchargement…' : 'Télécharger le fichier' }}
        </button>

        <p class="pied">
          Ce lien est limité dans le temps et parfois en nombre de téléchargements. Ne le
          transmettez pas.
        </p>
      }
    </main>
  `,
})
export class LienPublic {
  readonly jeton = input.required<string>();

  private readonly liens = inject(LiensApi);

  protected readonly valide = computed(() => MOTIF_JETON.test(this.jeton()));
  protected readonly occupe = signal(false);
  protected readonly termine = signal(false);
  protected readonly erreur = signal<string | null>(null);

  // Le téléchargement ne part qu'au clic : un aperçu de lien ou un robot ne consomme rien
  protected telecharger(): void {
    this.erreur.set(null);
    this.termine.set(false);
    this.occupe.set(true);
    this.liens.telecharger(this.jeton()).subscribe({
      next: ({ blob, nom }) => {
        declencherTelechargement(blob, nom);
        this.occupe.set(false);
        this.termine.set(true);
      },
      error: (e: unknown) => {
        this.occupe.set(false);
        this.erreur.set(
          messageErreur(e, {
            404: 'Ce lien est invalide, expiré ou a atteint sa limite de téléchargements.',
          }),
        );
      },
    });
  }
}
