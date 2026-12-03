import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth.service';

// Ajoute le jeton aux appels /api/ (sauf /api/auth/ et les liens publics).
// Sur un 401, tente un rafraîchissement silencieux puis rejoue la requête une seule fois.
export const authInterceptor: HttpInterceptorFn = (requete, suivant) => {
  const auth = inject(AuthService);
  const estApiProtegee =
    requete.url.startsWith('/api/') &&
    !requete.url.startsWith('/api/auth/') &&
    !requete.url.startsWith('/api/liens/');

  const envoyer = (token: string | null) =>
    suivant(
      estApiProtegee && token
        ? requete.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
        : requete,
    );

  return envoyer(auth.token).pipe(
    catchError((erreur: unknown) => {
      if (!estApiProtegee || !(erreur instanceof HttpErrorResponse)) {
        return throwError(() => erreur);
      }
      if (erreur.status === 401) {
        return auth.rafraichir().pipe(
          // Seul l'échec du rafraîchissement déconnecte : une erreur de la requête rejouée est transmise telle quelle
          catchError(() => {
            auth.deconnexion(true);
            return throwError(() => erreur);
          }),
          switchMap((token) => envoyer(token)),
        );
      }
      const code = (erreur.error as { code?: string } | null)?.code;
      if (erreur.status === 403 && code === 'CHANGEMENT_MOT_DE_PASSE_REQUIS') {
        auth.exigerChangement();
      }
      return throwError(() => erreur);
    }),
  );
};
