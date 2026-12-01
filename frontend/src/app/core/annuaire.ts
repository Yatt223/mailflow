import { HttpClient } from '@angular/common/http';
import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { AuthService } from './auth.service';
import { UtilisateurResume } from './models';

@Injectable({ providedIn: 'root' })
export class Annuaire {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  private readonly utilisateurs = signal<UtilisateurResume[]>([]);
  private chargePour: string | null = null;

  readonly assignables = computed(() =>
    this.utilisateurs().filter((u) => u.actif && u.role !== 'AUDITEUR'),
  );
  private readonly index = computed(
    () => new Map(this.utilisateurs().map((u) => [u.id, u] as const)),
  );

  constructor() {
    effect(() => {
      if (!this.auth.connecte()) {
        this.utilisateurs.set([]);
        this.chargePour = null;
      }
    });
  }

  charger(): void {
    const organisation = this.auth.session()?.organisationId;
    if (!organisation || this.chargePour === organisation) return;
    if (!this.auth.possedeRole(['ADMIN', 'MANAGER'])) return;

    this.chargePour = organisation;
    this.http.get<UtilisateurResume[]>('/api/utilisateurs').subscribe({
      next: (liste) => this.utilisateurs.set(liste),
      error: () => (this.chargePour = null),
    });
  }

  nom(id: string | null): string {
    if (!id) return 'Non assigné';
    if (id === this.auth.session()?.utilisateurId) return 'Moi';
    const utilisateur = this.index().get(id);
    return utilisateur ? `${utilisateur.prenom} ${utilisateur.nom}` : 'Un collègue';
  }
}
