import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { LogDto, LogFilter } from '../models/log.model';
import { PagedResult } from '../models/tasinmaz.model';
import { toHttpParams } from '../shared/http-utils';

@Injectable({ providedIn: 'root' })
export class LogService {
  private baseUrl = `${environment.apiUrl}/log`;

  constructor(private http: HttpClient) {}

  getPaged(filter: LogFilter): Observable<PagedResult<LogDto>> {
    return this.http.get<PagedResult<LogDto>>(this.baseUrl, { params: toHttpParams(filter) });
  }

  getActionTypes(): Observable<string[]> {
    return this.http.get<string[]>(`${this.baseUrl}/action-types`);
  }

  export(format: 'excel' | 'pdf', filter: LogFilter): Observable<Blob> {
    const { page, pageSize, ...rest } = filter;
    return this.http.get(`${this.baseUrl}/export-${format}`, { params: toHttpParams(rest), responseType: 'blob' });
  }
}
