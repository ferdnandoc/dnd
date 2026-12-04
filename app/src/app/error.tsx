'use client';

import { Button } from '@/components/ui/Button';

/** Root error boundary: a failed query shows a message and a retry instead of a blank page. */
export default function ErrorPage({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className="mx-auto max-w-xl space-y-4 p-8">
      <h1 className="text-section">Something went wrong</h1>
      <p className="text-aux">The page could not load. Try again, and if it keeps failing, tell your game master.</p>
      <Button onClick={() => retry()}>Try again</Button>
    </main>
  );
}
