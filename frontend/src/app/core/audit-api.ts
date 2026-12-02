import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { EntreeAudit, FiltreAudit, Page } from './models';

@Injectable({ providedIn: 'root' })
export class AuditApi {
  private readonly http = inject(HttpClient);

  consulter(filtre: FiltreAudit): Observable<Page<EntreeAudit>> {
    let params = new HttpParams().set('page', filtre.page).set('size', filtre.size);
    if (filtre.action) params = params.set('action', filtre.action);
    if (filtre.utilisateurId) params = params.set('utilisateurId', filtre.utilisateurId);
    if (filtre.typeObjet) params = params.set('typeObjet', filtre.typeObjet);
    if (filtre.objetId) params = params.set('objetId', filtre.objetId);
    if (filtre.du) params = params.set('du', filtre.du);
    if (filtre.au) params = params.set('au', filtre.au);
    return this.http.get<Page<EntreeAudit>>('/api/audit', { params });
  }
}
