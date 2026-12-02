// Pas de caractères ambigus (I, l, 1, O, 0) : le mot de passe est transmis à une personne
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!#$%*+-=?';

export function motDePasseAleatoire(longueur = 16): string {
  const limite = 256 - (256 % ALPHABET.length); // rejet des valeurs qui fausseraient le tirage
  let resultat = '';
  while (resultat.length < longueur) {
    for (const octet of crypto.getRandomValues(new Uint8Array(32))) {
      if (octet < limite && resultat.length < longueur) {
        resultat += ALPHABET[octet % ALPHABET.length];
      }
    }
  }
  return resultat;
}
