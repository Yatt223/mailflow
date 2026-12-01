import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { messageErreur } from '../core/erreurs';

@Component({
  selector: 'app-connexion',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <main class="carte-centree">
      <h1>MailFlow</h1>
      <p class="sous-titre">Connexion à votre espace</p>

      @if (expire) {
        <p class="alerte info" role="status">Votre session a expiré, merci de vous reconnecter.</p>
      }
      @if (erreur(); as message) {
        <p class="alerte erreur" role="alert">{{ message }}</p>
      }

      <form [formGroup]="formulaire" (ngSubmit)="valider()" novalidate>
        <label for="email">Adresse email</label>
        <input id="email" type="email" formControlName="email" autocomplete="username" />

        <label for="motDePasse">Mot de passe</label>
        <input
          id="motDePasse"
          type="password"
          formControlName="motDePasse"
          autocomplete="current-password"
        />

        <button type="submit" [disabled]="chargement()">
          {{ chargement() ? 'Connexion…' : 'Se connecter' }}
        </button>
      </form>

      <p class="pied">
        Pas encore d'espace ? <a routerLink="/inscription">Créer une organisation</a>
      </p>
    </main>
  `,
})
export class Connexion {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly expire = this.route.snapshot.queryParamMap.has('expire');
  protected readonly erreur = signal<string | null>(null);
  protected readonly chargement = signal(false);

  protected readonly formulaire = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    motDePasse: ['', [Validators.required]],
  });

  protected valider(): void {
    if (this.formulaire.invalid) {
      this.erreur.set('Renseignez une adresse email valide et votre mot de passe.');
      return;
    }
    this.erreur.set(null);
    this.chargement.set(true);

    const { email, motDePasse } = this.formulaire.getRawValue();
    this.auth.connexion(email, motDePasse).subscribe({
      next: () => {
        this.chargement.set(false);
        void this.router.navigateByUrl(this.destination());
      },
      error: (e: unknown) => {
        this.chargement.set(false);
        this.erreur.set(messageErreur(e, { 401: 'Email ou mot de passe incorrect.' }));
      },
    });
  }

  // N'accepte que les chemins internes : pas de redirection vers un site externe
  private destination(): string {
    const retour = this.route.snapshot.queryParamMap.get('retour');
    return retour && retour.startsWith('/') && !retour.startsWith('//') ? retour : '/';
  }
}
