import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { FichierDroit, FichierMeta, Lien, LienCree, Page, Partage, PartageRequest } from './models';
import { declencherTelechargement } from './telechargement';

@Injectable({ providedIn: 'root' })
export class FichiersApi {
  private readonly http = inject(HttpClient);

  mesFichiers(page: number, size: number): Observable<Page<FichierMeta>> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<Page<FichierMeta>>('/api/fichiers', { params });
  }

  partagesAvecMoi(page: number, size: number): Observable<Page<FichierDroit>> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<Page<FichierDroit>>('/api/fichiers/partages', { params });
  }

  lire(id: string): Observable<FichierDroit> {
    return this.http.get<FichierDroit>(`/api/fichiers/${id}`);
  }

  televerser(fichier: File): Observable<FichierMeta> {
    const donnees = new FormData();
    donnees.append('fichier', fichier, fichier.name);
    return this.http.post<FichierMeta>('/api/fichiers', donnees);
  }

  renommer(id: string, nom: string): Observable<FichierMeta> {
    return this.http.patch<FichierMeta>(`/api/fichiers/${id}`, { nom });
  }

  remplacer(id: string, fichier: File): Observable<FichierMeta> {
    const donnees = new FormData();
    donnees.append('fichier', fichier, fichier.name);
    return this.http.put<FichierMeta>(`/api/fichiers/${id}/contenu`, donnees);
  }

  supprimer(id: string): Observable<void> {
    return this.http.delete<void>(`/api/fichiers/${id}`);
  }

  // Le téléchargement passe par HttpClient pour envoyer le jeton (un simple lien ne le pourrait pas)
  telecharger(fichier: Pick<FichierMeta, 'id' | 'nom'>): Observable<void> {
    return this.http
      .get(`/api/fichiers/${fichier.id}/contenu`, { responseType: 'blob' })
      .pipe(map((blob) => declencherTelechargement(blob, fichier.nom)));
  }

  partages(id: string): Observable<Partage[]> {
    return this.http.get<Partage[]>(`/api/fichiers/${id}/partages`);
  }

  partager(id: string, demande: PartageRequest): Observable<Partage> {
    return this.http.post<Partage>(`/api/fichiers/${id}/partages`, demande);
  }

  retirerPartage(id: string, partageId: string): Observable<void> {
    return this.http.delete<void>(`/api/fichiers/${id}/partages/${partageId}`);
  }

  liens(id: string): Observable<Lien[]> {
    return this.http.get<Lien[]>(`/api/fichiers/${id}/liens`);
  }

  creerLien(
    id: string,
    dureeHeures: number,
    maxTelechargements: number | null,
  ): Observable<LienCree> {
    const corps: Record<string, number> = { dureeHeures };
    if (maxTelechargements) corps['maxTelechargements'] = maxTelechargements;
    return this.http.post<LienCree>(`/api/fichiers/${id}/liens`, corps);
  }

  revoquerLien(id: string, lienId: string): Observable<void> {
    return this.http.delete<void>(`/api/fichiers/${id}/liens/${lienId}`);
  }
}
