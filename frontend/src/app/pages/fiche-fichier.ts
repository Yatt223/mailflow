import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, Observable, of, switchMap, tap } from 'rxjs';
import { Annuaire } from '../core/annuaire';
import { messageErreur } from '../core/erreurs';
import { FichiersApi } from '../core/fichiers-api';
import {
  estUuid,
  extensionDe,
  formaterTaille,
  LIBELLES_DROIT,
  TAILLE_MAX_FICHIER,
} from '../core/format';
import { FichierDroit, FichierMeta } from '../core/models';
import { Notifications } from '../core/notifications';
import { LiensFichier } from './liens-fichier';
import { PartagesFichier } from './partages-fichier';

@Component({
  selector: 'app-fiche-fichier',
  imports: [ReactiveFormsModule, RouterLink, DatePipe, PartagesFichier, LiensFichier],
  template: `
    <p><a routerLink="/fichiers">← Retour aux fichiers</a></p>

    @if (erreurChargement(); as message) {
      <p class="alerte erreur" role="alert">{{ message }}</p>
    } @else if (fichier(); as f) {
      <header class="entete">
        <h1>{{ f.nom }}</h1>
        <span class="droit">{{ libellesDroit[f.droit] }}</span>
      </header>

      @if (erreurAction(); as message) {
        <p class="alerte erreur" role="alert">{{ message }}</p>
      }

      <section class="carte">
        <dl>
          <dt>Type</dt>
          <dd>{{ f.typeMime }}</dd>
          <dt>Taille</dt>
          <dd>{{ formaterTaille(f.tailleOctets) }}</dd>
          <dt>Propriétaire</dt>
          <dd>
            {{ f.proprietaireId ? annuaire.nom(f.proprietaireId) : "Pièce jointe d'un mail" }}
          </dd>
          <dt>Ajouté le</dt>
          <dd>{{ f.creeLe | date: 'dd/MM/yyyy HH:mm' }}</dd>
          @if (f.mailId) {
            <dt>Origine</dt>
            <dd><a [routerLink]="['/mails', f.mailId]">Voir le mail</a></dd>
          }
        </dl>
      </section>

      <section class="carte">
        <h2>Actions</h2>
        <div class="rangee">
          <button type="button" (click)="telecharger(f)">Télécharger</button>
        </div>

        @if (peutModifier()) {
          <form class="rangee" [formGroup]="formRenommage" (ngSubmit)="renommer()" novalidate>
            <label for="nom-fichier">Nom</label>
            <input id="nom-fichier" type="text" formControlName="base" maxlength="200" />
            <span>{{ extension() }}</span>
            <button type="submit" class="secondaire" [disabled]="occupe()">Renommer</button>
          </form>

          <div class="rangee">
            <label for="remplacement">Remplacer le contenu</label>
            <input #nouveau id="remplacement" type="file" [accept]="extension()" />
            <button
              type="button"
              class="secondaire"
              [disabled]="occupe()"
              (click)="remplacer(nouveau.files); nouveau.value = ''"
            >
              Remplacer
            </button>
          </div>
        }

        @if (estProprietaire()) {
          <div class="rangee">
            @if (!confirmerSuppression()) {
              <button
                type="button"
                class="secondaire danger"
                (click)="confirmerSuppression.set(true)"
              >
                Supprimer…
              </button>
            } @else {
              <span>Supprimer définitivement ce fichier, ses partages et ses liens ?</span>
              <button type="button" class="danger" [disabled]="occupe()" (click)="supprimer()">
                Confirmer la suppression
              </button>
              <button type="button" class="secondaire" (click)="confirmerSuppression.set(false)">
                Annuler
              </button>
            }
          </div>
        }
      </section>

      @if (estProprietaire()) {
        <app-partages-fichier [fichierId]="f.id" />
        <app-liens-fichier [fichierId]="f.id" />
      }
    } @else {
      <p>Chargement…</p>
    }
  `,
  styles: `
    .entete {
      display: flex;
      align-items: center;
      gap: 1rem;
      flex-wrap: wrap;
      margin-bottom: 1rem;
    }
    .entete h1 {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .droit {
      background: var(--primaire-clair);
      color: var(--primaire);
      padding: 0.15rem 0.7rem;
      border-radius: 999px;
      font-size: 0.8rem;
      font-weight: 700;
    }
    .rangee {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
      margin: 0.75rem 0;
    }
    .rangee label,
    .rangee button {
      margin: 0;
    }
    .rangee input[type='text'] {
      flex: 1;
      min-width: 12rem;
      width: auto;
    }
    .rangee input[type='file'] {
      width: auto;
    }
  `,
})
export class FicheFichier {
  // Alimenté par le paramètre :id de la route (withComponentInputBinding)
  readonly id = input.required<string>();

  private readonly api = inject(FichiersApi);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly notifications = inject(Notifications);
  protected readonly annuaire = inject(Annuaire);

  protected readonly libellesDroit = LIBELLES_DROIT;
  protected readonly formaterTaille = formaterTaille;

  protected readonly fichier = signal<FichierDroit | null>(null);
  protected readonly erreurChargement = signal<string | null>(null);
  protected readonly erreurAction = signal<string | null>(null);
  protected readonly occupe = signal(false);
  protected readonly confirmerSuppression = signal(false);

  protected readonly formRenommage = this.fb.nonNullable.group({
    base: ['', [Validators.required, Validators.maxLength(200)]],
  });

  protected readonly estProprietaire = computed(() => this.fichier()?.droit === 'PROPRIETAIRE');
  protected readonly peutModifier = computed(() => {
    const droit = this.fichier()?.droit;
    return droit === 'MODIFICATION' || droit === 'PROPRIETAIRE';
  });
  // Extension actuelle avec son point (.pdf) : elle ne peut pas changer
  protected readonly extension = computed(() => {
    const nom = this.fichier()?.nom ?? '';
    const i = nom.lastIndexOf('.');
    return i > 0 ? nom.slice(i) : '';
  });

  constructor() {
    this.annuaire.charger();

    toObservable(this.id)
      .pipe(
        tap(() => {
          this.fichier.set(null);
          this.erreurChargement.set(null);
          this.erreurAction.set(null);
          this.confirmerSuppression.set(false);
        }),
        switchMap((id) => {
          if (!estUuid(id)) {
            this.erreurChargement.set('Identifiant de fichier invalide.');
            return of(null);
          }
          return this.api.lire(id).pipe(
            catchError((e: unknown) => {
              this.erreurChargement.set(
                messageErreur(e, { 404: "Ce fichier est introuvable ou vous n'y avez pas accès." }),
              );
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((f) => {
        if (f) {
          this.fichier.set(f);
          this.formRenommage.setValue({ base: this.nomBase(f.nom) });
        }
      });
  }

  protected telecharger(f: FichierMeta): void {
    this.erreurAction.set(null);
    this.api
      .telecharger(f)
      .subscribe({ error: (e: unknown) => this.erreurAction.set(this.messageAction(e)) });
  }

  protected renommer(): void {
    const base = this.formRenommage.controls.base.value.trim();
    if (!base || /[\\/]/.test(base)) {
      this.erreurAction.set('Indiquez un nom valide (sans « / » ni « \\ »).');
      return;
    }
    this.executer(this.api.renommer(this.id(), base + this.extension()), 'Fichier renommé.');
  }

  protected remplacer(liste: FileList | null): void {
    const f = this.fichier();
    const nouveau = liste?.item(0);
    if (!f || !nouveau) {
      this.erreurAction.set('Choisissez le fichier de remplacement.');
      return;
    }
    if (extensionDe(nouveau.name) !== extensionDe(f.nom)) {
      this.erreurAction.set(`Le nouveau fichier doit garder l'extension ${this.extension()}.`);
      return;
    }
    if (nouveau.size === 0) {
      this.erreurAction.set('Le fichier est vide.');
      return;
    }
    if (nouveau.size > TAILLE_MAX_FICHIER) {
      this.erreurAction.set('Le fichier dépasse 25 Mo.');
      return;
    }
    this.executer(this.api.remplacer(this.id(), nouveau), 'Contenu remplacé.');
  }

  protected supprimer(): void {
    this.erreurAction.set(null);
    this.occupe.set(true);
    this.api.supprimer(this.id()).subscribe({
      next: () => {
        this.notifications.afficher('Fichier supprimé.');
        void this.router.navigate(['/fichiers']);
      },
      error: (e: unknown) => {
        this.occupe.set(false);
        this.erreurAction.set(this.messageAction(e));
      },
    });
  }

  private executer(action: Observable<FichierMeta>, succes: string): void {
    this.erreurAction.set(null);
    this.occupe.set(true);
    action.subscribe({
      next: (meta) => {
        this.fichier.update((f) => (f ? { ...f, ...meta } : f));
        this.formRenommage.setValue({ base: this.nomBase(meta.nom) });
        this.notifications.afficher(succes);
        this.occupe.set(false);
      },
      error: (e: unknown) => {
        this.occupe.set(false);
        this.erreurAction.set(this.messageAction(e));
      },
    });
  }

  private nomBase(nom: string): string {
    const i = nom.lastIndexOf('.');
    return i > 0 ? nom.slice(0, i) : nom;
  }

  private messageAction(e: unknown): string {
    return messageErreur(e, {
      400: 'Action refusée : vérifiez le nom ou le fichier choisi.',
      403: "Vous n'avez pas le droit d'effectuer cette action.",
      404: 'Ce fichier est introuvable.',
      413: 'Le fichier est trop volumineux.',
      415: "Type de fichier non autorisé, ou contenu qui ne correspond pas à l'extension.",
    });
  }
}
