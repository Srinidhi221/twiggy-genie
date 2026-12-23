import { NextResponse } from 'next/server';
import { apiRequest } from '../../../../lib/server';

export async function POST(request: Request) {
  const response = await apiRequest('/api/auth/signup', undefined, { method: 'POST', body: JSON.stringify(await request.json()) });
  const data = await response.json();
  if (!response.ok) return NextResponse.json(data, { status: response.status });
  const result = NextResponse.json(data, { status: response.status });
  result.cookies.set('twiggy_token', data.token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/' });
  return result;
}
