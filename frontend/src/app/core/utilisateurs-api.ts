import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { NouvelUtilisateur, Role, UtilisateurResume } from './models';

@Injectable({ providedIn: 'root' })
export class UtilisateursApi {
  private readonly http = inject(HttpClient);

  lister(): Observable<UtilisateurResume[]> {
    return this.http.get<UtilisateurResume[]>('/api/utilisateurs');
  }

  creer(demande: NouvelUtilisateur): Observable<UtilisateurResume> {
    return this.http.post<UtilisateurResume>('/api/utilisateurs', demande);
  }

  modifier(
    id: string,
    changement: { role?: Role; actif?: boolean },
  ): Observable<UtilisateurResume> {
    return this.http.patch<UtilisateurResume>(`/api/utilisateurs/${id}`, changement);
  }

  reinitialiserMotDePasse(id: string, motDePasse: string): Observable<void> {
    return this.http.post<void>(`/api/utilisateurs/${id}/mot-de-passe`, { motDePasse });
  }
}
