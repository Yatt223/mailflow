import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { Role } from '../../core/models';

interface Onglet {
  libelle: string;
  lien: string;
  roles: Role[];
}

@Component({
  selector: 'app-administration',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <h1>Administration</h1>
    <nav class="onglets" aria-label="Sections d'administration">
      @for (onglet of onglets(); track onglet.lien) {
        <a [routerLink]="onglet.lien" routerLinkActive="actif">{{ onglet.libelle }}</a>
      }
    </nav>
    <router-outlet />
  `,
  styles: `
    .onglets { display: flex; flex-wrap: wrap; gap: 0.25rem; margin: 1rem 0 1.25rem; border-bottom: 1px solid var(--bordure); }
    .onglets a { padding: 0.5rem 1rem; text-decoration: none; color: var(--texte); border-radius: 8px 8px 0 0; }
    .onglets a.actif { background: var(--primaire-clair); color: var(--primaire); font-weight: 600; }
  `,
})
export class Administration {
  private readonly auth = inject(AuthService);

  private readonly tous: Onglet[] = [
    { libelle: 'Utilisateurs', lien: '/admin/utilisateurs', roles: ['ADMIN', 'MANAGER'] },
    { libelle: 'Équipes', lien: '/admin/equipes', roles: ['ADMIN', 'MANAGER'] },
    { libelle: 'Boîtes mail', lien: '/admin/boites-mail', roles: ['ADMIN', 'MANAGER'] },
    { libelle: 'Audit', lien: '/admin/audit', roles: ['ADMIN', 'AUDITEUR'] },
  ];

  protected readonly onglets = computed(() => this.tous.filter((o) => this.auth.possedeRole(o.roles)));
}