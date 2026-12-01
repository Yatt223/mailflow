export type Role = 'ADMIN' | 'MANAGER' | 'AGENT' | 'AUDITEUR';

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
