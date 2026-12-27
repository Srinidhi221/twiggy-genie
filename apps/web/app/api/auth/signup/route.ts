import { NextResponse } from 'next/server';
import { apiRequest, readJsonResponse } from '../../../../lib/server';

export async function POST(request: Request) {
  try {
    const response = await apiRequest('/api/auth/signup', undefined, { method: 'POST', body: JSON.stringify(await request.json()) });
    const data = await readJsonResponse(response);
    if (!response.ok) return NextResponse.json(data, { status: response.status });
    if (typeof data.token !== 'string') return NextResponse.json({ error: 'Signup succeeded without a session token. Please try again.' }, { status: 502 });
    const result = NextResponse.json(data, { status: response.status });
    result.cookies.set('twiggy_token', data.token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/' });
    return result;
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? `Unable to reach the API service: ${error.message}` : 'Unable to reach the API service' }, { status: 502 });
  }
}
