import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { apiRequest, readJsonResponse, readOnlyApiRequest } from '../../../lib/server';

async function token() { return (await cookies()).get('twiggy_token')?.value; }

export async function GET() {
  try {
    const response = await readOnlyApiRequest('/api/profile', await token());
    return NextResponse.json(await readJsonResponse(response), { status: response.status });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? `Unable to reach the API service: ${error.message}` : 'Unable to reach the API service' }, { status: 502 });
  }
}

export async function PATCH(request: Request) {
  try {
    const response = await apiRequest('/api/profile', await token(), { method: 'PATCH', body: JSON.stringify(await request.json()) });
    return NextResponse.json(await readJsonResponse(response), { status: response.status });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? `Unable to reach the API service: ${error.message}` : 'Unable to reach the API service' }, { status: 502 });
  }
}
