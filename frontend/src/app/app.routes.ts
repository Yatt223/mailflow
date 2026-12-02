import { Routes } from '@angular/router';
import { authGuard, roleGuard } from './core/guards';

export const routes: Routes = [
  {
    path: 'connexion',
    loadComponent: () => import('./pages/connexion').then((m) => m.Connexion),
  },
  {
    path: 'inscription',
    loadComponent: () => import('./pages/inscription').then((m) => m.Inscription),
  },
  {
    // Page publique : ouverte sans compte
    path: 'lien/:jeton',
    loadComponent: () => import('./pages/lien-public').then((m) => m.LienPublic),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/coque').then((m) => m.Coque),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'mails' },
      {
        path: 'mails',
        loadComponent: () => import('./pages/boite-reception').then((m) => m.BoiteReception),
      },
      {
        path: 'mails/nouveau',
        canActivate: [roleGuard(['ADMIN', 'MANAGER', 'AGENT'])],
        loadComponent: () => import('./pages/nouveau-mail').then((m) => m.NouveauMail),
      },
      {
        path: 'mails/:id',
        loadComponent: () => import('./pages/fiche-mail').then((m) => m.FicheMail),
      },
      {
        path: 'fichiers',
        loadComponent: () => import('./pages/fichiers').then((m) => m.Fichiers),
      },
      {
        path: 'fichiers/:id',
        loadComponent: () => import('./pages/fiche-fichier').then((m) => m.FicheFichier),
      },
      {
        path: 'accueil',
        loadComponent: () => import('./pages/accueil').then((m) => m.Accueil),
      },
      {
        path: 'acces-refuse',
        loadComponent: () => import('./pages/acces-refuse').then((m) => m.AccesRefuse),
      },
      // Les prochaines pages se brancheront ici, protégées par roleGuard([...])
    ],
  },
  { path: '**', redirectTo: '' },
];
