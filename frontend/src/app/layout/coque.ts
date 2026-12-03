import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { Role } from '../core/models';
import { Notifications } from '../core/notifications';

interface Entree {
  libelle: string;
  lien: string;
  roles: Role[] | null; // null : tous les rôles
}

@Component({
  selector: 'app-coque',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <header class="barre">
      <a class="marque" routerLink="/">MailFlow</a>
      <nav aria-label="Navigation principale">
        @for (entree of entrees(); track entree.lien) {
          <a [routerLink]="entree.lien" routerLinkActive="actif">{{ entree.libelle }}</a>
        }
      </nav>
      <div class="utilisateur">
        <a routerLink="/mot-de-passe">Mot de passe</a>
        <span>{{ auth.session()?.email }}</span>
        <span class="badge">{{ auth.session()?.role }}</span>
        <button type="button" class="secondaire" (click)="auth.deconnexion()">
          Se déconnecter
        </button>
      </div>
    </header>
    <main class="contenu">
      @if (notifications.message(); as texte) {
        <p class="alerte info" role="status">{{ texte }}</p>
      }
      <router-outlet />
    </main>
  `,
  styles: `
    .barre {
      display: flex;
      align-items: center;
      gap: 1.5rem;
      padding: 0.75rem 1.5rem;
      background: var(--fond-carte);
      border-bottom: 1px solid var(--bordure);
    }
    .marque {
      font-weight: 700;
      font-size: 1.15rem;
      color: var(--primaire);
      text-decoration: none;
    }
    nav {
      display: flex;
      gap: 1rem;
      flex: 1;
    }
    nav a {
      text-decoration: none;
      color: var(--texte);
      padding: 0.25rem 0.5rem;
      border-radius: 6px;
    }
    nav a.actif {
      background: var(--primaire-clair);
      color: var(--primaire);
      font-weight: 600;
    }
    .utilisateur {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      font-size: 0.9rem;
    }
    .badge {
      background: var(--primaire-clair);
      color: var(--primaire);
      padding: 0.1rem 0.5rem;
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 600;
    }
    .contenu {
      max-width: 1100px;
      margin: 1.5rem auto;
      padding: 0 1.5rem;
    }
  `,
})
export class Coque {
  protected readonly auth = inject(AuthService);

  // Les prochaines étapes ajoutent ici leurs entrées, avec les rôles autorisés
  private readonly toutes: Entree[] = [
    { libelle: 'Boîte de réception', lien: '/mails', roles: null },
    { libelle: 'Fichiers', lien: '/fichiers', roles: null },
    { libelle: 'Administration', lien: '/admin', roles: ['ADMIN', 'MANAGER', 'AUDITEUR'] },
    { libelle: 'Ma session', lien: '/accueil', roles: null },
  ];

  protected readonly entrees = computed(() =>
    this.toutes.filter((e) => e.roles === null || this.auth.possedeRole(e.roles)),
  );

  protected readonly notifications = inject(Notifications);
}
