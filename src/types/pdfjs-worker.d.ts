// pdf.js ships no per-file type declarations for its worker bundles (the
// package exposes only the root `types` entry), and the server-side worker
// pin (src/lib/pdfjsWorkerPin.ts) imports those bundles as static literals
// so the deployment tracer can follow them. Declare them explicitly.
declare module "pdfjs-dist/legacy/build/pdf.worker.mjs";
declare module "pdfjs-dist/build/pdf.worker.mjs";
