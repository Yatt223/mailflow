import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { nomDepuisEntete } from './telechargement';

export interface FichierLien {
  blob: Blob;
  nom: string;
}

@Injectable({ providedIn: 'root' })
export class LiensApi {
  private readonly http = inject(HttpClient);

  // Accès public, sans authentification : le jeton fait foi
  telecharger(jeton: string): Observable<FichierLien> {
    return this.http.get(`/api/liens/${jeton}`, { observe: 'response', responseType: 'blob' }).pipe(
      map((reponse) => ({
        blob: reponse.body ?? new Blob(),
        nom: nomDepuisEntete(reponse.headers.get('Content-Disposition'), 'fichier'),
      })),
    );
  }
}
