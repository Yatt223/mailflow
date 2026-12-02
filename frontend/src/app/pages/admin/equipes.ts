import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Annuaire } from '../../core/annuaire';
import { AuthService } from '../../core/auth.service';
import { EquipesApi } from '../../core/equipes-api';
import { messageErreur } from '../../core/erreurs';
import { Equipe, LIBELLES_ROLE, UtilisateurResume } from '../../core/models';
import { Notifications } from '../../core/notifications';

@Component({
  selector: 'app-equipes-admin',
  imports: [ReactiveFormsModule],
  template: `
    <h2>Équipes</h2>

    @if (erreur(); as message) {
      <p class="alerte erreur" role="alert">{{ message }}</p>
    }

    <div class="deux-colonnes">
      <section class="carte">
        <h3>Équipes de l'organisation</h3>
        <ul class="liste">
          @for (e of equipes(); track e.id) {
            <li>
              <button
                type="button"
                class="ligne"
                [class.actif]="selection()?.id === e.id"
                (click)="choisir(e)"
              >
                {{ e.nom }}
              </button>
            </li>
          } @empty {
            <li class="discret">{{ chargement() ? 'Chargement…' : 'Aucune équipe.' }}</li>
          }
        </ul>

        <form [formGroup]="formCreation" (ngSubmit)="creer()" novalidate>
          <label for="nouvelle-equipe">Nouvelle équipe</label>
          <input
            id="nouvelle-equipe"
            type="text"
            formControlName="nom"
            maxlength="150"
            autocomplete="off"
          />
          <button type="submit" [disabled]="occupe()">Créer l'équipe</button>
        </form>
      </section>

      <section class="carte">
        @if (selection(); as equipe) {
          <h3>{{ equipe.nom }}</h3>

          <form class="rangee" [formGroup]="formRenommage" (ngSubmit)="renommer()" novalidate>
            <label for="renommer">Nom</label>
            <input
              id="renommer"
              type="text"
              formControlName="nom"
              maxlength="150"
              autocomplete="off"
            />
            <button type="submit" class="secondaire" [disabled]="occupe()">Renommer</button>
          </form>

          <h4>Membres</h4>
          @if (chargementMembres()) {
            <p>Chargement…</p>
          } @else if (membres().length === 0) {
            <p class="discret">Cette équipe n'a pas encore de membre.</p>
          } @else {
            <ul class="liste">
              @for (m of membres(); track m.id) {
                <li class="membre">
                  <span
                    >{{ m.prenom }} {{ m.nom }}
                    <small class="discret">({{ libelles[m.role] }})</small></span
                  >
                  <button
                    type="button"
                    class="secondaire"
                    [disabled]="occupe()"
                    (click)="retirer(m)"
                  >
                    Retirer
                  </button>
                </li>
              }
            </ul>
          }

          <form class="rangee" [formGroup]="formMembre" (ngSubmit)="ajouter()" novalidate>
            <label for="nouveau-membre">Ajouter</label>
            <select id="nouveau-membre" formControlName="utilisateur">
              <option value="">— Choisir un collègue —</option>
              @for (c of candidats(); track c.id) {
                <option [value]="c.id">{{ c.prenom }} {{ c.nom }} ({{ libelles[c.role] }})</option>
              }
            </select>
            <button type="submit" [disabled]="occupe()">Ajouter</button>
          </form>
          <p class="discret">
            Un auditeur reste en lecture seule sur les fichiers partagés avec l'équipe.
          </p>

          @if (estAdmin()) {
            <div class="rangee">
              <button
                type="button"
                class="secondaire danger"
                [disabled]="occupe()"
                (click)="supprimer(equipe)"
              >
                Supprimer l'équipe
              </button>
            </div>
          }
        } @else {
          <p class="discret">Sélectionnez une équipe pour gérer ses membres.</p>
        }
      </section>
    </div>
  `,
  styles: `
    .deux-colonnes {
      display: grid;
      grid-template-columns: minmax(14rem, 1fr) minmax(18rem, 2fr);
      gap: 1.25rem;
      align-items: start;
    }
    @media (max-width: 800px) {
      .deux-colonnes {
        grid-template-columns: 1fr;
      }
    }
    .liste {
      list-style: none;
      margin: 0 0 1rem;
      padding: 0;
    }
    .liste li {
      margin: 0.25rem 0;
    }
    button.ligne {
      width: 100%;
      margin: 0;
      text-align: left;
      background: transparent;
      color: var(--texte);
      border: 1px solid var(--bordure);
    }
    button.ligne.actif {
      background: var(--primaire-clair);
      color: var(--primaire);
      border-color: var(--primaire);
    }
    .membre {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 1rem;
      padding: 0.35rem 0;
      border-bottom: 1px solid var(--bordure);
    }
    .membre button {
      margin: 0;
    }
    .rangee {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      align-items: center;
      margin: 0.75rem 0;
    }
    .rangee label,
    .rangee button {
      margin: 0;
    }
    .rangee input[type='text'] {
      flex: 1;
      min-width: 10rem;
      width: auto;
    }
    .rangee select {
      flex: 1;
      min-width: 12rem;
    }
  `,
})
export class EquipesAdmin {
  private readonly api = inject(EquipesApi);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly notifications = inject(Notifications);
  protected readonly annuaire = inject(Annuaire);

  protected readonly libelles = LIBELLES_ROLE;
  protected readonly equipes = signal<Equipe[]>([]);
  protected readonly selection = signal<Equipe | null>(null);
  protected readonly membres = signal<UtilisateurResume[]>([]);
  protected readonly chargement = signal(true);
  protected readonly chargementMembres = signal(false);
  protected readonly erreur = signal<string | null>(null);
  protected readonly occupe = signal(false);

  protected readonly estAdmin = computed(() => this.auth.role() === 'ADMIN');
  protected readonly candidats = computed(() => {
    const deja = new Set(this.membres().map((m) => m.id));
    return this.annuaire.collegues().filter((c) => !deja.has(c.id));
  });

  protected readonly formCreation = this.fb.nonNullable.group({
    nom: ['', [Validators.required, Validators.maxLength(150)]],
  });
  protected readonly formRenommage = this.fb.nonNullable.group({
    nom: ['', [Validators.required, Validators.maxLength(150)]],
  });
  protected readonly formMembre = this.fb.nonNullable.group({ utilisateur: [''] });

  constructor() {
    this.annuaire.charger();
    this.api.lister().subscribe({
      next: (liste) => {
        this.equipes.set(liste);
        this.chargement.set(false);
      },
      error: (e: unknown) => {
        this.chargement.set(false);
        this.erreur.set(messageErreur(e));
      },
    });
  }

  protected choisir(equipe: Equipe): void {
    this.selection.set(equipe);
    this.formRenommage.setValue({ nom: equipe.nom });
    this.formMembre.setValue({ utilisateur: '' });
    this.erreur.set(null);
    this.chargerMembres(equipe.id);
  }

  private chargerMembres(id: string): void {
    this.chargementMembres.set(true);
    this.api.membres(id).subscribe({
      next: (liste) => {
        this.membres.set(liste);
        this.chargementMembres.set(false);
      },
      error: (e: unknown) => {
        this.chargementMembres.set(false);
        this.erreur.set(messageErreur(e, { 404: 'Cette équipe est introuvable.' }));
      },
    });
  }

  protected creer(): void {
    const nom = this.formCreation.controls.nom.value.trim();
    if (!nom) {
      this.erreur.set("Indiquez le nom de l'équipe.");
      return;
    }
    this.executer(this.api.creer(nom), (equipe) => {
      this.equipes.update((l) => [...l, equipe].sort((a, b) => a.nom.localeCompare(b.nom)));
      this.formCreation.reset();
      this.choisir(equipe);
      this.notifications.afficher('Équipe créée.');
    });
  }

  protected renommer(): void {
    const equipe = this.selection();
    const nom = this.formRenommage.controls.nom.value.trim();
    if (!equipe || !nom) {
      this.erreur.set("Indiquez le nouveau nom de l'équipe.");
      return;
    }
    this.executer(this.api.renommer(equipe.id, nom), (modifiee) => {
      this.equipes.update((l) =>
        l
          .map((e) => (e.id === modifiee.id ? modifiee : e))
          .sort((a, b) => a.nom.localeCompare(b.nom)),
      );
      this.selection.set(modifiee);
      this.notifications.afficher('Équipe renommée.');
    });
  }

  protected supprimer(equipe: Equipe): void {
    if (!confirm(`Supprimer l'équipe « ${equipe.nom} » ? Ses partages de fichiers seront retirés.`))
      return;
    this.executer(this.api.supprimer(equipe.id), () => {
      this.equipes.update((l) => l.filter((e) => e.id !== equipe.id));
      this.selection.set(null);
      this.membres.set([]);
      this.notifications.afficher('Équipe supprimée.');
    });
  }

  protected ajouter(): void {
    const equipe = this.selection();
    const utilisateur = this.formMembre.controls.utilisateur.value;
    if (!equipe || !utilisateur) {
      this.erreur.set('Choisissez un collègue à ajouter.');
      return;
    }
    this.executer(this.api.ajouterMembre(equipe.id, utilisateur), () => {
      this.formMembre.setValue({ utilisateur: '' });
      this.chargerMembres(equipe.id);
      this.notifications.afficher('Membre ajouté.');
    });
  }

  protected retirer(membre: UtilisateurResume): void {
    const equipe = this.selection();
    if (!equipe) return;
    this.executer(this.api.retirerMembre(equipe.id, membre.id), () => {
      this.membres.update((l) => l.filter((m) => m.id !== membre.id));
      this.notifications.afficher('Membre retiré.');
    });
  }

  private executer<T>(action: import('rxjs').Observable<T>, apres: (resultat: T) => void): void {
    this.erreur.set(null);
    this.occupe.set(true);
    action.subscribe({
      next: (resultat) => {
        this.occupe.set(false);
        apres(resultat);
      },
      error: (e: unknown) => {
        this.occupe.set(false);
        this.erreur.set(
          messageErreur(e, {
            400: 'Demande invalide : vérifiez le nom ou le collègue choisi.',
            403: "Vous n'avez pas le droit d'effectuer cette action.",
            404: 'Élément introuvable.',
            409: 'Une équipe porte déjà ce nom.',
          }),
        );
      },
    });
  }
}
