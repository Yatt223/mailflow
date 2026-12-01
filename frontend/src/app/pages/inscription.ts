import { Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { messageErreur } from '../core/erreurs';

function memesMotsDePasse(groupe: AbstractControl): ValidationErrors | null {
  return groupe.get('motDePasse')?.value === groupe.get('confirmation')?.value
    ? null
    : { correspondance: true };
}

@Component({
  selector: 'app-inscription',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <main class="carte-centree">
      <h1>MailFlow</h1>
      <p class="sous-titre">Créer votre organisation et son administrateur</p>

      @if (erreur(); as message) {
        <p class="alerte erreur" role="alert">{{ message }}</p>
      }

      <form [formGroup]="formulaire" (ngSubmit)="valider()" novalidate>
        <label for="organisation">Nom de l'organisation</label>
        <input
          id="organisation"
          type="text"
          formControlName="organisation"
          autocomplete="organization"
        />

        <label for="prenom">Prénom</label>
        <input id="prenom" type="text" formControlName="prenom" autocomplete="given-name" />

        <label for="nom">Nom</label>
        <input id="nom" type="text" formControlName="nom" autocomplete="family-name" />

        <label for="email">Adresse email</label>
        <input id="email" type="email" formControlName="email" autocomplete="username" />

        <label for="motDePasse">Mot de passe (12 caractères minimum)</label>
        <input
          id="motDePasse"
          type="password"
          formControlName="motDePasse"
          autocomplete="new-password"
        />

        <label for="confirmation">Confirmer le mot de passe</label>
        <input
          id="confirmation"
          type="password"
          formControlName="confirmation"
          autocomplete="new-password"
        />

        <button type="submit" [disabled]="chargement()">
          {{ chargement() ? 'Création…' : 'Créer mon espace' }}
        </button>
      </form>

      <p class="pied">Déjà un compte ? <a routerLink="/connexion">Se connecter</a></p>
    </main>
  `,
})
export class Inscription {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly erreur = signal<string | null>(null);
  protected readonly chargement = signal(false);

  protected readonly formulaire = this.fb.nonNullable.group(
    {
      organisation: ['', [Validators.required, Validators.maxLength(200)]],
      prenom: ['', [Validators.required]],
      nom: ['', [Validators.required]],
      email: ['', [Validators.required, Validators.email]],
      motDePasse: ['', [Validators.required, Validators.minLength(12), Validators.maxLength(100)]],
      confirmation: ['', [Validators.required]],
    },
    { validators: [memesMotsDePasse] },
  );

  protected valider(): void {
    const probleme = this.diagnostic();
    if (probleme) {
      this.erreur.set(probleme);
      return;
    }
    this.erreur.set(null);
    this.chargement.set(true);

    const { confirmation: _confirmation, ...donnees } = this.formulaire.getRawValue();
    this.auth.inscription(donnees).subscribe({
      next: () => {
        this.chargement.set(false);
        void this.router.navigateByUrl('/');
      },
      error: (e: unknown) => {
        this.chargement.set(false);
        this.erreur.set(
          messageErreur(e, {
            400: 'Les informations saisies sont invalides.',
            409: 'Cette adresse email est déjà utilisée.',
          }),
        );
      },
    });
  }

  private diagnostic(): string | null {
    const c = this.formulaire.controls;
    if (c.organisation.invalid || c.prenom.invalid || c.nom.invalid) {
      return "Renseignez l'organisation, votre prénom et votre nom.";
    }
    if (c.email.invalid) return 'Renseignez une adresse email valide.';
    if (c.motDePasse.invalid) return 'Le mot de passe doit contenir au moins 12 caractères.';
    if (this.formulaire.hasError('correspondance')) {
      return 'Les deux mots de passe ne sont pas identiques.';
    }
    return null;
  }
}
