import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { UserDto, UserSaveDto } from '../models/user.model';
import { PagedResult } from '../models/tasinmaz.model';
import { toHttpParams } from '../shared/http-utils';

@Injectable({ providedIn: 'root' })
export class UserService {
  private baseUrl = `${environment.apiUrl}/user`;

  constructor(private http: HttpClient) {}

  getPaged(page: number, pageSize: number, arama?: string): Observable<PagedResult<UserDto>> {
    return this.http.get<PagedResult<UserDto>>(this.baseUrl, { params: toHttpParams({ page, pageSize, arama }) });
  }

  /** Filtre açılır listeleri için tüm kullanıcılar */
  getAll(): Observable<UserDto[]> {
    return this.http.get<UserDto[]>(`${this.baseUrl}/all`);
  }

  add(dto: UserSaveDto): Observable<UserDto> {
    return this.http.post<UserDto>(this.baseUrl, dto);
  }

  update(id: number, dto: UserSaveDto): Observable<unknown> {
    return this.http.put(`${this.baseUrl}/${id}`, dto);
  }

  delete(id: number): Observable<{ message: string; deletedProperties: number }> {
    return this.http.delete<{ message: string; deletedProperties: number }>(`${this.baseUrl}/${id}`);
  }
}
