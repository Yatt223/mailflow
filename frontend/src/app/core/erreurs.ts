import { HttpErrorResponse } from '@angular/common/http';

// Les messages affichés viennent d'ici, pas du serveur : l'utilisateur ne voit jamais un détail technique.
export function messageErreur(erreur: unknown, specifiques: Record<number, string> = {}): string {
  if (erreur instanceof HttpErrorResponse) {
    if (erreur.status === 0) return 'Le serveur est injoignable. Réessayez dans un instant.';
    const message = specifiques[erreur.status];
    if (message) return message;
    if (erreur.status === 429) return 'Trop de tentatives. Réessayez plus tard.';
    if (erreur.status >= 500) return 'Une erreur est survenue côté serveur. Réessayez plus tard.';
    return `La demande a été refusée (code ${erreur.status}).`;
  }
  return 'Une erreur inattendue est survenue.';
}
