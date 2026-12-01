import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, concatMap, from, map, Observable, of, throwError, toArray } from 'rxjs';
import { messageErreur } from './erreurs';
import {
  BoiteExpedition,
  EnvoiMailRequest,
  FichierMeta,
  MailDetail,
  ReponseRequest,
} from './models';

// Permet de dire quel fichier a posé problème
export class ErreurFichier extends Error {
  constructor(
    readonly nom: string,
    readonly origine: unknown,
  ) {
    super(`Fichier refusé : ${nom}`);
  }
}

export function messageEnvoi(erreur: unknown): string {
  if (erreur instanceof ErreurFichier) {
    const statut = erreur.origine instanceof HttpErrorResponse ? erreur.origine.status : -1;
    const motif =
      statut === 415
        ? 'type de fichier non autorisé'
        : statut === 413
          ? 'fichier trop volumineux'
          : statut === 403
            ? 'dépôt de fichiers non autorisé'
            : statut === 0
              ? 'serveur injoignable'
              : 'refusé par le serveur';
    return `Le fichier « ${erreur.nom} » n'a pas pu être déposé : ${motif}.`;
  }
  return messageErreur(erreur, {
    400: "Envoi impossible : vérifiez les adresses, la boîte choisie (active, avec l'envoi configuré) et la taille des pièces jointes (20 Mo au total).",
    403: "Vous n'avez pas le droit d'envoyer des mails.",
    404: "Un fichier joint ou le mail d'origine est introuvable.",
    429: "Limite d'envois atteinte pour votre organisation. Réessayez plus tard.",
    502: "Le serveur de messagerie n'a pas accepté le mail. Rien n'a été envoyé : vous pouvez réessayer.",
  });
}

@Injectable({ providedIn: 'root' })
export class EnvoiApi {
  private readonly http = inject(HttpClient);

  boitesExpedition(): Observable<BoiteExpedition[]> {
    return this.http.get<BoiteExpedition[]>('/api/boites-mail/expedition');
  }

  // Dépose les fichiers un par un. Ceux déjà déposés (nouvelle tentative après un échec) ne le sont pas deux fois.
  televerserTous(fichiers: File[], deja: Map<File, string>): Observable<string[]> {
    if (fichiers.length === 0) return of([]);
    return from(fichiers).pipe(
      concatMap((fichier) => {
        const existant = deja.get(fichier);
        if (existant) return of(existant);
        const donnees = new FormData();
        donnees.append('fichier', fichier, fichier.name);
        return this.http.post<FichierMeta>('/api/fichiers', donnees).pipe(
          map((meta) => {
            deja.set(fichier, meta.id);
            return meta.id;
          }),
          catchError((e: unknown) => throwError(() => new ErreurFichier(fichier.name, e))),
        );
      }),
      toArray(),
    );
  }

  envoyer(demande: EnvoiMailRequest): Observable<MailDetail> {
    return this.http.post<MailDetail>('/api/mails/envoi', demande);
  }

  repondre(mailId: string, demande: ReponseRequest): Observable<MailDetail> {
    return this.http.post<MailDetail>(`/api/mails/${mailId}/reponse`, demande);
  }
}
