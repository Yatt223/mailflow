import { Routes } from '@angular/router';
import { authGuard, redirectionAdmin, roleGuard, sessionGuard } from './core/guards';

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
    // Accessible dès que la session est ouverte, y compris quand le changement est obligatoire
    path: 'mot-de-passe',
    canActivate: [sessionGuard],
    loadComponent: () => import('./pages/mot-de-passe').then((m) => m.MotDePasse),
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
        path: 'admin',
        canActivate: [roleGuard(['ADMIN', 'MANAGER', 'AUDITEUR'])],
        loadComponent: () => import('./pages/admin/administration').then((m) => m.Administration),
        children: [
          { path: '', pathMatch: 'full', canActivate: [redirectionAdmin], children: [] },
          {
            path: 'utilisateurs',
            canActivate: [roleGuard(['ADMIN', 'MANAGER'])],
            loadComponent: () =>
              import('./pages/admin/utilisateurs').then((m) => m.UtilisateursAdmin),
          },
          {
            path: 'equipes',
            canActivate: [roleGuard(['ADMIN', 'MANAGER'])],
            loadComponent: () => import('./pages/admin/equipes').then((m) => m.EquipesAdmin),
          },
          {
            path: 'boites-mail',
            canActivate: [roleGuard(['ADMIN', 'MANAGER'])],
            loadComponent: () => import('./pages/admin/boites-mail').then((m) => m.BoitesAdmin),
          },
          {
            path: 'audit',
            canActivate: [roleGuard(['ADMIN', 'AUDITEUR'])],
            loadComponent: () => import('./pages/admin/audit').then((m) => m.AuditAdmin),
          },
        ],
      },
      {
        path: 'accueil',
        loadComponent: () => import('./pages/accueil').then((m) => m.Accueil),
      },
      {
        path: 'acces-refuse',
        loadComponent: () => import('./pages/acces-refuse').then((m) => m.AccesRefuse),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
