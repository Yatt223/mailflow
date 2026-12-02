import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { BoiteMail, ConfigurationSmtp, CreationBoite, ResultatSynchro } from './models';

@Injectable({ providedIn: 'root' })
export class BoitesApi {
  private readonly http = inject(HttpClient);

  lister(): Observable<BoiteMail[]> {
    return this.http.get<BoiteMail[]>('/api/boites-mail');
  }

  creer(demande: CreationBoite): Observable<BoiteMail> {
    return this.http.post<BoiteMail>('/api/boites-mail', demande);
  }

  modifier(
    id: string,
    changement: { actif?: boolean; motDePasse?: string },
  ): Observable<BoiteMail> {
    return this.http.patch<BoiteMail>(`/api/boites-mail/${id}`, changement);
  }

  configurerSmtp(id: string, configuration: ConfigurationSmtp): Observable<BoiteMail> {
    return this.http.put<BoiteMail>(`/api/boites-mail/${id}/smtp`, configuration);
  }

  supprimer(id: string): Observable<void> {
    return this.http.delete<void>(`/api/boites-mail/${id}`);
  }

  synchroniser(id: string): Observable<ResultatSynchro> {
    return this.http.post<ResultatSynchro>(`/api/boites-mail/${id}/synchroniser`, null);
  }

  resynchroniser(id: string): Observable<ResultatSynchro> {
    return this.http.post<ResultatSynchro>(`/api/boites-mail/${id}/resynchroniser`, null);
  }
}
