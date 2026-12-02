import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { Equipe } from './models';

@Injectable({ providedIn: 'root' })
export class EquipesApi {
  private readonly http = inject(HttpClient);

  // ADMIN et MANAGER voient toutes les équipes, les autres seulement les leurs
  lister(): Observable<Equipe[]> {
    return this.http.get<Equipe[]>('/api/equipes');
  }
}
