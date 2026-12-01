import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';
import { Analyse, analyserAdresses } from '../core/adresses';
import { messageErreur } from '../core/erreurs';
import { EnvoiApi, messageEnvoi } from '../core/envoi-api';
import { BoiteExpedition } from '../core/models';
import { Notifications } from '../core/notifications';
import { SelecteurFichiers } from './selecteur-fichiers';

@Component({
  selector: 'app-nouveau-mail',
  imports: [ReactiveFormsModule, RouterLink, SelecteurFichiers],
  template: `
    <p><a routerLink="/mails">← Retour à la boîte de réception</a></p>
    <h1>Nouveau mail</h1>

    @if (erreur(); as message) {
      <p class="alerte erreur" role="alert">{{ message }}</p>
    }

    @if (chargementBoites()) {
      <p>Chargement…</p>
    } @else if (boites().length === 0) {
      <p class="alerte info">
        Aucune boîte d'envoi n'est disponible. Un administrateur doit configurer l'envoi (SMTP)
        d'une boîte mail.
      </p>
    } @else {
      <form class="carte" [formGroup]="formulaire" (ngSubmit)="envoyer()" novalidate>
        <label for="boite">Depuis</label>
        <select id="boite" formControlName="boite">
          @for (b of boites(); track b.id) {
            <option [value]="b.id">{{ b.nom }} ({{ b.adresse }})</option>
          }
        </select>

        <label for="destinataires">À</label>
        <input
          id="destinataires"
          type="text"
          formControlName="destinataires"
          placeholder="client@exemple.fr, autre@exemple.fr"
          autocomplete="off"
        />

        <label for="copie">Cc (facultatif)</label>
        <input id="copie" type="text" formControlName="copie" autocomplete="off" />

        <label for="objet">Objet</label>
        <input id="objet" type="text" formControlName="objet" maxlength="500" autocomplete="off" />

        <label for="corps">Message</label>
        <textarea id="corps" formControlName="corps" rows="12" maxlength="200000"></textarea>

        <app-selecteur-fichiers [(fichiers)]="pieces" />

        <div class="rangee">
          <button type="submit" [disabled]="occupe()">
            {{ occupe() ? 'Envoi en cours…' : 'Envoyer' }}
          </button>
          <a routerLink="/mails">Annuler</a>
        </div>
      </form>
    }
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
export class NouveauMail {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(EnvoiApi);
  private readonly router = inject(Router);
  private readonly notifications = inject(Notifications);
  private readonly dejaDeposes = new Map<File, string>();

  protected readonly boites = signal<BoiteExpedition[]>([]);
  protected readonly chargementBoites = signal(true);
  protected readonly pieces = signal<File[]>([]);
  protected readonly erreur = signal<string | null>(null);
  protected readonly occupe = signal(false);

  protected readonly formulaire = this.fb.nonNullable.group({
    boite: ['', [Validators.required]],
    destinataires: ['', [Validators.required]],
    copie: [''],
    objet: ['', [Validators.required, Validators.maxLength(500)]],
    corps: ['', [Validators.maxLength(200000)]],
  });

  constructor() {
    this.api.boitesExpedition().subscribe({
      next: (liste) => {
        this.boites.set(liste);
        if (liste.length > 0) this.formulaire.controls.boite.setValue(liste[0].id);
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
    const destinataires = analyserAdresses(valeurs.destinataires);
    const copie = analyserAdresses(valeurs.copie);
    const probleme = this.diagnostic(valeurs.boite, valeurs.objet, destinataires, copie);
    if (probleme) {
      this.erreur.set(probleme);
      return;
    }

    this.erreur.set(null);
    this.occupe.set(true);
    this.api
      .televerserTous(this.pieces(), this.dejaDeposes)
      .pipe(
        switchMap((fichierIds) =>
          this.api.envoyer({
            boiteMailId: valeurs.boite,
            destinataires: destinataires.valides,
            copie: copie.valides,
            objet: valeurs.objet.trim(),
            corps: valeurs.corps,
            fichierIds,
          }),
        ),
      )
      .subscribe({
        next: (mail) => {
          this.occupe.set(false);
          this.notifications.afficher('Mail envoyé.');
          void this.router.navigate(['/mails', mail.id]);
        },
        error: (e: unknown) => {
          this.occupe.set(false);
          this.erreur.set(messageEnvoi(e));
        },
      });
  }

  private diagnostic(boite: string, objet: string, a: Analyse, cc: Analyse): string | null {
    if (!boite) return "Choisissez la boîte d'envoi.";
    const invalides = [...a.invalides, ...cc.invalides];
    if (invalides.length > 0) return `Adresse invalide : ${invalides.join(', ')}.`;
    if (a.valides.length === 0) return 'Indiquez au moins un destinataire.';
    if (a.valides.length + cc.valides.length > 50) return '50 destinataires au maximum.';
    if (!objet.trim()) return "L'objet est obligatoire.";
    if (this.formulaire.controls.corps.invalid)
      return 'Le message est trop long (200 000 caractères au maximum).';
    return null;
  }
}
