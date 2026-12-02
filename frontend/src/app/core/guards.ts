import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { Role } from './models';

export const authGuard: CanActivateFn = (_route, etat) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.connecte()
    ? true
    : router.createUrlTree(['/connexion'], { queryParams: { retour: etat.url } });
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
