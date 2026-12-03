import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from './auth.service';
import { Role } from './models';

// Session ouverte (ou rouverte grâce au cookie après un rechargement)
export const sessionGuard: CanActivateFn = (_route, etat) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth
    .restaurer()
    .pipe(
      map((ok) =>
        ok ? true : router.createUrlTree(['/connexion'], { queryParams: { retour: etat.url } }),
      ),
    );
};

// Comme sessionGuard, et renvoie vers le changement de mot de passe tant qu'il est obligatoire
export const authGuard: CanActivateFn = (_route, etat) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.restaurer().pipe(
    map((ok) => {
      if (!ok) return router.createUrlTree(['/connexion'], { queryParams: { retour: etat.url } });
      return auth.changementRequis() ? router.createUrlTree(['/mot-de-passe']) : true;
    }),
  );
};

// Ce garde améliore l'affichage, il ne remplace pas le contrôle du serveur.
export const roleGuard =
  (roles: Role[]): CanActivateFn =>
  () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    return auth.possedeRole(roles) ? true : router.createUrlTree(['/acces-refuse']);
  };

// Envoie vers le premier onglet d'administration autorisé pour le rôle
export const redirectionAdmin: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return router.createUrlTree(['/admin', auth.role() === 'AUDITEUR' ? 'audit' : 'utilisateurs']);
};
