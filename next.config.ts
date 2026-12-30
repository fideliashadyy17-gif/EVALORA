import type { NextConfig } from "next";

/**
 * HTTP security headers.
 *
 * Production (`VERCEL_ENV=production`) gets the strict policy: HTTPS-only
 * subresource connections, HSTS, clickjacking protection restricted to the
 * platform's own origin. Non-production builds (local verification harnesses
 * that talk to an http://127.0.0.1 Supabase, and hosted review previews that
 * are embedded in an iframe) keep the same protections while allowing local
 * cleartext endpoints and the preview frame ancestors.
 *
 * Compatibility notes — do NOT tighten these blindly:
 *  • Next.js emits inline hydration scripts and inline styles, and the rich
 *   math/brand surfaces rely on inline styles → 'unsafe-inline' is required
 *   until a per-request nonce pipeline is introduced for every route
 *   (including statically cached pages).
 *  • StudentImportWizard loads pdf.js (eval-based font fast path) and
 *   Tesseract.js (WebAssembly + worker from cdn.jsdelivr.net) in the browser
 *   → 'unsafe-eval', 'wasm-unsafe-eval' and the jsdelivr worker origin.
 *  • Proctoring needs camera, microphone and screen capture on our own origin;
 *   lockdown / live projector screens need the Fullscreen API.
 * XSS is remediated at the output-encoding sink (src/lib/mathRender.ts); this
 * CSP is defence in depth, not the primary XSS control.
 */
// Vercel production, or any host whose build sets EVALORA_DEPLOY_ENV=production (Cloudflare Workers).
// A host that is not recognised as production gets the permissive preview policy, so this must be set.
const isProduction = process.env.VERCEL_ENV === "production" || process.env.EVALORA_DEPLOY_ENV === "production";

const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "form-action 'self'",
  isProduction
    ? "frame-ancestors 'self'"
    : "frame-ancestors 'self' https://arena.ai https://*.arena.ai https://*.e2b.app",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob: https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https:${isProduction ? "" : " http:"}`,
  "font-src 'self' data:",
  `connect-src 'self' https: wss:${isProduction ? "" : " http: ws:"}`,
  `media-src 'self' data: blob: https:${isProduction ? "" : " http:"}`,
  "worker-src 'self' blob: https://cdn.jsdelivr.net",
  "child-src 'self' blob: https://cdn.jsdelivr.net",
  "frame-src 'self' blob: https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com",
  "manifest-src 'self'",
  ...(isProduction ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Modern browsers enforce CSP frame-ancestors above; legacy fallback.
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  // Cross-origin requests receive only the origin, never exam URLs or tokens.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Isolate the browsing context while keeping auth/print popups working.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  {
    key: "Permissions-Policy",
    value:
      "camera=(self), microphone=(self), display-capture=(self), " +
      "fullscreen=(self https://www.youtube-nocookie.com https://player.vimeo.com), " +
      "geolocation=(), payment=(), usb=(), bluetooth=(), serial=(), hid=(), " +
      "accelerometer=(), gyroscope=(), magnetometer=()",
  },
  ...(isProduction
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]
    : []),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // pdfjs-dist v6 is ESM with worker/dynamic-import internals that break when
  // webpack inlines them into a server action or route (getDocument rejects on
  // perfectly valid PDFs — reproduced on a production build). Keeping it
  // external loads the real package at runtime, the path plain Node uses.
  serverExternalPackages: ["pdfjs-dist"],
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
  // Image attachments travel as data URIs inside server actions. The default
  // 1 MB action body would reject a photo before the model ever sees it.
  experimental: {
    serverActions: {
      bodySizeLimit: "8mb",
    },
    // Tree-shake large icon/editor/LiveKit barrels at build time so a module
    // that uses one icon does not ship the whole package to the browser.
    optimizePackageImports: [
      "lucide-react",
      "@supabase/supabase-js",
      "@tiptap/react",
      "@tiptap/starter-kit",
      "@livekit/components-react",
    ],
  },
};

export default nextConfig;
