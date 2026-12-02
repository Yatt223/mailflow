import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Annuaire } from '../../core/annuaire';
import { AuthService } from '../../core/auth.service';
import { messageErreur } from '../../core/erreurs';
import { LIBELLES_ROLE, Role, ROLES, UtilisateurResume } from '../../core/models';
import { Notifications } from '../../core/notifications';
import { motDePasseAleatoire } from '../../core/secrets';
import { UtilisateursApi } from '../../core/utilisateurs-api';

@Component({
  selector: 'app-utilisateurs-admin',
  imports: [ReactiveFormsModule],
  template: `
    <h2>Utilisateurs</h2>

    @if (erreur(); as message) {
      <p class="alerte erreur" role="alert">{{ message }}</p>
    }

    @if (recapitulatif(); as recap) {
      <div class="alerte info" role="status">
        <strong>Compte créé pour {{ recap.email }}.</strong>
        Mot de passe initial : <code>{{ recap.motDePasse }}</code>
        <div class="rangee">
          <button type="button" class="secondaire" (click)="copier(recap.motDePasse)">
            Copier
          </button>
          <button type="button" class="secondaire" (click)="recapitulatif.set(null)">
            J'ai noté le mot de passe
          </button>
        </div>
        <span>Ce mot de passe ne sera plus affiché. Transmettez-le par un canal sûr.</span>
      </div>
    }

    <div class="tableau">
      <table>
        <thead>
          <tr>
            <th>Nom</th>
            <th>Email</th>
            <th>Rôle</th>
            <th>Statut</th>
            @if (estAdmin()) {
              <th>Actions</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (u of utilisateurs(); track u.id) {
            <tr [class.inactif]="!u.actif">
              <td>{{ u.prenom }} {{ u.nom }}</td>
              <td>{{ u.email }}</td>
              <td>{{ libelles[u.role] }}</td>
              <td>{{ u.actif ? 'Actif' : 'Désactivé' }}</td>
              @if (estAdmin()) {
                <td>
                  @if (u.id === moi()) {
                    <span class="discret">Votre compte</span>
                  } @else {
                    <div class="actions">
                      <select
                        #role
                        [attr.aria-label]="'Rôle de ' + u.prenom + ' ' + u.nom"
                        [disabled]="occupe()"
                        (change)="changerRole(u, role)"
                      >
                        @for (r of roles; track r) {
                          <option [value]="r" [selected]="r === u.role">{{ libelles[r] }}</option>
                        }
                      </select>
                      <button
                        type="button"
                        class="secondaire"
                        [disabled]="occupe()"
                        (click)="basculer(u)"
                      >
                        {{ u.actif ? 'Désactiver' : 'Réactiver' }}
                      </button>
                    </div>
                  }
                </td>
              }
            </tr>
          } @empty {
            <tr>
              <td [attr.colspan]="estAdmin() ? 5 : 4" class="vide">
                {{ chargement() ? 'Chargement…' : 'Aucun utilisateur.' }}
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>

    @if (estAdmin()) {
      <section class="carte">
        <h3>Créer un utilisateur</h3>
        <form [formGroup]="formulaire" (ngSubmit)="creer()" novalidate>
          <div class="grille">
            <div>
              <label for="prenom">Prénom</label>
              <input id="prenom" type="text" formControlName="prenom" autocomplete="off" />
            </div>
            <div>
              <label for="nom">Nom</label>
              <input id="nom" type="text" formControlName="nom" autocomplete="off" />
            </div>
            <div>
              <label for="email">Adresse email</label>
              <input id="email" type="email" formControlName="email" autocomplete="off" />
            </div>
            <div>
              <label for="role">Rôle</label>
              <select id="role" formControlName="role">
                @for (r of roles; track r) {
                  <option [value]="r">{{ libelles[r] }}</option>
                }
              </select>
            </div>
          </div>
          <label for="mdp">Mot de passe initial (12 caractères minimum)</label>
          <div class="rangee">
            <input
              id="mdp"
              type="text"
              formControlName="motDePasse"
              autocomplete="new-password"
              spellcheck="false"
            />
            <button type="button" class="secondaire" (click)="generer()">Générer</button>
          </div>
          <button type="submit" [disabled]="occupe()">Créer l'utilisateur</button>
        </form>
      </section>
    }
  `,
  styles: `
    .grille {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
      gap: 0 1rem;
    }
    select {
      width: 100%;
    }
    .actions {
      display: flex;
      gap: 0.5rem;
      align-items: center;
    }
    .actions select {
      width: auto;
    }
    .rangee {
      display: flex;
      gap: 0.75rem;
      align-items: center;
      margin: 0.5rem 0;
    }
    .rangee button {
      margin: 0;
    }
    .inactif td {
      color: var(--texte-doux);
    }
  `,
})
export class UtilisateursAdmin {
  private readonly api = inject(UtilisateursApi);
  private readonly auth = inject(AuthService);
  private readonly annuaire = inject(Annuaire);
  private readonly notifications = inject(Notifications);
  private readonly fb = inject(FormBuilder);

  protected readonly roles = ROLES;
  protected readonly libelles = LIBELLES_ROLE;

  protected readonly utilisateurs = signal<UtilisateurResume[]>([]);
  protected readonly chargement = signal(true);
  protected readonly erreur = signal<string | null>(null);
  protected readonly occupe = signal(false);
  protected readonly recapitulatif = signal<{ email: string; motDePasse: string } | null>(null);
  private motGenere: string | null = null;

  protected readonly estAdmin = computed(() => this.auth.role() === 'ADMIN');
  protected readonly moi = computed(() => this.auth.session()?.utilisateurId ?? null);

  protected readonly formulaire = this.fb.nonNullable.group({
    prenom: ['', [Validators.required]],
    nom: ['', [Validators.required]],
    email: ['', [Validators.required, Validators.email]],
    motDePasse: ['', [Validators.required, Validators.minLength(12), Validators.maxLength(100)]],
    role: ['AGENT' as Role],
  });

  constructor() {
    this.api.lister().subscribe({
      next: (liste) => {
        this.utilisateurs.set(liste);
        this.chargement.set(false);
      },
      error: (e: unknown) => {
        this.chargement.set(false);
        this.erreur.set(messageErreur(e, { 403: "Vous n'avez pas accès à cette liste." }));
      },
    });
  }

  protected generer(): void {
    this.motGenere = motDePasseAleatoire(16);
    this.formulaire.controls.motDePasse.setValue(this.motGenere);
  }

  protected creer(): void {
    const v = this.formulaire.getRawValue();
    const c = this.formulaire.controls;
    if (c.prenom.invalid || c.nom.invalid) {
      this.erreur.set('Renseignez le prénom et le nom.');
      return;
    }
    if (c.email.invalid) {
      this.erreur.set('Renseignez une adresse email valide.');
      return;
    }
    if (c.motDePasse.invalid) {
      this.erreur.set('Le mot de passe doit contenir au moins 12 caractères.');
      return;
    }

    this.erreur.set(null);
    this.occupe.set(true);
    this.api
      .creer({ ...v, prenom: v.prenom.trim(), nom: v.nom.trim(), email: v.email.trim() })
      .subscribe({
        next: (cree) => {
          this.utilisateurs.update((liste) =>
            [...liste, cree].sort(
              (a, b) => a.nom.localeCompare(b.nom) || a.prenom.localeCompare(b.prenom),
            ),
          );
          // Le mot de passe n'est réaffiché que s'il a été généré ici (l'administrateur ne l'a pas choisi)
          this.recapitulatif.set(
            this.motGenere === v.motDePasse
              ? { email: cree.email, motDePasse: v.motDePasse }
              : null,
          );
          this.motGenere = null;
          this.formulaire.reset({ role: 'AGENT' });
          this.annuaire.recharger();
          this.notifications.afficher('Utilisateur créé.');
          this.occupe.set(false);
        },
        error: (e: unknown) => {
          this.occupe.set(false);
          this.erreur.set(
            messageErreur(e, {
              400: 'Informations invalides : vérifiez les champs et la longueur du mot de passe.',
              403: 'Seul un administrateur peut créer un utilisateur.',
              409: 'Cette adresse email est déjà utilisée.',
            }),
          );
        },
      });
  }

  protected changerRole(utilisateur: UtilisateurResume, champ: HTMLSelectElement): void {
    const role = champ.value as Role;
    if (!ROLES.includes(role) || role === utilisateur.role) {
      champ.value = utilisateur.role;
      return;
    }
    const question = `Changer le rôle de ${utilisateur.prenom} ${utilisateur.nom} en « ${LIBELLES_ROLE[role]} » ?`;
    if (!confirm(question)) {
      champ.value = utilisateur.role;
      return;
    }
    this.modifier(utilisateur, { role }, champ);
  }

  protected basculer(utilisateur: UtilisateurResume): void {
    const desactiver = utilisateur.actif;
    const question = desactiver
      ? `Désactiver ${utilisateur.prenom} ${utilisateur.nom} ? Cette personne ne pourra plus se connecter ; une session déjà ouverte reste valable jusqu'à son expiration.`
      : `Réactiver ${utilisateur.prenom} ${utilisateur.nom} ?`;
    if (!confirm(question)) return;
    this.modifier(utilisateur, { actif: !desactiver });
  }

  private modifier(
    utilisateur: UtilisateurResume,
    changement: { role?: Role; actif?: boolean },
    champ?: HTMLSelectElement,
  ): void {
    this.erreur.set(null);
    this.occupe.set(true);
    this.api.modifier(utilisateur.id, changement).subscribe({
      next: (modifie) => {
        this.utilisateurs.update((liste) => liste.map((u) => (u.id === modifie.id ? modifie : u)));
        this.annuaire.recharger();
        this.notifications.afficher('Utilisateur mis à jour.');
        this.occupe.set(false);
      },
      error: (e: unknown) => {
        if (champ) champ.value = utilisateur.role;
        this.occupe.set(false);
        this.erreur.set(
          messageErreur(e, {
            403: 'Seul un administrateur peut modifier un utilisateur.',
            404: 'Cet utilisateur est introuvable.',
            409: 'Refusé : vous ne pouvez pas modifier votre propre compte, et il doit rester au moins un administrateur actif.',
          }),
        );
      },
    });
  }

  protected async copier(texte: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(texte);
      this.notifications.afficher('Mot de passe copié.');
    } catch {
      this.erreur.set('Copie impossible : sélectionnez le mot de passe et copiez-le manuellement.');
    }
  }
}
