import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { BoitesApi } from '../../core/boites-api';
import { messageErreur } from '../../core/erreurs';
import { BoiteMail, Securite } from '../../core/models';
import { Notifications } from '../../core/notifications';

type TypePanneau = 'smtp' | 'mdp';

interface Panneau {
  id: string;
  type: TypePanneau;
}

const PORTS_IMAP: Record<Securite, number> = { SSL: 993, STARTTLS: 143, AUCUNE: 143 };
const PORTS_SMTP: Record<Securite, number> = { SSL: 465, STARTTLS: 587, AUCUNE: 587 };

@Component({
  selector: 'app-boites-admin',
  imports: [ReactiveFormsModule, DatePipe],
  template: `
    <h2>Boîtes mail</h2>
    <p class="discret">
      Les mots de passe des boîtes sont chiffrés et ne sont jamais affichés. L'envoi utilise les
      mêmes identifiants que la réception.
    </p>

    @if (erreur(); as message) {
      <p class="alerte erreur" role="alert">{{ message }}</p>
    }
    @if (info(); as message) {
      <p class="alerte info" role="status">{{ message }}</p>
    }

    @for (b of boites(); track b.id) {
      <section class="carte">
        <header class="entete">
          <div>
            <h3>{{ b.nom }}</h3>
            <span class="discret">{{ b.adresse }}</span>
          </div>
          <span class="etat" [class.off]="!b.actif">{{ b.actif ? 'Active' : 'Désactivée' }}</span>
        </header>

        <dl>
          <dt>Réception (IMAP)</dt>
          <dd>
            {{ b.imapHote }}:{{ b.imapPort }} ({{ b.imapSecurite }}), identifiant
            {{ b.identifiant }}
          </dd>
          <dt>Envoi (SMTP)</dt>
          <dd>
            @if (b.smtpHote) {
              {{ b.smtpHote }}:{{ b.smtpPort }} ({{ b.smtpSecurite }})
            } @else {
              Non configuré
            }
          </dd>
          <dt>Dernière relève</dt>
          <dd>
            {{ b.derniereSynchro ? (b.derniereSynchro | date: 'dd/MM/yyyy HH:mm') : 'Jamais' }}
          </dd>
          @if (b.derniereErreur) {
            <dt>Dernière erreur</dt>
            <dd class="erreur-texte">{{ b.derniereErreur }}</dd>
          }
        </dl>

        <div class="rangee">
          <button type="button" [disabled]="occupe()" (click)="synchroniser(b, false)">
            Relever maintenant
          </button>
          @if (estAdmin()) {
            <button
              type="button"
              class="secondaire"
              [disabled]="occupe()"
              (click)="synchroniser(b, true)"
            >
              Relire toute la boîte
            </button>
            <button type="button" class="secondaire" (click)="ouvrir(b, 'smtp')">
              Configurer l'envoi
            </button>
            <button type="button" class="secondaire" (click)="ouvrir(b, 'mdp')">
              Changer le mot de passe
            </button>
            <button type="button" class="secondaire" [disabled]="occupe()" (click)="basculer(b)">
              {{ b.actif ? 'Désactiver' : 'Activer' }}
            </button>
            <button
              type="button"
              class="secondaire danger"
              [disabled]="occupe()"
              (click)="supprimer(b)"
            >
              Supprimer
            </button>
          }
        </div>

        @if (panneau(); as p) {
          @if (p.id === b.id) {
            @if (p.type === 'smtp') {
              <form [formGroup]="formSmtp" (ngSubmit)="enregistrerSmtp(b)" novalidate>
                <h4>Envoi (SMTP)</h4>
                <div class="grille">
                  <div>
                    <label for="smtp-hote">Serveur</label>
                    <input
                      id="smtp-hote"
                      type="text"
                      formControlName="smtpHote"
                      autocomplete="off"
                    />
                  </div>
                  <div>
                    <label for="smtp-securite">Chiffrement</label>
                    <select id="smtp-securite" formControlName="smtpSecurite">
                      <option value="SSL">SSL/TLS (port 465)</option>
                      <option value="STARTTLS">STARTTLS (port 587)</option>
                      <option value="AUCUNE">Aucun (test local uniquement)</option>
                    </select>
                  </div>
                  <div>
                    <label for="smtp-port">Port</label>
                    <input
                      id="smtp-port"
                      type="number"
                      min="1"
                      max="65535"
                      formControlName="smtpPort"
                    />
                  </div>
                </div>
                <div class="rangee">
                  <button type="submit" [disabled]="occupe()">Tester et enregistrer</button>
                  <button type="button" class="secondaire" (click)="panneau.set(null)">
                    Annuler
                  </button>
                </div>
              </form>
            } @else {
              <form [formGroup]="formMdp" (ngSubmit)="enregistrerMotDePasse(b)" novalidate>
                <h4>Nouveau mot de passe</h4>
                <label for="nouveau-mdp">Mot de passe de la boîte</label>
                <input
                  id="nouveau-mdp"
                  type="password"
                  formControlName="motDePasse"
                  autocomplete="new-password"
                />
                <div class="rangee">
                  <button type="submit" [disabled]="occupe()">Tester et enregistrer</button>
                  <button type="button" class="secondaire" (click)="panneau.set(null)">
                    Annuler
                  </button>
                </div>
              </form>
            }
          }
        }
      </section>
    } @empty {
      <p class="discret">{{ chargement() ? 'Chargement…' : 'Aucune boîte mail configurée.' }}</p>
    }

    @if (estAdmin()) {
      <section class="carte">
        <h3>Ajouter une boîte</h3>
        <form [formGroup]="formCreation" (ngSubmit)="creer()" novalidate>
          <div class="grille">
            <div>
              <label for="c-nom">Nom</label>
              <input id="c-nom" type="text" formControlName="nom" autocomplete="off" />
            </div>
            <div>
              <label for="c-adresse">Adresse de la boîte</label>
              <input id="c-adresse" type="email" formControlName="adresse" autocomplete="off" />
            </div>
            <div>
              <label for="c-hote">Serveur IMAP</label>
              <input id="c-hote" type="text" formControlName="imapHote" autocomplete="off" />
            </div>
            <div>
              <label for="c-securite">Chiffrement</label>
              <select id="c-securite" formControlName="imapSecurite">
                <option value="SSL">SSL/TLS (port 993)</option>
                <option value="STARTTLS">STARTTLS (port 143)</option>
                <option value="AUCUNE">Aucun (test local uniquement)</option>
              </select>
            </div>
            <div>
              <label for="c-port">Port</label>
              <input id="c-port" type="number" min="1" max="65535" formControlName="imapPort" />
            </div>
            <div>
              <label for="c-identifiant">Identifiant</label>
              <input
                id="c-identifiant"
                type="text"
                formControlName="identifiant"
                autocomplete="off"
              />
            </div>
            <div>
              <label for="c-mdp">Mot de passe</label>
              <input
                id="c-mdp"
                type="password"
                formControlName="motDePasse"
                autocomplete="new-password"
              />
            </div>
          </div>
          <button type="submit" [disabled]="occupe()">Tester et enregistrer la boîte</button>
          <p class="discret">
            La connexion est testée avant l'enregistrement : rien n'est créé si elle échoue.
          </p>
        </form>
      </section>
    }
  `,
  styles: `
    .entete {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 1rem;
      margin-bottom: 0.75rem;
    }
    .entete h3 {
      margin: 0;
    }
    .etat {
      background: #dcfce7;
      color: #166534;
      padding: 0.15rem 0.7rem;
      border-radius: 999px;
      font-size: 0.8rem;
      font-weight: 700;
    }
    .etat.off {
      background: #f3f4f6;
      color: var(--texte-doux);
    }
    .erreur-texte {
      color: var(--erreur);
    }
    .grille {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
      gap: 0 1rem;
    }
    select {
      width: 100%;
    }
    .rangee {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      align-items: center;
      margin: 0.75rem 0;
    }
    .rangee button {
      margin: 0;
    }
  `,
})
export class BoitesAdmin {
  private readonly api = inject(BoitesApi);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly notifications = inject(Notifications);

  protected readonly boites = signal<BoiteMail[]>([]);
  protected readonly chargement = signal(true);
  protected readonly erreur = signal<string | null>(null);
  protected readonly info = signal<string | null>(null);
  protected readonly occupe = signal(false);
  protected readonly panneau = signal<Panneau | null>(null);

  protected readonly estAdmin = computed(() => this.auth.role() === 'ADMIN');

  protected readonly formCreation = this.fb.nonNullable.group({
    nom: ['', [Validators.required, Validators.maxLength(150)]],
    adresse: ['', [Validators.required, Validators.email]],
    imapHote: ['', [Validators.required, Validators.maxLength(255)]],
    imapPort: [993, [Validators.required, Validators.min(1), Validators.max(65535)]],
    imapSecurite: ['SSL' as Securite],
    identifiant: ['', [Validators.required, Validators.maxLength(255)]],
    motDePasse: ['', [Validators.required, Validators.maxLength(500)]],
  });

  protected readonly formSmtp = this.fb.nonNullable.group({
    smtpHote: ['', [Validators.required, Validators.maxLength(255)]],
    smtpPort: [587, [Validators.required, Validators.min(1), Validators.max(65535)]],
    smtpSecurite: ['STARTTLS' as Securite],
  });

  protected readonly formMdp = this.fb.nonNullable.group({
    motDePasse: ['', [Validators.required, Validators.maxLength(500)]],
  });

  constructor() {
    this.formCreation.controls.imapSecurite.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((s) => this.formCreation.controls.imapPort.setValue(PORTS_IMAP[s]));
    this.formSmtp.controls.smtpSecurite.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((s) => this.formSmtp.controls.smtpPort.setValue(PORTS_SMTP[s]));

    this.charger();
  }

  private charger(): void {
    this.api.lister().subscribe({
      next: (liste) => {
        this.boites.set(liste);
        this.chargement.set(false);
      },
      error: (e: unknown) => {
        this.chargement.set(false);
        this.erreur.set(messageErreur(e, { 403: "Vous n'avez pas accès aux boîtes mail." }));
      },
    });
  }

  protected ouvrir(boite: BoiteMail, type: TypePanneau): void {
    const actuel = this.panneau();
    if (actuel && actuel.id === boite.id && actuel.type === type) {
      this.panneau.set(null);
      return;
    }
    if (type === 'smtp') {
      this.formSmtp.setValue({
        smtpHote: boite.smtpHote ?? '',
        smtpPort: boite.smtpPort ?? 587,
        smtpSecurite: boite.smtpSecurite ?? 'STARTTLS',
      });
    } else {
      this.formMdp.reset();
    }
    this.panneau.set({ id: boite.id, type });
  }

  protected creer(): void {
    if (this.formCreation.invalid) {
      this.erreur.set(
        "Vérifiez les champs : tous sont obligatoires et l'adresse doit être valide.",
      );
      return;
    }
    const v = this.formCreation.getRawValue();
    this.executer(
      this.api.creer({
        ...v,
        nom: v.nom.trim(),
        adresse: v.adresse.trim(),
        imapHote: v.imapHote.trim(),
        identifiant: v.identifiant.trim(),
      }),
      'Boîte enregistrée.',
      {
        400: "Connexion impossible : vérifiez le serveur, le port, le chiffrement, l'identifiant et le mot de passe. La boîte n'a pas été enregistrée.",
        409: 'Une boîte avec cette adresse existe déjà.',
      },
      () => this.formCreation.reset({ imapPort: 993, imapSecurite: 'SSL' }),
    );
  }

  protected enregistrerSmtp(boite: BoiteMail): void {
    if (this.formSmtp.invalid) {
      this.erreur.set('Indiquez le serveur et un port valide.');
      return;
    }
    const v = this.formSmtp.getRawValue();
    this.executer(
      this.api.configurerSmtp(boite.id, { ...v, smtpHote: v.smtpHote.trim() }),
      'Envoi configuré.',
      {
        400: "Connexion SMTP refusée : vérifiez le serveur, le port et le chiffrement. L'identifiant et le mot de passe sont ceux de la boîte.",
      },
      () => this.panneau.set(null),
    );
  }

  protected enregistrerMotDePasse(boite: BoiteMail): void {
    if (this.formMdp.invalid) {
      this.erreur.set('Indiquez le nouveau mot de passe.');
      return;
    }
    const { motDePasse } = this.formMdp.getRawValue();
    this.executer(
      this.api.modifier(boite.id, { motDePasse }),
      'Mot de passe mis à jour.',
      { 400: "Le serveur de messagerie a refusé ce mot de passe. L'ancien reste en place." },
      () => {
        this.formMdp.reset();
        this.panneau.set(null);
      },
    );
  }

  protected basculer(boite: BoiteMail): void {
    const question = boite.actif
      ? `Désactiver la boîte « ${boite.nom} » ? Elle ne sera plus relevée et ne pourra plus envoyer.`
      : `Activer la boîte « ${boite.nom} » ?`;
    if (!confirm(question)) return;
    this.executer(this.api.modifier(boite.id, { actif: !boite.actif }), 'Boîte mise à jour.', {});
  }

  protected supprimer(boite: BoiteMail): void {
    if (!confirm(`Supprimer la boîte « ${boite.nom} » ? Les mails déjà importés sont conservés.`))
      return;
    this.executer(this.api.supprimer(boite.id), 'Boîte supprimée.', {});
  }

  protected synchroniser(boite: BoiteMail, tout: boolean): void {
    if (
      tout &&
      !confirm('Relire toute la boîte ? Les mails déjà importés ne seront pas dupliqués.')
    )
      return;
    this.erreur.set(null);
    this.info.set(null);
    this.occupe.set(true);
    const action = tout ? this.api.resynchroniser(boite.id) : this.api.synchroniser(boite.id);
    action.subscribe({
      next: (r) => {
        this.info.set(`${boite.nom} : ${r.importes} mail(s) importé(s), ${r.erreurs} erreur(s).`);
        this.occupe.set(false);
        this.charger();
      },
      error: (e: unknown) => {
        this.occupe.set(false);
        this.erreur.set(
          messageErreur(e, {
            403: "Vous n'avez pas le droit de lancer cette relève.",
            404: 'Cette boîte est introuvable.',
            409: 'Une relève est déjà en cours pour cette boîte.',
          }),
        );
      },
    });
  }

  private executer<T>(
    action: Observable<T>,
    succes: string,
    messages: Record<number, string>,
    apres?: () => void,
  ): void {
    this.erreur.set(null);
    this.info.set(null);
    this.occupe.set(true);
    action.subscribe({
      next: () => {
        this.occupe.set(false);
        apres?.();
        this.notifications.afficher(succes);
        this.charger();
      },
      error: (e: unknown) => {
        this.occupe.set(false);
        this.erreur.set(
          messageErreur(e, {
            403: 'Seul un administrateur peut effectuer cette action.',
            404: 'Cette boîte est introuvable.',
            ...messages,
          }),
        );
      },
    });
  }
}
