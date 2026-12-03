import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { messageErreur } from '../core/erreurs';
import { Notifications } from '../core/notifications';

@Component({
  selector: 'app-mot-de-passe',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <main class="carte-centree">
      <h1>MailFlow</h1>
      <p class="sous-titre">
        {{ obligatoire() ? 'Choisissez un nouveau mot de passe' : 'Changer mon mot de passe' }}
      </p>

      @if (obligatoire()) {
        <p class="alerte info" role="status">
          Votre mot de passe a été réinitialisé par un administrateur. Vous devez en choisir un nouveau pour continuer.
        </p>
      }
      @if (erreur(); as message) {
        <p class="alerte erreur" role="alert">{{ message }}</p>
      }

      <form [formGroup]="formulaire" (ngSubmit)="valider()" novalidate>
        <label for="actuel">{{ obligatoire() ? 'Mot de passe temporaire' : 'Mot de passe actuel' }}</label>
        <input id="actuel" type="password" formControlName="actuel" autocomplete="current-password" />

        <label for="nouveau">Nouveau mot de passe (12 caractères minimum)</label>
        <input id="nouveau" type="password" formControlName="nouveau" autocomplete="new-password" />

        <label for="confirmation">Confirmer le nouveau mot de passe</label>
        <input id="confirmation" type="password" formControlName="confirmation" autocomplete="new-password" />

        <button type="submit" [disabled]="chargement()">
          {{ chargement() ? 'Enregistrement…' : 'Changer le mot de passe' }}
        </button>
      </form>

      <p class="pied">
        Vos autres sessions seront fermées.
        @if (obligatoire()) {
          <button type="button" class="secondaire" (click)="auth.deconnexion()">Se déconnecter</button>
        } @else {
          <a routerLink="/">Annuler</a>
        }
      </p>
    </main>
  `,
})
export class MotDePasse {
  protected readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly notifications = inject(Notifications);

  protected readonly obligatoire = this.auth.changementRequis;
  protected readonly erreur = signal<string | null>(null);
  protected readonly chargement = signal(false);

  protected readonly formulaire = this.fb.nonNullable.group({
    actuel: ['', [Validators.required]],
    nouveau: ['', [Validators.required, Validators.minLength(12), Validators.maxLength(100)]],
    confirmation: ['', [Validators.required]],
  });

  protected valider(): void {
    const v = this.formulaire.getRawValue();
    if (!v.actuel) {
      this.erreur.set('Indiquez votre mot de passe actuel.');
      return;
    }
    if (this.formulaire.controls.nouveau.invalid) {
      this.erreur.set('Le nouveau mot de passe doit contenir au moins 12 caractères.');
      return;
    }
    if (v.nouveau !== v.confirmation) {
      this.erreur.set('Les deux mots de passe ne sont pas identiques.');
      return;
    }
    if (v.nouveau === v.actuel) {
      this.erreur.set("Le nouveau mot de passe doit être différent de l'actuel.");
      return;
    }

    this.erreur.set(null);
    this.chargement.set(true);
    this.auth.changerMotDePasse(v.actuel, v.nouveau).subscribe({
      next: () => {
        this.chargement.set(false);
        this.notifications.afficher('Mot de passe modifié. Vos autres sessions ont été fermées.');
        void this.router.navigateByUrl('/');
      },
      error: (e: unknown) => {
        this.chargement.set(false);
        this.erreur.set(
          messageErreur(e, {
            400: 'Le nouveau mot de passe est refusé : 12 caractères minimum, différent de l\'actuel.',
            403: 'Mot de passe actuel incorrect.',
            429: 'Trop de tentatives. Réessayez dans quelques minutes.',
          }),
        );
      },
    });
  }
}