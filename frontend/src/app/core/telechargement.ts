export function declencherTelechargement(blob: Blob, nom: string): void {
  const url = URL.createObjectURL(blob);
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = nom.replace(/[\\/]/g, '_');
  lien.rel = 'noopener';
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// Lit le nom du fichier dans l'en-tête Content-Disposition envoyé par le serveur
export function nomDepuisEntete(entete: string | null, defaut: string): string {
  if (!entete) return defaut;
  const etendu = /filename\*=UTF-8''([^;]+)/i.exec(entete);
  if (etendu) {
    try {
      return decodeURIComponent(etendu[1]);
    } catch {
      // nom mal encodé : on essaie la forme simple ci-dessous
    }
  }
  const simple = /filename="?([^";]+)"?/i.exec(entete);
  return simple ? simple[1] : defaut;
}
