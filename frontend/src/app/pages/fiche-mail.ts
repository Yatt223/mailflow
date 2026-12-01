import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, Observable, of, switchMap, tap } from 'rxjs';
import { Annuaire } from '../core/annuaire';
import { AuthService } from '../core/auth.service';
import { messageErreur } from '../core/erreurs';
import { FichiersApi } from '../core/fichiers-api';
import { estUuid, formaterTaille, LIBELLES_STATUT } from '../core/format';
import { MailsApi } from '../core/mails-api';
import { FichierMeta, MailDetail, StatutMail } from '../core/models';
import { Notifications } from '../core/notifications';
import { ReponseMail } from './reponse-mail';

@Component({
  selector: 'app-fiche-mail',
  imports: [RouterLink, DatePipe, ReponseMail],
  template: `
    <p><a routerLink="/mails">← Retour à la boîte de réception</a></p>

    @if (erreurChargement(); as message) {
      <p class="alerte erreur" role="alert">{{ message }}</p>
    } @else if (mail(); as m) {
      <header class="entete">
        <h1>{{ m.objet || '(sans objet)' }}</h1>
        <div class="etiquettes">
          <span class="statut" [attr.data-statut]="m.statut">{{ libelles[m.statut] }}</span>
          <span class="discret">{{ m.direction === 'SORTANT' ? 'Envoyé' : 'Reçu' }}</span>
        </div>
      </header>

      @if (info(); as message) {
        <p class="alerte info" role="status">{{ message }}</p>
      }
      @if (reponseId(); as rid) {
        <p><a [routerLink]="['/mails', rid]">Voir la réponse envoyée</a></p>
      }
      @if (erreurAction(); as message) {
        <p class="alerte erreur" role="alert">{{ message }}</p>
      }

      <section class="carte">
        <dl>
          <dt>De</dt>
          <dd>{{ m.expediteur }}</dd>
          <dt>À</dt>
          <dd>{{ m.destinataires.join(', ') }}</dd>
          @if (m.copie.length > 0) {
            <dt>Cc</dt>
            <dd>{{ m.copie.join(', ') }}</dd>
          }
          <dt>Date</dt>
          <dd>{{ m.recuLe | date: 'dd/MM/yyyy HH:mm' }}</dd>
          <dt>Assigné à</dt>
          <dd>{{ annuaire.nom(m.assigneA) }}</dd>
        </dl>
      </section>

      <section class="carte" aria-label="Actions sur le mail">
        <h2>Actions</h2>

        @if (peutRepondre()) {
          <div class="rangee">
            <button type="button" [disabled]="occupe()" (click)="ouvrirReponse('simple')">
              Répondre
            </button>
            <button
              type="button"
              class="secondaire"
              [disabled]="occupe()"
              (click)="ouvrirReponse('tous')"
            >
              Répondre à tous
            </button>
          </div>
        }

        @if (peutPrendre() || suivants().length > 0) {
          <div class="rangee">
            @if (peutPrendre()) {
              <button type="button" class="secondaire" [disabled]="occupe()" (click)="prendre()">
                Prendre en charge
              </button>
            }
            @for (cible of suivants(); track cible) {
              <button
                type="button"
                class="secondaire"
                [disabled]="occupe()"
                (click)="changerStatut(cible)"
              >
                {{ libelleAction(cible, m.statut) }}
              </button>
            }
          </div>
        }

        @if (estGestionnaire()) {
          <div class="rangee">
            <label for="assigne">Assigner à</label>
            <select #personne id="assigne">
              @for (u of annuaire.assignables(); track u.id) {
                <option [value]="u.id" [selected]="u.id === m.assigneA">
                  {{ u.prenom }} {{ u.nom }} ({{ u.role }})
                </option>
              }
            </select>
            <button
              type="button"
              class="secondaire"
              [disabled]="occupe() || !personne.value"
              (click)="assigner(personne.value)"
            >
              Assigner
            </button>
          </div>
        }

        @if (estAdmin()) {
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
              <span>Supprimer définitivement ce mail et ses pièces jointes ?</span>
              <button type="button" class="danger" [disabled]="occupe()" (click)="supprimer()">
                Confirmer la suppression
              </button>
              <button type="button" class="secondaire" (click)="confirmerSuppression.set(false)">
                Annuler
              </button>
            }
          </div>
        }

        @if (!aDesActions()) {
          <p class="discret">Aucune action disponible pour ce mail avec votre rôle.</p>
        }
      </section>

      @if (modeReponse() !== 'aucun') {
        <app-reponse-mail
          [mail]="m"
          [repondreATous]="modeReponse() === 'tous'"
          (annule)="modeReponse.set('aucun')"
          (repondu)="apresReponse($event)"
        />
      }

      <section class="carte">
        <h2>Message</h2>
        <pre class="corps">{{ m.corps }}</pre>
      </section>

      <section class="carte">
        <h2>Pièces jointes</h2>
        @if (pieces().length === 0) {
          <p class="discret">Aucune pièce jointe.</p>
        } @else {
          <ul class="pieces">
            @for (p of pieces(); track p.id) {
              <li>
                <span
                  >{{ p.nom }}
                  <small class="discret">({{ formaterTaille(p.tailleOctets) }})</small></span
                >
                <button type="button" class="secondaire" (click)="telecharger(p)">
                  Télécharger
                </button>
              </li>
            }
          </ul>
        }
        @if (m.piecesIgnorees > 0) {
          <p class="alerte info">
            {{ m.piecesIgnorees }} pièce(s) jointe(s) non importée(s) : type non autorisé ou trop
            volumineuse.
          </p>
        }
      </section>
    } @else {
      <p>Chargement…</p>
    }
  `,
  styles: `
    .entete {
      margin-bottom: 1rem;
    }
    .etiquettes {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }
    .rangee {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
      margin: 0.5rem 0;
    }
    .rangee label,
    .rangee button {
      margin: 0;
    }
    .corps {
      background: #fff;
      color: var(--texte);
      border: 1px solid var(--bordure);
      font-family: inherit;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .pieces {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .pieces li {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 1rem;
      padding: 0.4rem 0;
      border-bottom: 1px solid var(--bordure);
    }
    .pieces li:last-child {
      border-bottom: 0;
    }
    .pieces button {
      margin: 0;
    }
  `,
})
export class FicheMail {
  // Alimenté par le paramètre :id de la route (withComponentInputBinding)
  readonly id = input.required<string>();

  private readonly mails = inject(MailsApi);
  private readonly fichiers = inject(FichiersApi);
  private readonly router = inject(Router);
  private readonly notifications = inject(Notifications);
  protected readonly auth = inject(AuthService);
  protected readonly annuaire = inject(Annuaire);

  protected readonly libelles = LIBELLES_STATUT;
  protected readonly formaterTaille = formaterTaille;

  protected readonly mail = signal<MailDetail | null>(null);
  protected readonly pieces = signal<FichierMeta[]>([]);
  protected readonly erreurChargement = signal<string | null>(null);
  protected readonly erreurAction = signal<string | null>(null);
  protected readonly info = signal<string | null>(null);
  protected readonly occupe = signal(false);
  protected readonly confirmerSuppression = signal(false);
  protected readonly modeReponse = signal<'aucun' | 'simple' | 'tous'>('aucun');
  protected readonly reponseId = signal<string | null>(null);

  protected readonly estGestionnaire = computed(() => this.auth.possedeRole(['ADMIN', 'MANAGER']));
  protected readonly estAdmin = computed(() => this.auth.role() === 'ADMIN');
  protected readonly peutRepondre = computed(
    () => this.mail() !== null && this.auth.possedeRole(['ADMIN', 'MANAGER', 'AGENT']),
  );

  protected readonly peutPrendre = computed(() => {
    const m = this.mail();
    return (
      m !== null && m.assigneA === null && this.auth.possedeRole(['ADMIN', 'MANAGER', 'AGENT'])
    );
  });

  // Mêmes règles que le serveur : un agent ne change que ses mails ; seul un gestionnaire rouvre un mail traité
  protected readonly suivants = computed<StatutMail[]>(() => {
    const m = this.mail();
    if (!m) return [];
    const mien = this.auth.role() === 'AGENT' && m.assigneA === this.auth.session()?.utilisateurId;
    if (!this.estGestionnaire() && !mien) return [];
    switch (m.statut) {
      case 'NOUVEAU':
        return ['EN_COURS'];
      case 'EN_COURS':
        return ['TRAITE'];
      case 'TRAITE':
        return this.estGestionnaire() ? ['EN_COURS'] : [];
    }
  });

  protected readonly aDesActions = computed(
    () =>
      this.peutRepondre() ||
      this.peutPrendre() ||
      this.suivants().length > 0 ||
      this.estGestionnaire() ||
      this.estAdmin(),
  );

  constructor() {
    this.annuaire.charger();

    toObservable(this.id)
      .pipe(
        tap(() => {
          this.mail.set(null);
          this.pieces.set([]);
          this.erreurChargement.set(null);
          this.erreurAction.set(null);
          this.info.set(null);
          this.confirmerSuppression.set(false);
          this.modeReponse.set('aucun');
          this.reponseId.set(null);
        }),
        switchMap((id) => {
          if (!estUuid(id)) {
            this.erreurChargement.set('Identifiant de mail invalide.');
            return of(null);
          }
          return forkJoin({ mail: this.mails.lire(id), pieces: this.mails.piecesJointes(id) }).pipe(
            catchError((e: unknown) => {
              this.erreurChargement.set(
                messageErreur(e, { 404: "Ce mail est introuvable ou vous n'y avez pas accès." }),
              );
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((resultat) => {
        if (resultat) {
          this.mail.set(resultat.mail);
          this.pieces.set(resultat.pieces);
        }
      });
  }

  protected libelleAction(cible: StatutMail, actuel: StatutMail): string {
    if (actuel === 'TRAITE') return 'Rouvrir le mail';
    return cible === 'TRAITE' ? 'Marquer comme traité' : 'Passer en cours';
  }

  protected ouvrirReponse(mode: 'simple' | 'tous'): void {
    this.modeReponse.set(mode);
  }

  protected apresReponse(reponse: MailDetail): void {
    this.modeReponse.set('aucun');
    this.reponseId.set(reponse.id);
    this.notifications.afficher('Réponse envoyée.');
    // Le mail d'origine a pu changer (pris en charge, passé en cours)
    this.mails.lire(this.id()).subscribe({ next: (m) => this.mail.set(m) });
  }

  protected prendre(): void {
    this.executer(this.mails.prendre(this.id()), 'Mail pris en charge.');
  }

  protected changerStatut(cible: StatutMail): void {
    this.executer(
      this.mails.changerStatut(this.id(), cible),
      `Statut mis à jour : ${LIBELLES_STATUT[cible]}.`,
    );
  }

  protected assigner(utilisateurId: string): void {
    this.executer(this.mails.assigner(this.id(), utilisateurId), 'Mail assigné.');
  }

  protected supprimer(): void {
    this.erreurAction.set(null);
    this.occupe.set(true);
    this.mails.supprimer(this.id()).subscribe({
      next: () => void this.router.navigate(['/mails']),
      error: (e: unknown) => {
        this.occupe.set(false);
        this.erreurAction.set(this.messageAction(e));
      },
    });
  }

  protected telecharger(piece: FichierMeta): void {
    this.erreurAction.set(null);
    this.fichiers.telecharger(piece).subscribe({
      error: (e: unknown) =>
        this.erreurAction.set(
          messageErreur(e, {
            404: 'Ce fichier est introuvable.',
            403: "Vous n'avez pas le droit de le télécharger.",
          }),
        ),
    });
  }

  private executer(action: Observable<MailDetail>, succes: string): void {
    this.erreurAction.set(null);
    this.info.set(null);
    this.occupe.set(true);
    action.subscribe({
      next: (m) => {
        this.mail.set(m);
        this.info.set(succes);
        this.occupe.set(false);
      },
      error: (e: unknown) => {
        this.occupe.set(false);
        this.erreurAction.set(this.messageAction(e));
      },
    });
  }

  private messageAction(e: unknown): string {
    return messageErreur(e, {
      400: 'Action refusée : vérifiez la sélection.',
      403: "Vous n'avez pas le droit d'effectuer cette action.",
      404: 'Ce mail est introuvable.',
      409: "Action impossible dans l'état actuel du mail (déjà pris en charge, ou transition interdite).",
    });
  }
}
