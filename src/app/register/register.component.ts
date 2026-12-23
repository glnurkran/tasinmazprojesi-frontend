import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators, AbstractControl, ValidationErrors } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { PASSWORD_PATTERN, PASSWORD_RULES, passwordRuleOk } from '../shared/password-rules';
import { getErrorMessage } from '../shared/http-utils';

@Component({
  selector: 'app-register',
  templateUrl: './register.component.html',
  styleUrls: ['./register.component.scss']
})
export class RegisterComponent implements OnInit {
  registerForm!: FormGroup;
  errorMessage = '';
  isInfoAlertOpen = false;
  infoAlertTitle = '';
  infoAlertMessage = '';
  isSuccess = false;

  readonly passwordRules = PASSWORD_RULES;

  openInfoAlert(title: string, message: string): void {
    this.infoAlertTitle = title;
    this.infoAlertMessage = message;
    this.isInfoAlertOpen = true;
  }

  closeInfoAlert(): void {
    this.isInfoAlertOpen = false;
    if (this.isSuccess) {
      this.router.navigate(['/login']);
    }
  }

  constructor(
    private fb: FormBuilder,
    private router: Router,
    private authService: AuthService
  ) {}

  ngOnInit(): void {
    this.registerForm = this.fb.group({
      fullName: ['', [Validators.required]],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.pattern(PASSWORD_PATTERN)]],
      confirmPassword: ['', [Validators.required]],
      terms: [false, [Validators.requiredTrue]]
    }, {
      validators: this.passwordMatchValidator
    });

  }

  ruleOk(rule: string): boolean {
    return passwordRuleOk(rule, this.registerForm.get('password')?.value || '');
  }

  passwordMatchValidator(control: AbstractControl): ValidationErrors | null {
    const password = control.get('password')?.value;
    const confirmPassword = control.get('confirmPassword')?.value;
    const confirmControl = control.get('confirmPassword');

    if (password !== confirmPassword) {
      if (confirmControl && !confirmControl.hasError('required')) {
        confirmControl.setErrors({ passwordMismatch: true });
      }
      return { passwordMismatch: true };
    } else {
      if (confirmControl && confirmControl.hasError('passwordMismatch')) {
        confirmControl.setErrors(null);
      }
    }
    return null;
  }

  onSubmit(): void {
    if (this.registerForm.valid) {
      this.errorMessage = '';
      const registerDto = {
        kullaniciAdi: this.registerForm.value.fullName,
        email: this.registerForm.value.email,
        sifre: this.registerForm.value.password
      };

      this.authService.register(registerDto).subscribe({
        next: (response) => {
          this.isSuccess = true;
          this.openInfoAlert('Başarılı', 'Kayıt Başarılı! Giriş ekranına yönlendiriliyorsunuz.');
        },
        error: (err) => {
          console.error(err);
          this.isSuccess = false;
          this.errorMessage = getErrorMessage(err, 'Kayıt sırasında bir hata oluştu.');
          this.openInfoAlert('Kayıt Hatası', this.errorMessage);
        }
      });
    } else {
      this.registerForm.markAllAsTouched();
    }
  }
}
