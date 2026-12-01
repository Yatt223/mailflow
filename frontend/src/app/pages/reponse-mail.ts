import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { switchMap } from 'rxjs';
import { messageErreur } from '../core/erreurs';
import { EnvoiApi, messageEnvoi } from '../core/envoi-api';
import { BoiteExpedition, MailDetail } from '../core/models';
import { SelecteurFichiers } from './selecteur-fichiers';

@Component({
  selector: 'app-reponse-mail',
  imports: [ReactiveFormsModule, SelecteurFichiers],
  template: `
    <section class="carte" aria-label="Rédiger une réponse">
      <h2>{{ repondreATous() ? 'Répondre à tous' : 'Répondre' }}</h2>

      <dl>
        <dt>Destinataire</dt>
        <dd>{{ destinataire() }}</dd>
        <dt>Objet</dt>
        <dd>{{ objet() }}</dd>
      </dl>
      @if (repondreATous()) {
        <p class="discret">Les autres destinataires du mail d'origine seront mis en copie.</p>
      }

      @if (erreur(); as message) {
        <p class="alerte erreur" role="alert">{{ message }}</p>
      }

      @if (boites().length === 0 && !chargementBoites()) {
        <p class="alerte info">
          Aucune boîte d'envoi n'est disponible. Un administrateur doit configurer l'envoi d'une
          boîte mail.
        </p>
      } @else {
        <form [formGroup]="formulaire" (ngSubmit)="envoyer()" novalidate>
          <label for="depuis">Depuis</label>
          <select id="depuis" formControlName="boite">
            @for (b of boites(); track b.id) {
              <option [value]="b.id">{{ b.nom }} ({{ b.adresse }})</option>
            }
          </select>

          <label for="reponse">Votre réponse</label>
          <textarea id="reponse" formControlName="corps" rows="8" maxlength="200000"></textarea>

          <app-selecteur-fichiers [(fichiers)]="pieces" />

          <div class="rangee">
            <button type="submit" [disabled]="occupe()">
              {{ occupe() ? 'Envoi en cours…' : 'Envoyer la réponse' }}
            </button>
            <button type="button" class="secondaire" [disabled]="occupe()" (click)="annule.emit()">
              Annuler
            </button>
          </div>
        </form>
      }
    </section>
  `,
  styles: `
    select {
      width: 100%;
    }
    .rangee {
      display: flex;
      align-items: center;
      gap: 1rem;
      margin-top: 1.25rem;
    }
    .rangee button {
      margin: 0;
    }
  `,
})
export class ReponseMail implements OnInit {
  readonly mail = input.required<MailDetail>();
  readonly repondreATous = input(false);
  readonly annule = output<void>();
  readonly repondu = output<MailDetail>();

  private readonly fb = inject(FormBuilder);
  private readonly api = inject(EnvoiApi);
  private readonly dejaDeposes = new Map<File, string>();

  protected readonly boites = signal<BoiteExpedition[]>([]);
  protected readonly chargementBoites = signal(true);
  protected readonly pieces = signal<File[]>([]);
  protected readonly erreur = signal<string | null>(null);
  protected readonly occupe = signal(false);

  protected readonly formulaire = this.fb.nonNullable.group({
    boite: ['', [Validators.required]],
    corps: ['', [Validators.required, Validators.maxLength(200000)]],
  });

  // Mêmes règles que le serveur pour l'aperçu
  protected readonly destinataire = computed(() => {
    const m = this.mail();
    return m.direction === 'SORTANT' ? m.destinataires.join(', ') : m.expediteur;
  });
  protected readonly objet = computed(() => {
    const o = this.mail().objet;
    return /^re:/i.test(o) ? o : `Re: ${o}`;
  });

  ngOnInit(): void {
    this.api.boitesExpedition().subscribe({
      next: (liste) => {
        this.boites.set(liste);
        const choix = liste.find((b) => b.id === this.mail().boiteMailId) ?? liste[0];
        if (choix) this.formulaire.controls.boite.setValue(choix.id);
        this.chargementBoites.set(false);
      },
      error: (e: unknown) => {
        this.chargementBoites.set(false);
        this.erreur.set(messageErreur(e));
      },
    });
  }

  protected envoyer(): void {
    const valeurs = this.formulaire.getRawValue();
    if (!valeurs.boite) {
      this.erreur.set("Choisissez la boîte d'envoi.");
      return;
    }
    if (!valeurs.corps.trim()) {
      this.erreur.set("Écrivez votre réponse avant de l'envoyer.");
      return;
    }

    this.erreur.set(null);
    this.occupe.set(true);
    this.api
      .televerserTous(this.pieces(), this.dejaDeposes)
      .pipe(
        switchMap((fichierIds) =>
          this.api.repondre(this.mail().id, {
            boiteMailId: valeurs.boite,
            repondreATous: this.repondreATous(),
            corps: valeurs.corps,
            fichierIds,
          }),
        ),
      )
      .subscribe({
        next: (reponse) => {
          this.occupe.set(false);
          this.repondu.emit(reponse);
        },
        error: (e: unknown) => {
          this.occupe.set(false);
          this.erreur.set(messageEnvoi(e));
        },
      });
  }
}
