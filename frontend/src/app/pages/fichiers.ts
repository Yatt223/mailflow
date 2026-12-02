import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, concatMap, from, map, Observable, of, switchMap, tap, toArray } from 'rxjs';
import { Annuaire } from '../core/annuaire';
import { AuthService } from '../core/auth.service';
import { messageErreur } from '../core/erreurs';
import { FichiersApi } from '../core/fichiers-api';
import {
  EXTENSIONS_AUTORISEES,
  extensionDe,
  formaterTaille,
  LIBELLES_DROIT,
  TAILLE_MAX_FICHIER,
} from '../core/format';
import { Droit, FichierMeta, Page } from '../core/models';
import { Notifications } from '../core/notifications';

interface Ligne {
  fichier: FichierMeta;
  droit: Droit | null;
}
type Onglet = 'mes' | 'partages';

const TAILLE_PAGE = 20;

function versPage<T, U>(page: Page<T>, transformer: (element: T) => U): Page<U> {
  return { page: page.page, content: page.content.map(transformer) };
}

@Component({
  selector: 'app-fichiers',
  imports: [RouterLink, DatePipe],
  template: `
    <h1>Fichiers</h1>

    @if (peutDeposer()) {
      <section class="carte depot">
        <label for="depot">Ajouter des fichiers</label>
        <input
          #champ
          id="depot"
          type="file"
          multiple
          [accept]="accept"
          [disabled]="occupe()"
          (change)="deposer(champ.files); champ.value = ''"
        />
        <p class="discret">
          PDF, images, Word, Excel, PowerPoint, OpenDocument, texte ou CSV. 25 Mo au maximum par
          fichier.
        </p>
        @if (progression(); as texte) {
          <p role="status">{{ texte }}</p>
        }
      </section>
    }

    @if (erreur(); as message) {
      <p class="alerte erreur" role="alert">{{ message }}</p>
    }

    <div class="onglets" role="tablist">
      <button
        type="button"
        role="tab"
        [attr.aria-selected]="onglet() === 'mes'"
        [class.actif]="onglet() === 'mes'"
        (click)="choisir('mes')"
      >
        Mes fichiers
      </button>
      <button
        type="button"
        role="tab"
        [attr.aria-selected]="onglet() === 'partages'"
        [class.actif]="onglet() === 'partages'"
        (click)="choisir('partages')"
      >
        Partagés avec moi
      </button>
    </div>

    <div class="tableau" [attr.aria-busy]="chargement()">
      <table>
        <caption class="sr-only">
          Liste des fichiers
        </caption>
        <thead>
          <tr>
            <th>Nom</th>
            <th>Taille</th>
            @if (onglet() === 'partages') {
              <th>Propriétaire</th>
              <th>Votre droit</th>
            }
            <th>Ajouté le</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (l of lignes(); track l.fichier.id) {
            <tr>
              <td>
                <a [routerLink]="['/fichiers', l.fichier.id]">{{ l.fichier.nom }}</a>
              </td>
              <td>{{ taille(l.fichier.tailleOctets) }}</td>
              @if (onglet() === 'partages') {
                <td>
                  {{ l.fichier.proprietaireId ? annuaire.nom(l.fichier.proprietaireId) : '—' }}
                </td>
                <td>{{ l.droit ? libelles[l.droit] : '—' }}</td>
              }
              <td>{{ l.fichier.creeLe | date: 'dd/MM/yyyy HH:mm' }}</td>
              <td>
                <button type="button" class="secondaire" (click)="telecharger(l.fichier)">
                  Télécharger
                </button>
              </td>
            </tr>
          } @empty {
            <tr>
              <td [attr.colspan]="onglet() === 'partages' ? 6 : 4" class="vide">
                @if (chargement()) {
                  Chargement…
                } @else if (onglet() === 'mes') {
                  Vous n'avez pas encore de fichier.
                } @else {
                  Aucun fichier n'est partagé avec vous.
                }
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
      <span>Page {{ page() + 1 }} sur {{ totalPages() }} — {{ total() }} fichier(s)</span>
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
    .depot input[type='file'] {
      margin: 0.25rem 0;
    }
    .onglets {
      display: flex;
      gap: 0.25rem;
      margin: 1.25rem 0 0.75rem;
      border-bottom: 1px solid var(--bordure);
    }
    .onglets button {
      margin: 0;
      background: transparent;
      color: var(--texte);
      border-radius: 8px 8px 0 0;
    }
    .onglets button.actif {
      background: var(--primaire-clair);
      color: var(--primaire);
    }
    .vide {
      text-align: center;
      color: var(--texte-doux);
      padding: 2rem;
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
export class Fichiers {
  private readonly api = inject(FichiersApi);
  private readonly auth = inject(AuthService);
  private readonly notifications = inject(Notifications);
  protected readonly annuaire = inject(Annuaire);

  protected readonly libelles = LIBELLES_DROIT;
  protected readonly taille = formaterTaille;
  protected readonly accept = EXTENSIONS_AUTORISEES.map((e) => `.${e}`).join(',');

  protected readonly onglet = signal<Onglet>('mes');
  protected readonly page = signal(0);
  private readonly rechargement = signal(0);

  private readonly resultat = signal<Page<Ligne> | null>(null);
  protected readonly lignes = computed(() => this.resultat()?.content ?? []);
  protected readonly total = computed(() => this.resultat()?.page.totalElements ?? 0);
  protected readonly totalPages = computed(() =>
    Math.max(this.resultat()?.page.totalPages ?? 1, 1),
  );

  protected readonly chargement = signal(false);
  protected readonly erreur = signal<string | null>(null);
  protected readonly occupe = signal(false);
  protected readonly progression = signal<string | null>(null);
  protected readonly peutDeposer = computed(() =>
    this.auth.possedeRole(['ADMIN', 'MANAGER', 'AGENT']),
  );

  private readonly filtre = computed(() => ({
    onglet: this.onglet(),
    page: this.page(),
    rev: this.rechargement(),
  }));

  constructor() {
    this.annuaire.charger();

    toObservable(this.filtre)
      .pipe(
        tap(() => {
          this.chargement.set(true);
          this.erreur.set(null);
        }),
        switchMap((f) => {
          const requete: Observable<Page<Ligne>> =
            f.onglet === 'mes'
              ? this.api
                  .mesFichiers(f.page, TAILLE_PAGE)
                  .pipe(map((p) => versPage(p, (x): Ligne => ({ fichier: x, droit: null }))))
              : this.api
                  .partagesAvecMoi(f.page, TAILLE_PAGE)
                  .pipe(map((p) => versPage(p, (x): Ligne => ({ fichier: x, droit: x.droit }))));
          return requete.pipe(
            catchError((e: unknown) => {
              this.erreur.set(messageErreur(e));
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((resultat) => {
        this.chargement.set(false);
        if (resultat) this.resultat.set(resultat);
      });
  }

  protected choisir(onglet: Onglet): void {
    this.onglet.set(onglet);
    this.page.set(0);
  }

  protected allerA(page: number): void {
    if (page >= 0 && page < this.totalPages()) this.page.set(page);
  }

  protected telecharger(fichier: FichierMeta): void {
    this.erreur.set(null);
    this.api.telecharger(fichier).subscribe({
      error: (e: unknown) =>
        this.erreur.set(
          messageErreur(e, {
            404: 'Ce fichier est introuvable.',
            403: "Vous n'avez pas le droit de le télécharger.",
          }),
        ),
    });
  }

  protected deposer(liste: FileList | null): void {
    if (!liste || liste.length === 0) return;

    const refus: string[] = [];
    const aDeposer: File[] = [];
    for (const fichier of Array.from(liste)) {
      if (!EXTENSIONS_AUTORISEES.includes(extensionDe(fichier.name))) {
        refus.push(`${fichier.name} (type non autorisé)`);
      } else if (fichier.size === 0) {
        refus.push(`${fichier.name} (fichier vide)`);
      } else if (fichier.size > TAILLE_MAX_FICHIER) {
        refus.push(`${fichier.name} (plus de 25 Mo)`);
      } else {
        aDeposer.push(fichier);
      }
    }
    this.erreur.set(refus.length > 0 ? `Non déposés : ${refus.join(', ')}.` : null);
    if (aDeposer.length === 0) return;

    this.occupe.set(true);
    from(aDeposer)
      .pipe(
        concatMap((fichier, i) => {
          this.progression.set(`Dépôt ${i + 1}/${aDeposer.length}…`);
          return this.api.televerser(fichier).pipe(
            map(() => null as string | null),
            catchError((e: unknown) =>
              of(
                `${fichier.name} (${e instanceof HttpErrorResponse && e.status === 415 ? 'type non autorisé' : 'refusé par le serveur'})`,
              ),
            ),
          );
        }),
        toArray(),
      )
      .subscribe((resultats) => {
        const echecs = resultats.filter((r): r is string => r !== null);
        const reussis = resultats.length - echecs.length;
        this.occupe.set(false);
        this.progression.set(null);

        const tous = [...refus, ...echecs];
        this.erreur.set(tous.length > 0 ? `Non déposés : ${tous.join(', ')}.` : null);
        if (reussis > 0) {
          this.notifications.afficher(`${reussis} fichier(s) déposé(s).`);
          this.onglet.set('mes');
          this.page.set(0);
          this.rechargement.update((n) => n + 1);
        }
      });
  }
}
