import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';

// Ajoute le jeton aux appels /api/ (sauf /api/auth/) et déconnecte sur un 401.
export const authInterceptor: HttpInterceptorFn = (requete, suivant) => {
  const auth = inject(AuthService);
  const estApiProtegee =
    requete.url.startsWith('/api/') &&
    !requete.url.startsWith('/api/auth/') &&
    !requete.url.startsWith('/api/liens/');
  const token = auth.token;

  const aEnvoyer =
    estApiProtegee && token
      ? requete.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
      : requete;

  return suivant(aEnvoyer).pipe(
    catchError((erreur: unknown) => {
      if (estApiProtegee && erreur instanceof HttpErrorResponse && erreur.status === 401) {
        auth.deconnexion(true);
      }
      return throwError(() => erreur);
    }),
  );
};
