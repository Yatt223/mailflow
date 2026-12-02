import { DatePipe } from '@angular/common';
import { Component, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { catchError, of, switchMap, tap } from 'rxjs';
import { messageErreur } from '../core/erreurs';
import { FichiersApi } from '../core/fichiers-api';
import { Lien } from '../core/models';
import { Notifications } from '../core/notifications';

interface LienAffiche {
  url: string;
  expireLe: string;
  maxTelechargements: number | null;
}

@Component({
  selector: 'app-liens-fichier',
  imports: [ReactiveFormsModule, DatePipe],
  template: `
    <section class="carte">
      <h2>Liens de téléchargement</h2>
      <p class="discret">
        Toute personne qui possède un lien peut télécharger le fichier, sans compte. Choisissez une
        durée courte et, si possible, un nombre de téléchargements limité.
      </p>

      @if (erreur(); as message) {
        <p class="alerte erreur" role="alert">{{ message }}</p>
      }

      @if (nouveau(); as lien) {
        <div class="alerte info" role="status">
          <strong>Lien créé. Copiez-le maintenant : il ne sera plus affiché.</strong>
          <div class="rangee">
            <input #champ type="text" readonly [value]="lien.url" (focus)="champ.select()" />
            <button type="button" class="secondaire" (click)="copier(lien.url)">Copier</button>
          </div>
          <span>
            Valable jusqu'au {{ lien.expireLe | date: 'dd/MM/yyyy HH:mm' }}
            @if (lien.maxTelechargements) {
              , {{ lien.maxTelechargements }} téléchargement(s) au maximum
            }
            .
          </span>
        </div>
      }

      @if (chargement()) {
        <p>Chargement…</p>
      } @else if (liens().length === 0) {
        <p class="discret">Aucun lien pour ce fichier.</p>
      } @else {
        <div class="tableau">
          <table>
            <thead>
              <tr>
                <th>État</th>
                <th>Expire le</th>
                <th>Téléchargements</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (l of liens(); track l.id) {
                <tr>
                  <td>{{ etat(l) }}</td>
                  <td>{{ l.expireLe | date: 'dd/MM/yyyy HH:mm' }}</td>
                  <td>
                    {{ l.nbTelechargements }}
                    @if (l.maxTelechargements) {
                      / {{ l.maxTelechargements }}
                    }
                  </td>
                  <td>
                    <button
                      type="button"
                      class="secondaire"
                      [disabled]="occupe()"
                      (click)="revoquer(l)"
                    >
                      Révoquer
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      <form [formGroup]="formulaire" (ngSubmit)="creer()" novalidate>
        <h3>Créer un lien</h3>
        <div class="grille">
          <div>
            <label for="duree">Durée de validité</label>
            <select id="duree" formControlName="duree">
              <option value="1">1 heure</option>
              <option value="4">4 heures</option>
              <option value="24">24 heures</option>
              <option value="72">3 jours</option>
              <option value="168">7 jours (maximum)</option>
            </select>
          </div>
          <div>
            <label for="max">Téléchargements maximum (facultatif)</label>
            <input
              id="max"
              type="number"
              min="1"
              max="100"
              formControlName="max"
              placeholder="Illimité"
            />
          </div>
        </div>
        <button type="submit" [disabled]="occupe()">Créer le lien</button>
      </form>
    </section>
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
      align-items: center;
      margin: 0.5rem 0;
    }
    .rangee button {
      margin: 0;
    }
  `,
})
export class LiensFichier {
  readonly fichierId = input.required<string>();

  private readonly api = inject(FichiersApi);
  private readonly fb = inject(FormBuilder);
  private readonly notifications = inject(Notifications);

  protected readonly liens = signal<Lien[]>([]);
  protected readonly nouveau = signal<LienAffiche | null>(null);
  protected readonly chargement = signal(true);
  protected readonly erreur = signal<string | null>(null);
  protected readonly occupe = signal(false);

  protected readonly formulaire = this.fb.group({
    duree: ['24'],
    max: [null as number | null, [Validators.min(1), Validators.max(100)]],
  });

  constructor() {
    toObservable(this.fichierId)
      .pipe(
        tap(() => {
          this.chargement.set(true);
          this.erreur.set(null);
          this.nouveau.set(null);
        }),
        switchMap((id) =>
          this.api.liens(id).pipe(
            catchError((e: unknown) => {
              this.erreur.set(
                messageErreur(e, { 403: 'Seul le propriétaire peut gérer les liens.' }),
              );
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((liens) => {
        this.chargement.set(false);
        if (liens) this.liens.set(liens);
      });
  }

  protected etat(lien: Lien): string {
    if (lien.actif) return 'Actif';
    return new Date(lien.expireLe).getTime() <= Date.now() ? 'Expiré' : 'Épuisé';
  }

  protected creer(): void {
    if (this.formulaire.invalid) {
      this.erreur.set('Le nombre de téléchargements doit être compris entre 1 et 100.');
      return;
    }
    const { duree, max } = this.formulaire.getRawValue();
    this.erreur.set(null);
    this.occupe.set(true);

    this.api.creerLien(this.fichierId(), Number(duree) || 24, max).subscribe({
      next: (cree) => {
        // Le jeton n'est connu qu'ici : le serveur n'en garde que l'empreinte
        this.nouveau.set({
          url: `${window.location.origin}/lien/${cree.jeton}`,
          expireLe: cree.expireLe,
          maxTelechargements: cree.maxTelechargements,
        });
        this.liens.update((liste) => [
          {
            id: cree.id,
            expireLe: cree.expireLe,
            maxTelechargements: cree.maxTelechargements,
            nbTelechargements: 0,
            actif: true,
            creeLe: new Date().toISOString(),
          },
          ...liste,
        ]);
        this.occupe.set(false);
      },
      error: (e: unknown) => {
        this.occupe.set(false);
        this.erreur.set(
          messageErreur(e, {
            400: 'Durée ou nombre de téléchargements invalide (7 jours et 100 téléchargements au maximum).',
            403: 'Seul le propriétaire peut créer un lien.',
            404: 'Ce fichier est introuvable.',
          }),
        );
      },
    });
  }

  protected revoquer(lien: Lien): void {
    this.erreur.set(null);
    this.occupe.set(true);
    this.api.revoquerLien(this.fichierId(), lien.id).subscribe({
      next: () => {
        this.liens.update((liste) => liste.filter((l) => l.id !== lien.id));
        this.notifications.afficher('Lien révoqué.');
        this.occupe.set(false);
      },
      error: (e: unknown) => {
        this.occupe.set(false);
        this.erreur.set(messageErreur(e, { 404: 'Ce lien est introuvable.' }));
      },
    });
  }

  protected async copier(url: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(url);
      this.notifications.afficher('Lien copié.');
    } catch {
      this.erreur.set('Copie impossible : sélectionnez le lien et copiez-le manuellement.');
    }
  }
}
