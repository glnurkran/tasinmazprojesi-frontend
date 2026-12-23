// SRS 3.2.9 REQ-10 / 4.2.3: 8-12 karakter, en az bir harf, bir rakam ve bir özel karakter.
// Backend'deki PasswordHelper.SifreDeseni ile birebir aynıdır.
export const PASSWORD_PATTERN = /^(?=.*[A-Za-zÇĞİÖŞÜçğıöşü])(?=.*\d)(?=.*[^A-Za-zÇĞİÖŞÜçğıöşü\d\s])\S{8,12}$/;

export const PASSWORD_RULES = [
  { key: 'length', label: '8 ile 12 karakter arasında' },
  { key: 'letter', label: 'En az bir harf' },
  { key: 'digit', label: 'En az bir rakam (0-9)' },
  { key: 'special', label: 'En az bir özel karakter (!@#$%^&* vb.)' },
  { key: 'noSpace', label: 'Boşluk içermemeli' }
];

export function passwordRuleOk(rule: string, value: string): boolean {
  switch (rule) {
    case 'length':
      return value.length >= 8 && value.length <= 12;
    case 'letter':
      return /[A-Za-zÇĞİÖŞÜçğıöşü]/.test(value);
    case 'digit':
      return /\d/.test(value);
    case 'special':
      return /[^A-Za-zÇĞİÖŞÜçğıöşü\d\s]/.test(value);
    case 'noSpace':
      return value.length > 0 && !/\s/.test(value);
    default:
      return false;
  }
}
