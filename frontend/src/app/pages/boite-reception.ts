import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, debounceTime, of, switchMap, tap } from 'rxjs';
import { Annuaire } from '../core/annuaire';
import { AuthService } from '../core/auth.service';
import { messageErreur } from '../core/erreurs';
import { LIBELLES_STATUT } from '../core/format';
import { MailsApi } from '../core/mails-api';
import { MailResume, Page, STATUTS, StatutMail } from '../core/models';

const TAILLE_PAGE = 20;

@Component({
  selector: 'app-boite-reception',
  imports: [RouterLink, DatePipe],
  template: `
    <div class="titre-ligne">
      <h1>Boîte de réception</h1>
      @if (peutFiltrerMesMails()) {
        <a class="bouton" routerLink="/mails/nouveau">Nouveau mail</a>
      }
    </div>

    <form class="filtres" (submit)="$event.preventDefault()">
      <div>
        <label for="recherche">Rechercher</label>
        <input
          #champ
          id="recherche"
          type="search"
          placeholder="Objet, expéditeur ou texte"
          [value]="q()"
          (input)="rechercher(champ.value)"
        />
      </div>
      <div>
        <label for="statut">Statut</label>
        <select #choix id="statut" (change)="filtrerStatut(choix.value)">
          <option value="">Tous</option>
          @for (s of statuts; track s) {
            <option [value]="s" [selected]="statut() === s">{{ libelles[s] }}</option>
          }
        </select>
      </div>
      @if (peutFiltrerMesMails()) {
        <label class="case">
          <input
            #coche
            type="checkbox"
            [checked]="mesMails()"
            (change)="filtrerMesMails(coche.checked)"
          />
          Mes mails
        </label>
      }
    </form>

    @if (erreur(); as message) {
      <p class="alerte erreur" role="alert">{{ message }}</p>
    }

    <div class="tableau" [attr.aria-busy]="chargement()">
      <table>
        <caption class="sr-only">
          Liste des mails
        </caption>
        <thead>
          <tr>
            <th>Statut</th>
            <th>Expéditeur</th>
            <th>Objet</th>
            <th>Assigné à</th>
            <th>Date</th>
          </tr>
        </thead>
        <tbody>
          @for (m of mails(); track m.id) {
            <tr>
              <td>
                <span class="statut" [attr.data-statut]="m.statut">{{ libelles[m.statut] }}</span>
              </td>
              <td>
                @if (m.direction === 'SORTANT') {
                  <span class="discret">À : {{ m.destinataires }}</span>
                } @else {
                  {{ m.expediteur }}
                }
              </td>
              <td>
                <a [routerLink]="['/mails', m.id]">{{ m.objet || '(sans objet)' }}</a>
              </td>
              <td>{{ annuaire.nom(m.assigneA) }}</td>
              <td>{{ m.recuLe | date: 'dd/MM/yyyy HH:mm' }}</td>
            </tr>
          } @empty {
            <tr>
              <td colspan="5" class="vide">
                @if (chargement()) {
                  Chargement…
                } @else {
                  Aucun mail ne correspond à votre recherche.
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
      <span>Page {{ page() + 1 }} sur {{ totalPages() }} — {{ total() }} mail(s)</span>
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
    .filtres {
      display: flex;
      flex-wrap: wrap;
      gap: 1rem;
      align-items: end;
      margin: 1rem 0;
    }
    .filtres label {
      margin: 0 0 0.25rem;
    }
    .filtres .case {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      font-weight: 500;
      margin: 0 0 0.5rem;
    }
    .tableau {
      overflow-x: auto;
      background: var(--fond-carte);
      border: 1px solid var(--bordure);
      border-radius: 12px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      text-align: left;
      padding: 0.65rem 0.9rem;
      border-bottom: 1px solid var(--bordure);
      vertical-align: top;
    }
    th {
      font-size: 0.8rem;
      text-transform: uppercase;
      color: var(--texte-doux);
    }
    tbody tr:last-child td {
      border-bottom: 0;
    }
    td a {
      font-weight: 600;
      text-decoration: none;
    }
    td a:hover {
      text-decoration: underline;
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
export class BoiteReception {
  private readonly api = inject(MailsApi);
  protected readonly auth = inject(AuthService);
  protected readonly annuaire = inject(Annuaire);

  protected readonly statuts = STATUTS;
  protected readonly libelles = LIBELLES_STATUT;

  protected readonly q = signal('');
  protected readonly statut = signal<StatutMail | ''>('');
  protected readonly mesMails = signal(false);
  protected readonly page = signal(0);

  private readonly resultat = signal<Page<MailResume> | null>(null);
  protected readonly mails = computed(() => this.resultat()?.content ?? []);
  protected readonly total = computed(() => this.resultat()?.page.totalElements ?? 0);
  protected readonly totalPages = computed(() =>
    Math.max(this.resultat()?.page.totalPages ?? 1, 1),
  );

  protected readonly chargement = signal(false);
  protected readonly erreur = signal<string | null>(null);
  protected readonly peutFiltrerMesMails = computed(() =>
    this.auth.possedeRole(['ADMIN', 'MANAGER', 'AGENT']),
  );

  private readonly filtre = computed(() => ({
    q: this.q().trim(),
    statut: this.statut(),
    mes: this.mesMails(),
    page: this.page(),
  }));

  constructor() {
    this.annuaire.charger();

    toObservable(this.filtre)
      .pipe(
        debounceTime(250),
        tap(() => {
          this.chargement.set(true);
          this.erreur.set(null);
        }),
        // switchMap annule la requête précédente : une réponse lente n'écrase jamais une plus récente
        switchMap((f) =>
          this.api
            .lister({
              q: f.q,
              statut: f.statut,
              assigneA: f.mes ? this.auth.session()?.utilisateurId : undefined,
              page: f.page,
              size: TAILLE_PAGE,
            })
            .pipe(
              catchError((e: unknown) => {
                this.erreur.set(messageErreur(e));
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

  protected rechercher(texte: string): void {
    this.q.set(texte);
    this.page.set(0);
  }

  protected filtrerStatut(valeur: string): void {
    this.statut.set((STATUTS as string[]).includes(valeur) ? (valeur as StatutMail) : '');
    this.page.set(0);
  }

  protected filtrerMesMails(coche: boolean): void {
    this.mesMails.set(coche);
    this.page.set(0);
  }

  protected allerA(page: number): void {
    if (page >= 0 && page < this.totalPages()) this.page.set(page);
  }
}
