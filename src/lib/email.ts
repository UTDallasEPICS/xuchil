// Shared by the create-user page and POST /api/users so both accept the same addresses.
// Deliberately simple: something@something.something, no spaces. Catches typos like a missing
// "@" or ".com" without rejecting unusual but real addresses.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const INVALID_EMAIL_MESSAGE =
  "El correo electrónico no es válido. Debe tener la forma nombre@dominio.com.";

export function isValidEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email.trim());
}
