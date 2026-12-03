import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, of, switchMap, tap } from 'rxjs';
import { Annuaire } from '../../core/annuaire';
import { AuditApi } from '../../core/audit-api';
import { messageErreur } from '../../core/erreurs';
import { estUuid } from '../../core/format';
import { EntreeAudit, FiltreAudit, Page } from '../../core/models';

const TYPES = ['MAIL', 'FICHIER', 'EQUIPE', 'BOITE_MAIL', 'UTILISATEUR', 'ORGANISATION', 'AUDIT'];

const ACTIONS = [
  'ACCES_REFUSE',
  'AUDIT_CONSULTE',
  'BOITE_MAIL_CREEE',
  'BOITE_MAIL_IMPORT',
  'BOITE_MAIL_MODIFIEE',
  'BOITE_MAIL_RESYNCHRONISEE',
  'BOITE_MAIL_SMTP_CONFIGURE',
  'BOITE_MAIL_SUPPRIMEE',
  'BOITE_MAIL_SYNCHRONISEE',
  'CONNEXION',
  'CONNEXION_ECHEC',
  'EQUIPE_CREEE',
  'EQUIPE_MEMBRE_AJOUTE',
  'EQUIPE_MEMBRE_RETIRE',
  'EQUIPE_RENOMMEE',
  'EQUIPE_SUPPRIMEE',
  'FICHIER_PARTAGE',
  'FICHIER_PARTAGE_RETIRE',
  'FICHIER_REMPLACE',
  'FICHIER_RENOMME',
  'FICHIER_SUPPRIME',
  'FICHIER_TELECHARGE',
  'FICHIER_TELEVERSE',
  'LIEN_CREE',
  'LIEN_REVOQUE',
  'LIEN_UTILISE',
  'MAIL_ASSIGNE',
  'MAIL_CREE',
  'MAIL_ENVOYE',
  'MAIL_LU',
  'MAIL_PRIS',
  'MAIL_REPONDU',
  'MAIL_STATUT_CHANGE',
  'MAIL_SUPPRIME',
  'ORGANISATION_CREEE',
  'PIECE_JOINTE_AJOUTEE',
  'UTILISATEUR_CREE',
  'UTILISATEUR_MODIFIE',
  'DECONNEXION',
  'MOT_DE_PASSE_CHANGE',
  'MOT_DE_PASSE_REINITIALISE',
  'SESSION_REVOQUEE_REUTILISATION',
];

@Component({
  selector: 'app-audit-admin',
  imports: [ReactiveFormsModule, DatePipe, RouterLink],
  template: `
    <h2>Journal d'audit</h2>
    <p class="discret">
      Le journal est en ajout seul : aucune ligne ne peut être modifiée ni supprimée. Chaque
      consultation est elle-même enregistrée.
    </p>

    <form class="carte" [formGroup]="formulaire" (ngSubmit)="appliquer()" novalidate>
      <div class="grille">
        <div>
          <label for="f-action">Action</label>
          <input
            id="f-action"
            type="text"
            formControlName="action"
            list="actions"
            autocomplete="off"
          />
          <datalist id="actions">
            @for (a of actions; track a) {
              <option [value]="a"></option>
            }
          </datalist>
        </div>
        <div>
          <label for="f-type">Type d'objet</label>
          <select id="f-type" formControlName="typeObjet">
            <option value="">Tous</option>
            @for (t of types; track t) {
              <option [value]="t">{{ t }}</option>
            }
          </select>
        </div>
        <div>
          <label for="f-utilisateur">Utilisateur</label>
          <select id="f-utilisateur" formControlName="utilisateurId">
            <option value="">Tous</option>
            @for (c of annuaire.collegues(); track c.id) {
              <option [value]="c.id">{{ c.prenom }} {{ c.nom }}</option>
            }
          </select>
        </div>
        <div>
          <label for="f-objet">Identifiant d'objet</label>
          <input
            id="f-objet"
            type="text"
            formControlName="objetId"
            placeholder="UUID"
            autocomplete="off"
          />
        </div>
        <div>
          <label for="f-du">Du</label>
          <input id="f-du" type="datetime-local" formControlName="du" />
        </div>
        <div>
          <label for="f-au">Au</label>
          <input id="f-au" type="datetime-local" formControlName="au" />
        </div>
        <div>
          <label for="f-taille">Lignes par page</label>
          <select id="f-taille" formControlName="size">
            <option value="25">25</option>
            <option value="50">50</option>
            <option value="100">100</option>
          </select>
        </div>
      </div>
      <div class="rangee">
        <button type="submit" [disabled]="chargement()">Filtrer</button>
        <button type="button" class="secondaire" (click)="reinitialiser()">Réinitialiser</button>
      </div>
    </form>

    @if (erreur(); as message) {
      <p class="alerte erreur" role="alert">{{ message }}</p>
    }

    <div class="tableau" [attr.aria-busy]="chargement()">
      <table>
        <caption class="sr-only">
          Journal d'audit
        </caption>
        <thead>
          <tr>
            <th>Date</th>
            <th>Utilisateur</th>
            <th>Action</th>
            <th>Objet</th>
            <th>Détails</th>
          </tr>
        </thead>
        <tbody>
          @for (l of lignes(); track l.id) {
            <tr>
              <td class="nowrap">{{ l.creeLe | date: 'dd/MM/yyyy HH:mm:ss' }}</td>
              <td>{{ l.utilisateurEmail ?? 'Système ou accès public' }}</td>
              <td>
                <span class="action" [class.grave]="grave(l.action)">{{ l.action }}</span>
              </td>
              <td>
                {{ l.typeObjet }}
                @if (lien(l); as cible) {
                  <a [routerLink]="cible">voir</a>
                }
              </td>
              <td>
                <ul class="details">
                  @for (e of entrees(l.details); track e[0]) {
                    <li>
                      <strong>{{ e[0] }}</strong> {{ e[1] }}
                    </li>
                  }
                </ul>
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="5" class="vide">
                {{ chargement() ? 'Chargement…' : 'Aucune entrée ne correspond.' }}
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>

    <nav class="pagination" aria-label="Pagination">
      <button
        type="button"
        class="secondaire"
        (click)="allerA(page() - 1)"
        [disabled]="page() === 0"
      >
        Précédent
      </button>
      <span>Page {{ page() + 1 }} sur {{ totalPages() }} — {{ total() }} entrée(s)</span>
      <button
        type="button"
        class="secondaire"
        (click)="allerA(page() + 1)"
        [disabled]="page() + 1 >= totalPages()"
      >
        Suivant
      </button>
    </nav>
  `,
  styles: `
    .grille {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
      gap: 0 1rem;
    }
    select {
      width: 100%;
    }
    .rangee {
      display: flex;
      gap: 0.75rem;
      margin-top: 0.75rem;
    }
    .rangee button {
      margin: 0;
    }
    .nowrap {
      white-space: nowrap;
    }
    .action {
      font-family: ui-monospace, monospace;
      font-size: 0.8rem;
      font-weight: 600;
    }
    .action.grave {
      color: var(--erreur);
    }
    .details {
      list-style: none;
      margin: 0;
      padding: 0;
      font-size: 0.85rem;
    }
    .details strong {
      color: var(--texte-doux);
      font-weight: 600;
      margin-right: 0.25rem;
    }
    .pagination {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 1rem;
      margin: 1rem 0;
    }
    .pagination button {
      margin: 0;
    }
  `,
})
export class AuditAdmin {
  private readonly api = inject(AuditApi);
  private readonly fb = inject(FormBuilder);
  protected readonly annuaire = inject(Annuaire);

  protected readonly types = TYPES;
  protected readonly actions = ACTIONS;

  protected readonly formulaire = this.fb.nonNullable.group({
    action: [''],
    typeObjet: [''],
    utilisateurId: [''],
    objetId: [''],
    du: [''],
    au: [''],
    size: ['50'],
  });

  private readonly filtre = signal<FiltreAudit>({ page: 0, size: 50 });
  private readonly resultat = signal<Page<EntreeAudit> | null>(null);

  protected readonly lignes = computed(() => this.resultat()?.content ?? []);
  protected readonly total = computed(() => this.resultat()?.page.totalElements ?? 0);
  protected readonly totalPages = computed(() =>
    Math.max(this.resultat()?.page.totalPages ?? 1, 1),
  );
  protected readonly page = computed(() => this.filtre().page);

  protected readonly chargement = signal(false);
  protected readonly erreur = signal<string | null>(null);

  constructor() {
    this.annuaire.charger();

    toObservable(this.filtre)
      .pipe(
        tap(() => {
          this.chargement.set(true);
          this.erreur.set(null);
        }),
        switchMap((f) =>
          this.api.consulter(f).pipe(
            catchError((e: unknown) => {
              this.erreur.set(
                messageErreur(e, { 403: "Vous n'avez pas accès au journal d'audit." }),
              );
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((resultat) => {
        this.chargement.set(false);
        if (resultat) this.resultat.set(resultat);
      });
  }

  protected appliquer(): void {
    const v = this.formulaire.getRawValue();
    const objetId = v.objetId.trim();
    if (objetId && !estUuid(objetId)) {
      this.erreur.set("L'identifiant d'objet doit être un UUID valide.");
      return;
    }
    const du = this.versInstant(v.du);
    const au = this.versInstant(v.au);
    if ((v.du && !du) || (v.au && !au)) {
      this.erreur.set('Date invalide.');
      return;
    }
    if (du && au && du >= au) {
      this.erreur.set('La date de début doit précéder la date de fin.');
      return;
    }
    this.filtre.set({
      action: v.action.trim() || undefined,
      typeObjet: v.typeObjet || undefined,
      utilisateurId: v.utilisateurId || undefined,
      objetId: objetId || undefined,
      du,
      au,
      page: 0,
      size: Number(v.size) || 50,
    });
  }

  protected reinitialiser(): void {
    this.formulaire.reset({ size: '50' });
    this.filtre.set({ page: 0, size: 50 });
  }

  protected allerA(page: number): void {
    if (page >= 0 && page < this.totalPages()) this.filtre.update((f) => ({ ...f, page }));
  }

  protected grave(action: string): boolean {
    return action === 'ACCES_REFUSE' || action === 'CONNEXION_ECHEC' || action.endsWith('_ECHEC');
  }

  protected entrees(details: Record<string, string> | null): [string, string][] {
    return details ? Object.entries(details) : [];
  }

  protected lien(ligne: EntreeAudit): string[] | null {
    if (!ligne.objetId) return null;
    if (ligne.typeObjet === 'MAIL') return ['/mails', ligne.objetId];
    if (ligne.typeObjet === 'FICHIER') return ['/fichiers', ligne.objetId];
    return null;
  }

  // La saisie est en heure locale : on la convertit en instant universel pour le serveur
  private versInstant(valeur: string): string | undefined {
    if (!valeur) return undefined;
    const date = new Date(valeur);
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
  }
}
