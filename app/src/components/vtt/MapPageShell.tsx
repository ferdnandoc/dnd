'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ChatPanel } from '@/components/chat/ChatPanel';
import { CompendiumBridgeProvider } from '@/components/compendium/CompendiumBridge';
import { EncounterBridgeProvider } from '@/components/vtt/combat/EncounterBridge';
import { DiceHeaderControl } from '@/components/dice/DiceControl';
import { SafetyHeaderControl } from '@/components/safety/SafetyControl';
import { SoundtrackHeaderControl } from '@/components/soundtrack/SoundtrackControl';
import type { ChatMember } from '@/lib/chat';

/**
 * Full-screen frame of the map page. From lg up it is exactly one window tall
 * (no page scroll, the map takes whatever is left); below lg it is a normal
 * scrolling column. When the table log is docked on the right (xl+ and open; below xl it is an overlay drawer)
 * the frame leaves room for it, otherwise it reclaims the width.
 */
export function MapPageShell({
  campaignId,
  userId,
  isDm,
  members,
  title,
  children,
}: {
  campaignId: string;
  userId: string;
  isDm: boolean;
  members: ChatMember[];
  title: string;
  children: ReactNode;
}) {
  // Matches the chat's own default (open at xl+) so the first paint has room for it.
  const [docked, setDocked] = useState(true);
  return (
    <CompendiumBridgeProvider>
    <EncounterBridgeProvider>
    <main
      className={`flex min-h-dvh min-w-0 flex-col gap-2 p-3 max-lg:pb-20 lg:h-dvh lg:overflow-hidden ${docked ? 'xl:mr-80' : ''}`}
    >
      <header className={`flex shrink-0 items-baseline gap-3 max-sm:flex-wrap ${docked ? '' : 'xl:pr-28'}`}>
        <Link
          href={`/campaigns/${campaignId}`}
          className="inline-flex min-h-10 items-center text-aux text-mist hover:text-bone"
        >
          ← Campaign
        </Link>
        <h1 className="min-w-0 truncate text-lg font-semibold">{title}</h1>
        <div className="relative ml-auto flex shrink-0 gap-2">
          <SafetyHeaderControl />
          <SoundtrackHeaderControl />
          <DiceHeaderControl />
        </div>
      </header>
      {children}
      <ChatPanel campaignId={campaignId} userId={userId} isDm={isDm} members={members} onDockChange={setDocked} />
    </main>
    </EncounterBridgeProvider>
    </CompendiumBridgeProvider>
  );
}
