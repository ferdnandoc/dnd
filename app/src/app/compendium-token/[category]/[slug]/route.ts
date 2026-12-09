import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { readCompendiumTokenFile } from '@/lib/compendium/compendiumTokenFile';

// Token art of compendium entries (spells, items, feats...), for people who are signed in and
// belong to at least one campaign. Same rules as /monster-token: the files live in
// app/private/compendium-tokens, so this route is the only way to them.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ category: string; slug: string }> },
) {
  const { category, slug } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse('Unauthorized', { status: 401 });

  const { data: membership, error } = await supabase.from('campaign_members').select('campaign_id').eq('user_id', user.id).limit(1);
  if (error) return new NextResponse('Unavailable', { status: 503 });
  if (!membership || membership.length === 0) return new NextResponse('Forbidden', { status: 403 });

  const file = await readCompendiumTokenFile(category, slug);
  if (!file) return new NextResponse('Not found', { status: 404 });
  return new NextResponse(new Uint8Array(file), {
    headers: {
      'Content-Type': 'image/webp',
      // Private cache only: a shared cache must never hand the art to someone who is not signed in.
      'Cache-Control': 'private, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
