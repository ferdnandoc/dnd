'use client';

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

export type OpenRequest = { kind: string; slug: string; n: number };
type Sender = (body: string) => Promise<{ error: string | null }>;

type Bridge = {
  /** The latest request to show an entry in the map's compendium panel. */
  request: OpenRequest | null;
  /** Asks the panel to show an entry (chat links call this). */
  open: (kind: string, slug: string) => void;
  /** The chat panel registers how a plain message is sent; returns the cleanup. */
  registerSender: (send: Sender) => () => void;
  /** Sends a public chat message through the chat panel. */
  sendToChat: Sender;
};

const Ctx = createContext<Bridge | null>(null);

/**
 * Joins the map page's chat and compendium panel, which are siblings: the chat
 * holds the only live chat connection, and the panel holds the entry on show.
 */
export function CompendiumBridgeProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<OpenRequest | null>(null);
  const senderRef = useRef<Sender | null>(null);
  const counter = useRef(0);

  const open = useCallback((kind: string, slug: string) => {
    counter.current += 1;
    setRequest({ kind, slug, n: counter.current });
  }, []);
  const registerSender = useCallback((send: Sender) => {
    senderRef.current = send;
    return () => {
      if (senderRef.current === send) senderRef.current = null;
    };
  }, []);
  const sendToChat = useCallback<Sender>(async (body) => {
    const send = senderRef.current;
    return send ? send(body) : { error: 'The chat is not available.' };
  }, []);

  const value = useMemo(() => ({ request, open, registerSender, sendToChat }), [request, open, registerSender, sendToChat]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Null outside the map page (the chat then shows entry links as plain text). */
export function useCompendiumBridge(): Bridge | null {
  return useContext(Ctx);
}
