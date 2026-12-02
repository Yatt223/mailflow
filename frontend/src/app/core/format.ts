import { Droit, StatutMail } from './models';

export const LIBELLES_STATUT: Record<StatutMail, string> = {
  NOUVEAU: 'Nouveau',
  EN_COURS: 'En cours',
  TRAITE: 'Traité',
};

export const LIBELLES_DROIT: Record<Droit, string> = {
  AUCUN: 'Aucun',
  LECTURE: 'Lecture',
  MODIFICATION: 'Modification',
  PROPRIETAIRE: 'Propriétaire',
};

// Mêmes types que le serveur : celui-ci reste l'autorité (extension et contenu vérifiés)
export const EXTENSIONS_AUTORISEES = [
  'pdf',
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'docx',
  'xlsx',
  'pptx',
  'odt',
  'ods',
  'txt',
  'csv',
];
export const TAILLE_MAX_FICHIER = 25 * 1024 * 1024;

export function extensionDe(nom: string): string {
  const i = nom.lastIndexOf('.');
  return i > 0 ? nom.slice(i + 1).toLowerCase() : '';
}

export function formaterTaille(octets: number): string {
  if (octets < 1024) return `${octets} o`;
  if (octets < 1024 * 1024) return `${(octets / 1024).toFixed(1)} Ko`;
  return `${(octets / (1024 * 1024)).toFixed(1)} Mo`;
}

const MOTIF_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Un identifiant venant de l'URL est vérifié avant d'être placé dans un appel à l'API
export function estUuid(valeur: string): boolean {
  return MOTIF_UUID.test(valeur);
}
