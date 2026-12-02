import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { Equipe, UtilisateurResume } from './models';

@Injectable({ providedIn: 'root' })
export class EquipesApi {
  private readonly http = inject(HttpClient);

  // ADMIN et MANAGER voient toutes les équipes, les autres seulement les leurs
  lister(): Observable<Equipe[]> {
    return this.http.get<Equipe[]>('/api/equipes');
  }

  creer(nom: string): Observable<Equipe> {
    return this.http.post<Equipe>('/api/equipes', { nom });
  }

  renommer(id: string, nom: string): Observable<Equipe> {
    return this.http.patch<Equipe>(`/api/equipes/${id}`, { nom });
  }

  supprimer(id: string): Observable<void> {
    return this.http.delete<void>(`/api/equipes/${id}`);
  }

  membres(id: string): Observable<UtilisateurResume[]> {
    return this.http.get<UtilisateurResume[]>(`/api/equipes/${id}/membres`);
  }

  ajouterMembre(id: string, utilisateurId: string): Observable<void> {
    return this.http.put<void>(`/api/equipes/${id}/membres/${utilisateurId}`, null);
  }

  retirerMembre(id: string, utilisateurId: string): Observable<void> {
    return this.http.delete<void>(`/api/equipes/${id}/membres/${utilisateurId}`);
  }
}
