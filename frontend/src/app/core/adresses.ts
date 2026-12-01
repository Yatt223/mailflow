export interface Analyse {
  valides: string[];
  invalides: string[];
}

// Contrôle léger côté navigateur : le serveur valide strictement chaque adresse
const MOTIF = /^[^\s@,;<>]+@[^\s@,;<>]+$/;

export function analyserAdresses(saisie: string): Analyse {
  const vues = new Set<string>();
  const valides: string[] = [];
  const invalides: string[] = [];
  for (const brut of saisie.split(/[,;\s]+/)) {
    const adresse = brut.trim();
    if (!adresse) continue;
    const cle = adresse.toLowerCase();
    if (vues.has(cle)) continue;
    vues.add(cle);
    (MOTIF.test(adresse) ? valides : invalides).push(adresse);
  }
  return { valides, invalides };
}
