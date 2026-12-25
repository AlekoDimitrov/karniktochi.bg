// Sent with every response of the Worker (src/middleware.ts); public/_headers repeats them for static files.
// Only the site itself may show its pages in a frame, so another site can't trick a signed-in admin into clicking.
export const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Content-Security-Policy': "frame-ancestors 'self'",
};
