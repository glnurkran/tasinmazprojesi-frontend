import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, forkJoin, shareReplay } from 'rxjs';
import { environment } from '../../environments/environment';
import { IlDto, IlceDto, MahalleDto } from '../models/il-ilce-mahalle.model';

export interface AdresVerisi {
  iller: IlDto[];
  ilceler: IlceDto[];
  mahalleler: MahalleDto[];
}

// İl / ilçe / mahalle ana verileri yalnızca okunur; yönetimi Admin API'si üzerindendir.
@Injectable({ providedIn: 'root' })
export class IlIlceMahalleService {
  private apiBase = environment.apiUrl;
  private cache$?: Observable<AdresVerisi>;

  constructor(private http: HttpClient) {}

  getAll(): Observable<AdresVerisi> {
    if (!this.cache$) {
      this.cache$ = forkJoin({
        iller: this.http.get<IlDto[]>(`${this.apiBase}/il`),
        ilceler: this.http.get<IlceDto[]>(`${this.apiBase}/ilce`),
        mahalleler: this.http.get<MahalleDto[]>(`${this.apiBase}/mahalle`)
      }).pipe(shareReplay(1));
    }
    return this.cache$;
  }

  clearCache(): void {
    this.cache$ = undefined;
  }
}
