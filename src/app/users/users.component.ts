import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, FormControl, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { UserService } from '../services/user.service';
import { AuthService } from '../services/auth.service';
import { UserDto, UserSaveDto } from '../models/user.model';
import { getErrorMessage, pageNumbers } from '../shared/http-utils';
import { PASSWORD_PATTERN, PASSWORD_RULES, passwordRuleOk } from '../shared/password-rules';

@Component({
  selector: 'app-users',
  templateUrl: './users.component.html',
  styleUrls: ['./users.component.scss']
})
export class UsersComponent implements OnInit, OnDestroy {
  users: UserDto[] = [];
  isLoading = false;

  // Sayfalama (SRS 3.2.9 REQ-9)
  page = 1;
  pageSize = 10;
  totalCount = 0;
  totalPages = 0;
  searchControl = new FormControl('', { nonNullable: true });

  isModalOpen = false;
  isEditMode = false;
  selectedUserId?: number;
  userForm!: FormGroup;
  readonly passwordRules = PASSWORD_RULES;

  isInfoAlertOpen = false;
  infoAlertTitle = '';
  infoAlertMessage = '';

  isConfirmModalOpen = false;
  confirmModalTitle = '';
  confirmModalMessage = '';
  confirmCallback: () => void = () => {};

  private sub?: Subscription;

  constructor(
    private fb: FormBuilder,
    private router: Router,
    private userService: UserService,
    public authService: AuthService
  ) {}

  ngOnInit(): void {
    this.userForm = this.fb.group({
      kullaniciAdi: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(50)]],
      email: ['', [Validators.required, Validators.email]],
      sifre: ['', [Validators.pattern(PASSWORD_PATTERN)]],
      rol: ['User', Validators.required]
    });

    this.sub = this.searchControl.valueChanges.pipe(debounceTime(300), distinctUntilChanged()).subscribe(() => {
      this.page = 1;
      this.loadUsers();
    });

    this.loadUsers();
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  loadUsers(): void {
    this.isLoading = true;
    this.userService.getPaged(this.page, this.pageSize, this.searchControl.value.trim() || undefined).subscribe({
      next: res => {
        this.users = res.items;
        this.totalCount = res.totalCount;
        this.totalPages = res.totalPages;
        this.isLoading = false;
        if (res.items.length === 0 && this.page > 1) this.goToPage(this.page - 1);
      },
      error: err => {
        this.isLoading = false;
        this.openInfoAlert('Hata', getErrorMessage(err, 'Kullanıcılar yüklenemedi.'));
      }
    });
  }

  goToPage(p: number | '…'): void {
    if (p === '…' || p < 1 || p > this.totalPages || p === this.page) return;
    this.page = p;
    this.loadUsers();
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

  openAddModal(): void {
    this.isEditMode = false;
    this.selectedUserId = undefined;
    this.userForm.reset({ kullaniciAdi: '', email: '', sifre: '', rol: 'User' });
    this.userForm.get('sifre')!.setValidators([Validators.required, Validators.pattern(PASSWORD_PATTERN)]);
    this.userForm.get('sifre')!.updateValueAndValidity();
    this.isModalOpen = true;
  }

  openEditModal(user: UserDto): void {
    this.isEditMode = true;
    this.selectedUserId = user.id;
    this.userForm.reset({ kullaniciAdi: user.kullaniciAdi, email: user.email, sifre: '', rol: user.rol });
    // Düzenlemede şifre isteğe bağlıdır; girilirse kurala uymalıdır
    this.userForm.get('sifre')!.setValidators([Validators.pattern(PASSWORD_PATTERN)]);
    this.userForm.get('sifre')!.updateValueAndValidity();
    this.isModalOpen = true;
  }

  closeModal(): void {
    this.isModalOpen = false;
  }

  onSubmit(): void {
    if (this.userForm.invalid) {
      this.userForm.markAllAsTouched();
      this.openInfoAlert('Hata', this.isEditMode
        ? 'Kullanıcı güncellenemedi. Lütfen tüm zorunlu alanları kontrol edin.'
        : 'Kullanıcı eklenemedi. Lütfen tüm zorunlu alanları kontrol edin.');
      return;
    }

    const v = this.userForm.value;
    const dto: UserSaveDto = { kullaniciAdi: v.kullaniciAdi.trim(), email: v.email.trim(), rol: v.rol };
    if (v.sifre) dto.sifre = v.sifre;

    if (this.isEditMode && this.selectedUserId !== undefined) {
      this.userService.update(this.selectedUserId, dto).subscribe({
        next: () => {
          this.closeModal();
          this.loadUsers(); // SRS 3.2.9 REQ-7
          this.openInfoAlert('Başarılı', 'Kullanıcı başarıyla güncellendi.');
        },
        error: err => this.openInfoAlert('Hata', getErrorMessage(err, 'Kullanıcı güncellenemedi. Lütfen tüm zorunlu alanları kontrol edin.'))
      });
    } else {
      this.userService.add(dto).subscribe({
        next: () => {
          this.closeModal();
          this.loadUsers();
          this.openInfoAlert('Başarılı', 'Kullanıcı başarıyla eklendi.');
        },
        error: err => this.openInfoAlert('Hata', getErrorMessage(err, 'Kullanıcı eklenemedi. Lütfen tüm zorunlu alanları kontrol edin.'))
      });
    }
  }

  deleteUser(user: UserDto): void {
    const adet = user.tasinmazSayisi ?? 0;
    this.openConfirmModal(
      'Kullanıcıyı Sil',
      `"${user.kullaniciAdi}" kullanıcısını silmek istiyor musunuz?\n` +
      `Bu kullanıcıya ait ${adet} taşınmaz ve fotoğrafları da kalıcı olarak silinecektir.`,
      () => {
        this.userService.delete(user.id!).subscribe({
          next: () => {
            this.loadUsers();
            this.openInfoAlert('Başarılı', 'Kullanıcı ve bağlı taşınmazları başarıyla silindi.');
          },
          error: err => this.openInfoAlert('Hata', getErrorMessage(err, 'Silme işlemi başarısız oldu.'))
        });
      }
    );
  }

  checkPasswordRequirement(rule: string): boolean {
    return passwordRuleOk(rule, this.userForm?.get('sifre')?.value || '');
  }

  openInfoAlert(title: string, message: string): void {
    this.infoAlertTitle = title;
    this.infoAlertMessage = message;
    this.isInfoAlertOpen = true;
  }

  closeInfoAlert(): void {
    this.isInfoAlertOpen = false;
  }

  openConfirmModal(title: string, message: string, onConfirm: () => void): void {
    this.confirmModalTitle = title;
    this.confirmModalMessage = message;
    this.confirmCallback = onConfirm;
    this.isConfirmModalOpen = true;
  }

  closeConfirmModal(): void {
    this.isConfirmModalOpen = false;
  }

  onConfirmAction(): void {
    this.isConfirmModalOpen = false;
    this.confirmCallback();
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
