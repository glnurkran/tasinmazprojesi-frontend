import { Injectable } from '@angular/core';
import { CanActivate, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

// SRS 3.2.10 REQ-1: Alan analizi tüm oturum açmış kullanıcılara (Admin dahil) açıktır.
@Injectable({ providedIn: 'root' })
export class SpatialAnalysisGuard implements CanActivate {
  constructor(private authService: AuthService, private router: Router) {}

  canActivate(): boolean {
    if (this.authService.isLoggedIn()) {
      return true;
    }
    this.router.navigate(['/login']);
    return false;
  }
}
