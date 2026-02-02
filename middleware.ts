import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Simple in-memory rate limiting for demonstration
// In production, use Redis for distributed rate limiting
const ipRateLimit = new Map<string, { count: number, start: number }>();
const RATE_LIMIT_WINDOW = 60 * 1000; // 1 minute
const MAX_REQUESTS = 30; // 30 requests per minute

export function middleware(request: NextRequest) {
    const url = request.nextUrl.pathname;
    const response = NextResponse.next();

    // 1. API Versioning Check
    if (url.startsWith('/api/') && !url.startsWith('/api/v1/')) {
        // Log deprecated access or redirect to latest
        console.log(`[Gateway] Deprecated API access: ${url}`);
    }

    const ip = request.ip || request.headers.get('x-forwarded-for') || 'anonymous';
    const now = Date.now();

    // 1. Basic Rate Limiting
    const rateLimitData = ipRateLimit.get(ip);
    if (rateLimitData) {
        if (now - rateLimitData.start > RATE_LIMIT_WINDOW) {
            ipRateLimit.set(ip, { count: 1, start: now });
        } else {
            if (rateLimitData.count >= MAX_REQUESTS) {
                return new NextResponse(
                    JSON.stringify({ error: 'Too many requests' }),
                    { status: 429, headers: { 'Content-Type': 'application/json' } }
                );
            }
            rateLimitData.count++;
        }
    } else {
        ipRateLimit.set(ip, { count: 1, start: now });
    }

    // 2. Security Headers
    response.headers.set('X-XSS-Protection', '1; mode=block');
    response.headers.set('X-Frame-Options', 'DENY');
    response.headers.set('X-Content-Type-Options', 'nosniff');
    response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    response.headers.set('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob: *; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline' fonts.googleapis.com; font-src 'self' fonts.gstatic.com; connect-src 'self' *;");

    // 3. Correlation ID for Tracing
    const requestId = request.headers.get('x-request-id') || `req-${now}-${Math.random().toString(36).substring(7)}`;
    response.headers.set('x-request-id', requestId);

    return response;
}

export const config = {
    matcher: '/api/:path*',
};
