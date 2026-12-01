import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-acces-refuse',
  imports: [RouterLink],
  template: `
    <h1>Accès refusé</h1>
    <p>Votre rôle ne permet pas d'accéder à cette page.</p>
    <a routerLink="/">Retour à l'accueil</a>
  `,
})
export class AccesRefuse {}
