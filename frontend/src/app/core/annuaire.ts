import { HttpClient } from '@angular/common/http';
import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { AuthService } from './auth.service';
import { Collegue } from './models';

@Injectable({ providedIn: 'root' })
export class Annuaire {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  private readonly liste = signal<Collegue[]>([]);
  private chargePour: string | null = null;

  readonly collegues = this.liste.asReadonly();
  readonly assignables = computed(() => this.liste().filter((c) => c.role !== 'AUDITEUR'));
  private readonly index = computed(() => new Map(this.liste().map((c) => [c.id, c] as const)));

  constructor() {
    // Vidé à la déconnexion : un autre utilisateur ne doit jamais voir les noms d'une autre organisation
    effect(() => {
      if (!this.auth.connecte()) {
        this.liste.set([]);
        this.chargePour = null;
      }
    });
  }

  charger(): void {
    const organisation = this.auth.session()?.organisationId;
    if (!organisation || this.chargePour === organisation) return;

    this.chargePour = organisation;
    this.http.get<Collegue[]>('/api/annuaire').subscribe({
      next: (liste) => this.liste.set(liste),
      error: () => (this.chargePour = null),
    });
  }

  recharger(): void {
    this.chargePour = null;
    this.charger();
  }

  nom(id: string | null): string {
    if (!id) return 'Non assigné';
    if (id === this.auth.session()?.utilisateurId) return 'Moi';
    const collegue = this.index().get(id);
    return collegue ? `${collegue.prenom} ${collegue.nom}` : 'Un collègue';
  }
}
