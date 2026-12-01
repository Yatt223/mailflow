import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { InscriptionDonnees, Role, Session, TokenResponse } from './models';

const ROLES: Role[] = ['ADMIN', 'MANAGER', 'AGENT', 'AUDITEUR'];

interface JetonCharge {
  sub: string;
  org: string;
  role: string;
  email: string;
  exp: number;
}

// Lecture des informations du jeton pour l'affichage. Ce n'est PAS une vérification :
// c'est le serveur qui valide la signature à chaque appel.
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

  // Le jeton reste en mémoire : jamais dans localStorage ni sessionStorage (lisibles par un script injecté).
  // Conséquence : un rechargement de la page ramène à la connexion.
  private readonly etat = signal<Session | null>(null);
  private minuteur: ReturnType<typeof setTimeout> | undefined;

  readonly session = this.etat.asReadonly();
  readonly connecte = computed(() => this.etat() !== null);
  readonly role = computed(() => this.etat()?.role ?? null);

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

  deconnexion(expire = false): void {
    clearTimeout(this.minuteur);
    this.etat.set(null);
    void this.router.navigate(['/connexion'], expire ? { queryParams: { expire: 1 } } : {});
  }

  possedeRole(roles: Role[]): boolean {
    const role = this.role();
    return role !== null && roles.includes(role);
  }

  private ouvrirSession(reponse: TokenResponse): void {
    const charge = decoderJeton(reponse.token);
    if (!ROLES.includes(charge.role as Role) || !charge.exp) throw new Error('Jeton invalide');

    const session: Session = {
      token: reponse.token,
      utilisateurId: charge.sub,
      organisationId: charge.org,
      email: charge.email,
      role: charge.role as Role,
      expireLe: charge.exp * 1000,
    };
    this.etat.set(session);

    // Déconnexion automatique à l'expiration du jeton
    clearTimeout(this.minuteur);
    this.minuteur = setTimeout(
      () => this.deconnexion(true),
      Math.max(session.expireLe - Date.now(), 0),
    );
  }
}
