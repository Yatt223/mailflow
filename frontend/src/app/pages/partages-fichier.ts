import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { catchError, forkJoin, of, switchMap, tap } from 'rxjs';
import { Annuaire } from '../core/annuaire';
import { AuthService } from '../core/auth.service';
import { EquipesApi } from '../core/equipes-api';
import { messageErreur } from '../core/erreurs';
import { FichiersApi } from '../core/fichiers-api';
import { LIBELLES_DROIT } from '../core/format';
import { Equipe, Partage, PartageRequest } from '../core/models';
import { Notifications } from '../core/notifications';

type TypeCible = 'utilisateur' | 'equipe';
type DroitPartage = 'LECTURE' | 'MODIFICATION';

@Component({
  selector: 'app-partages-fichier',
  imports: [ReactiveFormsModule, DatePipe],
  template: `
    <section class="carte">
      <h2>Partage</h2>

      @if (erreur(); as message) {
        <p class="alerte erreur" role="alert">{{ message }}</p>
      }

      @if (chargement()) {
        <p>Chargement…</p>
      } @else if (partages().length === 0) {
        <p class="discret">Ce fichier n'est partagé avec personne.</p>
      } @else {
        <div class="tableau">
          <table>
            <thead>
              <tr>
                <th>Destinataire</th>
                <th>Droit</th>
                <th>Expire</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (p of partages(); track p.id) {
                <tr>
                  <td>{{ destinataire(p) }}</td>
                  <td>{{ libelles[p.droit] }}</td>
                  <td>{{ p.expireLe ? (p.expireLe | date: 'dd/MM/yyyy HH:mm') : 'Jamais' }}</td>
                  <td>
                    <button
                      type="button"
                      class="secondaire"
                      [disabled]="occupe()"
                      (click)="retirer(p)"
                    >
                      Retirer
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      <form [formGroup]="formulaire" (ngSubmit)="partager()" novalidate>
        <h3>Ajouter ou modifier un partage</h3>
        <div class="grille">
          <div>
            <label for="type-cible">Partager avec</label>
            <select id="type-cible" formControlName="type">
              <option value="utilisateur">Un utilisateur</option>
              <option value="equipe">Une équipe</option>
            </select>
          </div>
          <div>
            <label for="cible">{{
              typeCible() === 'utilisateur' ? 'Utilisateur' : 'Équipe'
            }}</label>
            <select id="cible" formControlName="cible">
              <option value="">— Choisir —</option>
              @if (typeCible() === 'utilisateur') {
                @for (c of destinatairesPossibles(); track c.id) {
                  <option [value]="c.id">{{ c.prenom }} {{ c.nom }} ({{ c.role }})</option>
                }
              } @else {
                @for (e of equipes(); track e.id) {
                  <option [value]="e.id">{{ e.nom }}</option>
                }
              }
            </select>
          </div>
          <div>
            <label for="droit">Droit</label>
            <select id="droit" formControlName="droit">
              <option value="LECTURE">Lecture</option>
              <option value="MODIFICATION">Modification</option>
            </select>
          </div>
          <div>
            <label for="expire">Expire le (facultatif)</label>
            <input id="expire" type="datetime-local" formControlName="expire" [min]="minExpire" />
          </div>
        </div>
        <button type="submit" [disabled]="occupe()">Enregistrer le partage</button>
        <p class="discret">
          Un partage existant avec le même destinataire est mis à jour. Un auditeur reste en lecture
          seule.
        </p>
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
  `,
})
export class PartagesFichier {
  readonly fichierId = input.required<string>();

  private readonly api = inject(FichiersApi);
  private readonly equipesApi = inject(EquipesApi);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly notifications = inject(Notifications);
  protected readonly annuaire = inject(Annuaire);

  protected readonly libelles = LIBELLES_DROIT;
  protected readonly partages = signal<Partage[]>([]);
  protected readonly equipes = signal<Equipe[]>([]);
  protected readonly chargement = signal(true);
  protected readonly erreur = signal<string | null>(null);
  protected readonly occupe = signal(false);

  // Date minimale du sélecteur, en heure locale (format yyyy-MM-ddTHH:mm)
  protected readonly minExpire = new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);

  protected readonly formulaire = this.fb.nonNullable.group({
    type: ['utilisateur' as TypeCible],
    cible: [''],
    droit: ['LECTURE' as DroitPartage],
    expire: [''],
  });

  protected readonly typeCible = toSignal(this.formulaire.controls.type.valueChanges, {
    initialValue: this.formulaire.controls.type.value,
  });

  protected readonly destinatairesPossibles = computed(() =>
    this.annuaire.collegues().filter((c) => c.id !== this.auth.session()?.utilisateurId),
  );

  constructor() {
    this.annuaire.charger();
    this.formulaire.controls.type.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.formulaire.controls.cible.setValue(''));

    toObservable(this.fichierId)
      .pipe(
        tap(() => {
          this.chargement.set(true);
          this.erreur.set(null);
        }),
        switchMap((id) =>
          forkJoin({ partages: this.api.partages(id), equipes: this.equipesApi.lister() }).pipe(
            catchError((e: unknown) => {
              this.erreur.set(
                messageErreur(e, { 403: 'Seul le propriétaire peut gérer le partage.' }),
              );
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((resultat) => {
        this.chargement.set(false);
        if (resultat) {
          this.partages.set(resultat.partages);
          this.equipes.set(resultat.equipes);
        }
      });
  }

  protected destinataire(p: Partage): string {
    if (p.utilisateurId) return this.annuaire.nom(p.utilisateurId);
    const equipe = this.equipes().find((e) => e.id === p.equipeId);
    return equipe ? `Équipe ${equipe.nom}` : 'Une équipe';
  }

  protected partager(): void {
    const v = this.formulaire.getRawValue();
    if (!v.cible) {
      this.erreur.set('Choisissez un destinataire.');
      return;
    }

    let expireLe: string | undefined;
    if (v.expire) {
      const date = new Date(v.expire);
      if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) {
        this.erreur.set("La date d'expiration doit être dans le futur.");
        return;
      }
      expireLe = date.toISOString();
    }

    if (v.type === 'utilisateur' && v.droit === 'MODIFICATION') {
      const cible = this.annuaire.collegues().find((c) => c.id === v.cible);
      if (cible?.role === 'AUDITEUR') {
        this.erreur.set('Un auditeur est en lecture seule : choisissez le droit « Lecture ».');
        return;
      }
    }

    const demande: PartageRequest =
      v.type === 'utilisateur'
        ? { utilisateurId: v.cible, droit: v.droit, expireLe }
        : { equipeId: v.cible, droit: v.droit, expireLe };

    this.erreur.set(null);
    this.occupe.set(true);
    this.api.partager(this.fichierId(), demande).subscribe({
      next: (partage) => {
        this.partages.update((liste) => [...liste.filter((p) => p.id !== partage.id), partage]);
        this.formulaire.patchValue({ cible: '', expire: '' });
        this.notifications.afficher('Partage enregistré.');
        this.occupe.set(false);
      },
      error: (e: unknown) => {
        this.occupe.set(false);
        this.erreur.set(
          messageErreur(e, {
            400: "Partage impossible : vérifiez le destinataire, le droit (un auditeur est en lecture seule) et la date d'expiration.",
            403: 'Seul le propriétaire peut partager ce fichier.',
            404: 'Ce fichier est introuvable.',
            409: 'Ce partage existe déjà.',
          }),
        );
      },
    });
  }

  protected retirer(partage: Partage): void {
    this.erreur.set(null);
    this.occupe.set(true);
    this.api.retirerPartage(this.fichierId(), partage.id).subscribe({
      next: () => {
        this.partages.update((liste) => liste.filter((p) => p.id !== partage.id));
        this.notifications.afficher('Partage retiré.');
        this.occupe.set(false);
      },
      error: (e: unknown) => {
        this.occupe.set(false);
        this.erreur.set(messageErreur(e, { 404: 'Ce partage est introuvable.' }));
      },
    });
  }
}
