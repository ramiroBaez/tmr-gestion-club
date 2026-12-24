// Configuración de Vercel. Se evalúa al compilar, así cada proyecto de Vercel puede apuntar a su propio
// backend con la variable API_DESTINO. Sin ella se usa el backend del club.
const BACKEND_DEL_CLUB = 'https://tmr-backend-w4qt.onrender.com';
const destino = process.env.API_DESTINO?.replace(/\/+$/, '');

// La demo nunca puede quedar conectada al backend real por olvidarse la variable.
if (process.env.VITE_DEMO_MODE === 'true' && (!destino || destino === BACKEND_DEL_CLUB)) {
  throw new Error('VITE_DEMO_MODE=true necesita API_DESTINO con la URL del backend de la demo');
}

export const config = {
  rewrites: [
    { source: '/api/:path*', destination: `${destino || BACKEND_DEL_CLUB}/api/:path*` },
    { source: '/(.*)', destination: '/index.html' },
  ],
  headers: [
    {
      source: '/(.*)',
      headers: [
        {
          key: 'Content-Security-Policy',
          value:
            "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests",
        },
        { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
        { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
      ],
    },
    {
      source: '/assets/(.*)',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
    },
    {
      source: '/index.html',
      headers: [{ key: 'Cache-Control', value: 'no-cache' }],
    },
  ],
};
