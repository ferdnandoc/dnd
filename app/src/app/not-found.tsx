import Link from 'next/link';

/** Root 404: a campaign, map or character that does not exist, or that you cannot see. */
export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl space-y-4 p-8">
      <h1 className="text-section">Not found</h1>
      <p className="text-aux">This page does not exist, or you do not have access to it.</p>
      <Link href="/" className="underline">
        Back to the start
      </Link>
    </main>
  );
}
