export type Role = 'ADMIN' | 'MANAGER' | 'AGENT' | 'AUDITEUR';
export type StatutMail = 'NOUVEAU' | 'EN_COURS' | 'TRAITE';
export const STATUTS: StatutMail[] = ['NOUVEAU', 'EN_COURS', 'TRAITE'];

export interface TokenResponse {
  token: string;
  type: string;
  expireDansSecondes: number;
}

export interface InscriptionDonnees {
  organisation: string;
  prenom: string;
  nom: string;
  email: string;
  motDePasse: string;
}

export interface Session {
  token: string;
  utilisateurId: string;
  organisationId: string;
  email: string;
  role: Role;
  expireLe: number; // millisecondes depuis 1970
}

export interface Moi {
  id: string;
  email: string;
  role: Role;
  organisationId: string;
}

export interface Page<T> {
  content: T[];
  page: { size: number; number: number; totalElements: number; totalPages: number };
}

export interface MailResume {
  id: string;
  expediteur: string;
  objet: string;
  statut: StatutMail;
  assigneA: string | null;
  recuLe: string;
  direction: 'ENTRANT' | 'SORTANT';
  destinataires: string;
}

export interface MailDetail {
  id: string;
  expediteur: string;
  destinataires: string[];
  copie: string[];
  objet: string;
  corps: string;
  statut: StatutMail;
  assigneA: string | null;
  recuLe: string;
  creeLe: string;
  direction: 'ENTRANT' | 'SORTANT';
  piecesIgnorees: number;
  boiteMailId: string | null;
}

export interface FichierMeta {
  id: string;
  nom: string;
  typeMime: string;
  tailleOctets: number;
  proprietaireId: string | null;
  mailId: string | null;
  creeLe: string;
}

export interface UtilisateurResume {
  id: string;
  email: string;
  prenom: string;
  nom: string;
  role: Role;
  actif: boolean;
}

export interface BoiteExpedition {
  id: string;
  nom: string;
  adresse: string;
}

export interface EnvoiMailRequest {
  boiteMailId: string;
  destinataires: string[];
  copie: string[];
  objet: string;
  corps: string;
  fichierIds: string[];
}

export interface ReponseRequest {
  boiteMailId: string;
  repondreATous: boolean;
  corps: string;
  fichierIds: string[];
}
