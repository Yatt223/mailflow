import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { FichierMeta } from './models';

@Injectable({ providedIn: 'root' })
export class FichiersApi {
  private readonly http = inject(HttpClient);

  // Le téléchargement passe par HttpClient pour envoyer le jeton (un simple lien ne le pourrait pas)
  telecharger(fichier: FichierMeta): Observable<void> {
    return this.http.get(`/api/fichiers/${fichier.id}/contenu`, { responseType: 'blob' }).pipe(
      map((blob) => {
        const url = URL.createObjectURL(blob);
        const lien = document.createElement('a');
        lien.href = url;
        lien.download = fichier.nom;
        lien.rel = 'noopener';
        document.body.appendChild(lien);
        lien.click();
        lien.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }),
    );
  }
}