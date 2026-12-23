import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { Router } from '@angular/router';
import { LogService } from '../services/log.service';
import { UserService } from '../services/user.service';
import { AuthService } from '../services/auth.service';
import { LogDto, LogFilter } from '../models/log.model';
import { UserDto } from '../models/user.model';
import { downloadBlob, getErrorMessage, pageNumbers } from '../shared/http-utils';

@Component({
  selector: 'app-logs',
  templateUrl: './logs.component.html',
  styleUrls: ['./logs.component.scss']
})
export class LogsComponent implements OnInit {
  logs: LogDto[] = [];
  users: UserDto[] = [];
  actionTypes: string[] = [];

  filterForm!: FormGroup;
  appliedFilter: LogFilter = {};

  page = 1;
  pageSize = 20;
  totalCount = 0;
  totalPages = 0;

  isLoading = false;
  isExportingExcel = false;
  isExportingPdf = false;
  errorMessage = '';

  constructor(
    private fb: FormBuilder,
    private logService: LogService,
    private userService: UserService,
    public authService: AuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.filterForm = this.fb.group({
      userId: [null],
      status: [''],
      actionType: [''],
      description: [''],
      userIp: [''],
      baslangic: [''],
      bitis: ['']
    });

    this.loadLogs();
    this.userService.getAll().subscribe({ next: res => (this.users = res) });
    this.logService.getActionTypes().subscribe({ next: res => (this.actionTypes = res) });
  }

  private toIso(local: string): string | null {
    return local ? new Date(local).toISOString() : null;
  }

  applyFilters(): void {
    const v = this.filterForm.value;
    if (v.baslangic && v.bitis && new Date(v.baslangic) > new Date(v.bitis)) {
      this.errorMessage = 'Başlangıç tarihi bitiş tarihinden sonra olamaz.';
      return;
    }
    this.appliedFilter = {
      userId: v.userId,
      status: v.status || null,
      actionType: v.actionType || null,
      description: v.description?.trim() || null,
      userIp: v.userIp?.trim() || null,
      baslangicTarihi: this.toIso(v.baslangic),
      bitisTarihi: this.toIso(v.bitis)
    };
    this.page = 1;
    this.loadLogs();
  }

  resetFilters(): void {
    this.filterForm.reset({ userId: null, status: '', actionType: '', description: '', userIp: '', baslangic: '', bitis: '' });
    this.appliedFilter = {};
    this.page = 1;
    this.loadLogs();
  }

  loadLogs(): void {
    this.isLoading = true;
    this.logService.getPaged({ ...this.appliedFilter, page: this.page, pageSize: this.pageSize }).subscribe({
      next: res => {
        this.logs = res.items;
        this.totalCount = res.totalCount;
        this.totalPages = res.totalPages;
        this.isLoading = false;
      },
      error: err => {
        this.isLoading = false;
        this.errorMessage = getErrorMessage(err, 'Loglar yüklenemedi.');
      }
    });
  }

  goToPage(p: number | '…'): void {
    if (p === '…' || p < 1 || p > this.totalPages || p === this.page) return;
    this.page = p;
    this.loadLogs();
  }

  changePageSize(size: string): void {
    this.pageSize = Number(size);
    this.page = 1;
    this.loadLogs();
  }

  get pages(): (number | '…')[] {
    return pageNumbers(this.page, this.totalPages);
  }

  get rangeStart(): number {
    return this.totalCount === 0 ? 0 : (this.page - 1) * this.pageSize + 1;
  }

  get rangeEnd(): number {
    return Math.min(this.page * this.pageSize, this.totalCount);
  }

  /** Ekranda uygulanan filtrelerle dışa aktarma (SRS 3.2.6) */
  download(format: 'excel' | 'pdf'): void {
    const flag = format === 'excel' ? 'isExportingExcel' : 'isExportingPdf';
    this[flag] = true;
    this.logService.export(format, this.appliedFilter).subscribe({
      next: blob => {
        this[flag] = false;
        downloadBlob(blob, `Sistem_Loglari_${new Date().toISOString().slice(0, 10)}.${format === 'excel' ? 'xlsx' : 'pdf'}`);
      },
      error: () => {
        this[flag] = false;
        this.errorMessage = 'Dışa aktarma başarısız oldu. (Failed to export.)';
      }
    });
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
