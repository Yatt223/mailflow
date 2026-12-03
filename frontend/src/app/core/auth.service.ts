import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  catchError,
  finalize,
  map,
  Observable,
  of,
  shareReplay,
  switchMap,
  tap,
  throwError,
  timer,
} from 'rxjs';
import { InscriptionDonnees, Role, Session, TokenResponse } from './models';

const ROLES: Role[] = ['ADMIN', 'MANAGER', 'AGENT', 'AUDITEUR'];

// Ce en-tête ne peut pas être ajouté par une page tierce : protection contre les requêtes inter-sites
const ENTETE_AJAX = { 'X-Requested-With': 'MailFlow' };

interface JetonCharge {
  sub: string;
  org: string;
  role: string;
  email: string;
  exp: number;
  chg?: boolean;
}

// Lecture des informations du jeton pour l'affichage. Ce n'est PAS une vérification :
// c'est le serveur qui valide la signature et l'état du compte à chaque appel.
function decoderJeton(jeton: string): JetonCharge {
  const partie = jeton.split('.')[1];
  if (!partie) throw new Error('Jeton illisible');
  const base64 = partie.replace(/-/g, '+').replace(/_/g, '/');
  const octets = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(octets)) as JetonCharge;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  // Le jeton d'accès reste en mémoire (10 minutes). Le jeton de rafraîchissement est dans un cookie httpOnly,
  // que JavaScript ne peut pas lire : un script injecté ne peut donc pas le voler.
  private readonly etat = signal<Session | null>(null);
  private restaurationTentee = false;
  private enCours: Observable<string> | null = null;

  readonly session = this.etat.asReadonly();
  readonly connecte = computed(() => this.etat() !== null);
  readonly role = computed(() => this.etat()?.role ?? null);
  readonly changementRequis = computed(() => this.etat()?.changementRequis ?? false);

  get token(): string | null {
    return this.etat()?.token ?? null;
  }

  connexion(email: string, motDePasse: string): Observable<TokenResponse> {
    return this.http
      .post<TokenResponse>('/api/auth/connexion', { email, motDePasse })
      .pipe(tap((reponse) => this.ouvrirSession(reponse)));
  }

  inscription(donnees: InscriptionDonnees): Observable<TokenResponse> {
    return this.http
      .post<TokenResponse>('/api/auth/inscription', donnees)
      .pipe(tap((reponse) => this.ouvrirSession(reponse)));
  }

  changerMotDePasse(actuel: string, nouveau: string): Observable<TokenResponse> {
    return this.http
      .put<TokenResponse>('/api/moi/mot-de-passe', {
        motDePasseActuel: actuel,
        nouveauMotDePasse: nouveau,
      })
      .pipe(tap((reponse) => this.ouvrirSession(reponse)));
  }

  /**
   * Au démarrage ou après un rechargement : tente de rouvrir la session grâce au cookie.
   * Un seul essai par chargement de page ; ensuite, seule une connexion ouvre une session.
   */
  restaurer(): Observable<boolean> {
    if (this.connecte()) return of(true);
    if (this.restaurationTentee) return of(false);
    this.restaurationTentee = true;
    return this.rafraichir().pipe(
      map(() => true),
      catchError(() => of(false)),
    );
  }

  /** Obtient un nouveau jeton d'accès. Plusieurs appels simultanés n'en font qu'un. */
  rafraichir(): Observable<string> {
    if (!this.enCours) {
      this.enCours = this.appelRafraichissement().pipe(
        tap((reponse) => this.ouvrirSession(reponse)),
        map((reponse) => reponse.token),
        finalize(() => (this.enCours = null)),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    }
    return this.enCours;
  }

  deconnexion(expire = false): void {
    this.etat.set(null);
    // Si la session a expiré, le serveur a déjà supprimé le cookie ; sinon on la ferme explicitement
    if (!expire) {
      this.http
        .post('/api/auth/deconnexion', null, { headers: ENTETE_AJAX })
        .subscribe({ error: () => undefined });
    }
    void this.router.navigate(['/connexion'], expire ? { queryParams: { expire: 1 } } : {});
  }

  exigerChangement(): void {
    void this.router.navigate(['/mot-de-passe']);
  }

  possedeRole(roles: Role[]): boolean {
    const role = this.role();
    return role !== null && roles.includes(role);
  }

  private appelRafraichissement(): Observable<TokenResponse> {
    const appel = () =>
      this.http.post<TokenResponse>('/api/auth/rafraichir', null, { headers: ENTETE_AJAX });
    return appel().pipe(
      // 409 : un autre onglet vient de rafraîchir. Le cookie est à jour : on réessaie une fois.
      catchError((e: unknown) =>
        e instanceof HttpErrorResponse && e.status === 409
          ? timer(400).pipe(switchMap(() => appel()))
          : throwError(() => e),
      ),
    );
  }

  private ouvrirSession(reponse: TokenResponse): void {
    const charge = decoderJeton(reponse.token);
    if (!ROLES.includes(charge.role as Role) || !charge.exp) throw new Error('Jeton invalide');

    this.etat.set({
      token: reponse.token,
      utilisateurId: charge.sub,
      organisationId: charge.org,
      email: charge.email,
      role: charge.role as Role,
      expireLe: charge.exp * 1000,
      changementRequis: charge.chg === true,
    });
  }
}
