import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { FichierMeta, MailDetail, MailResume, Page, StatutMail } from './models';

export interface FiltreMails {
  q?: string;
  statut?: StatutMail | '';
  assigneA?: string;
  page: number;
  size: number;
}

@Injectable({ providedIn: 'root' })
export class MailsApi {
  private readonly http = inject(HttpClient);

  lister(filtre: FiltreMails): Observable<Page<MailResume>> {
    let params = new HttpParams().set('page', filtre.page).set('size', filtre.size);
    if (filtre.q) params = params.set('q', filtre.q);
    if (filtre.statut) params = params.set('statut', filtre.statut);
    if (filtre.assigneA) params = params.set('assigneA', filtre.assigneA);
    return this.http.get<Page<MailResume>>('/api/mails', { params });
  }

  lire(id: string): Observable<MailDetail> {
    return this.http.get<MailDetail>(`/api/mails/${id}`);
  }

  piecesJointes(id: string): Observable<FichierMeta[]> {
    return this.http.get<FichierMeta[]>(`/api/mails/${id}/fichiers`);
  }

  prendre(id: string): Observable<MailDetail> {
    return this.http.post<MailDetail>(`/api/mails/${id}/prendre`, {});
  }

  changerStatut(id: string, statut: StatutMail): Observable<MailDetail> {
    return this.http.patch<MailDetail>(`/api/mails/${id}/statut`, { statut });
  }

  assigner(id: string, utilisateurId: string): Observable<MailDetail> {
    return this.http.put<MailDetail>(`/api/mails/${id}/assignation`, { utilisateurId });
  }

  supprimer(id: string): Observable<void> {
    return this.http.delete<void>(`/api/mails/${id}`);
  }
}
