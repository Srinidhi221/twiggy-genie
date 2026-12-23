import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { callMcpTool } from '../../../lib/server';

export async function GET() {
  const token = (await cookies()).get('twiggy_token')?.value;
  if (!token) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  try { return NextResponse.json(await callMcpTool(token, 'view_cart')); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to load cart' }, { status: 502 }); }
}
