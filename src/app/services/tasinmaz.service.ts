import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  ImportResult, PagedResult, TasinmazDto, TasinmazFilter, TasinmazKesisim, TasinmazSaveDto
} from '../models/tasinmaz.model';
import { TasinmazResim } from '../models/tasinmaz-resim.model';
import { toHttpParams } from '../shared/http-utils';

@Injectable({ providedIn: 'root' })
export class TasinmazService {
  private baseUrl = `${environment.apiUrl}/tasinmaz`;

  constructor(private http: HttpClient) {}

  getPaged(filter: TasinmazFilter): Observable<PagedResult<TasinmazDto>> {
    return this.http.get<PagedResult<TasinmazDto>>(this.baseUrl, { params: toHttpParams(filter) });
  }

  /** Harita için aynı filtrelerle sayfalamasız liste */
  getForMap(filter: TasinmazFilter): Observable<TasinmazDto[]> {
    const { page, pageSize, ...rest } = filter;
    return this.http.get<TasinmazDto[]>(`${this.baseUrl}/map`, { params: toHttpParams(rest) });
  }

  getIntersections(filter: TasinmazFilter): Observable<TasinmazKesisim[]> {
    const { page, pageSize, ...rest } = filter;
    return this.http.get<TasinmazKesisim[]>(`${this.baseUrl}/intersections`, { params: toHttpParams(rest) });
  }

  getNitelikler(): Observable<string[]> {
    return this.http.get<string[]>(`${this.baseUrl}/nitelikler`);
  }

  getById(id: number): Observable<TasinmazDto> {
    return this.http.get<TasinmazDto>(`${this.baseUrl}/${id}`);
  }

  add(dto: TasinmazSaveDto): Observable<TasinmazDto> {
    return this.http.post<TasinmazDto>(this.baseUrl, dto);
  }

  update(id: number, dto: TasinmazSaveDto): Observable<TasinmazDto> {
    return this.http.put<TasinmazDto>(`${this.baseUrl}/${id}`, dto);
  }

  delete(id: number): Observable<unknown> {
    return this.http.delete(`${this.baseUrl}/${id}`);
  }

  bulkDelete(ids: number[]): Observable<unknown> {
    return this.http.post(`${this.baseUrl}/bulk-delete`, ids);
  }

  /** Ekranda uygulanan filtrelerle dışa aktarma (SRS 3.2.4 REQ-3) */
  export(format: 'excel' | 'pdf', filter: TasinmazFilter): Observable<Blob> {
    const { page, pageSize, ...rest } = filter;
    return this.http.get(`${this.baseUrl}/export-${format}`, { params: toHttpParams(rest), responseType: 'blob' });
  }

  getImportTemplate(): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/import-template`, { responseType: 'blob' });
  }

  importExcel(file: File): Observable<ImportResult> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<ImportResult>(`${this.baseUrl}/import-excel`, formData);
  }

  getImages(propertyId: number): Observable<TasinmazResim[]> {
    return this.http.get<TasinmazResim[]>(`${this.baseUrl}/${propertyId}/images`);
  }

  /** Fotoğraflar yetki kontrollü uçtan Blob olarak alınır */
  getImageBlob(imageId: number): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/image/${imageId}/file`, { responseType: 'blob' });
  }

  uploadImage(propertyId: number, file: File): Observable<TasinmazResim> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<TasinmazResim>(`${this.baseUrl}/${propertyId}/image`, formData);
  }

  deleteImage(imageId: number): Observable<unknown> {
    return this.http.delete(`${this.baseUrl}/image/${imageId}`);
  }
}
