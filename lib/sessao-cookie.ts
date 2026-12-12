export function opcoesCookieSessao() {
  return {
    secure: process.env.NODE_ENV === 'production',
  }
}
