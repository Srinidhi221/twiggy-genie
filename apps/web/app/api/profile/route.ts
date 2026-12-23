import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { apiRequest } from '../../../lib/server';

async function token() { return (await cookies()).get('twiggy_token')?.value; }

export async function GET() {
  const response = await apiRequest('/api/profile', await token());
  return NextResponse.json(await response.json(), { status: response.status });
}

export async function PATCH(request: Request) {
  const response = await apiRequest('/api/profile', await token(), { method: 'PATCH', body: JSON.stringify(await request.json()) });
  return NextResponse.json(await response.json(), { status: response.status });
}
