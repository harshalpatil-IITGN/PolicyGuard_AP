// Centralized API configuration for local dev and production deployment
// In local dev: defaults to '/api' (proxied by Vite to http://localhost:8000)
// In production (Vercel): respects VITE_API_URL or VITE_API_BASE_URL, or defaults to '/api'
const rawBase = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || '/api';
export const API = rawBase.endsWith('/api')
  ? rawBase
  : rawBase.startsWith('http')
  ? `${rawBase.replace(/\/+$/, '')}/api`
  : rawBase;

