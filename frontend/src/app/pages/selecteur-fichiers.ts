import { Component, computed, model, signal } from '@angular/core';
import { formaterTaille } from '../core/format';

const EXTENSIONS = [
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
const MAX_FICHIERS = 10;
const MAX_TOTAL = 20 * 1024 * 1024;

@Component({
  selector: 'app-selecteur-fichiers',
  template: `
    <label for="pieces-jointes">Pièces jointes</label>
    <input
      #champ
      id="pieces-jointes"
      type="file"
      multiple
      [accept]="accept"
      (change)="ajouter(champ.files); champ.value = ''"
    />
    <p class="discret">
      PDF, images, Word, Excel, PowerPoint, OpenDocument, texte ou CSV. {{ maxFichiers }} fichiers
      et 20 Mo au total.
    </p>

    @if (erreur(); as message) {
      <p class="alerte erreur" role="alert">{{ message }}</p>
    }

    @if (fichiers().length > 0) {
      <ul class="pieces">
        @for (f of fichiers(); track $index) {
          <li>
            <span
              >{{ f.name }} <small class="discret">({{ taille(f.size) }})</small></span
            >
            <button type="button" class="secondaire" (click)="retirer($index)">Retirer</button>
          </li>
        }
      </ul>
      <p class="discret">{{ taille(total()) }} sur 20 Mo</p>
    }
  `,
  styles: `
    .pieces {
      list-style: none;
      margin: 0.5rem 0;
      padding: 0;
    }
    .pieces li {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 1rem;
      padding: 0.35rem 0;
      border-bottom: 1px solid var(--bordure);
    }
    .pieces button {
      margin: 0;
    }
  `,
})
export class SelecteurFichiers {
  readonly fichiers = model<File[]>([]);

  protected readonly erreur = signal<string | null>(null);
  protected readonly total = computed(() =>
    this.fichiers().reduce((somme, f) => somme + f.size, 0),
  );
  protected readonly accept = EXTENSIONS.map((e) => `.${e}`).join(',');
  protected readonly maxFichiers = MAX_FICHIERS;
  protected readonly taille = formaterTaille;

  protected ajouter(liste: FileList | null): void {
    if (!liste) return;
    const refus: string[] = [];
    const retenus = [...this.fichiers()];
    let total = this.total();

    for (const fichier of Array.from(liste)) {
      const extension = fichier.name.split('.').pop()?.toLowerCase() ?? '';
      if (!EXTENSIONS.includes(extension)) {
        refus.push(`${fichier.name} (type non autorisé)`);
      } else if (fichier.size === 0) {
        refus.push(`${fichier.name} (fichier vide)`);
      } else if (retenus.length >= MAX_FICHIERS) {
        refus.push(`${fichier.name} (${MAX_FICHIERS} fichiers au maximum)`);
      } else if (total + fichier.size > MAX_TOTAL) {
        refus.push(`${fichier.name} (20 Mo au total au maximum)`);
      } else if (!retenus.some((f) => f.name === fichier.name && f.size === fichier.size)) {
        retenus.push(fichier);
        total += fichier.size;
      }
    }
    this.fichiers.set(retenus);
    this.erreur.set(refus.length > 0 ? `Non ajoutés : ${refus.join(', ')}.` : null);
  }

  protected retirer(index: number): void {
    this.fichiers.update((liste) => liste.filter((_, i) => i !== index));
    this.erreur.set(null);
  }
}
