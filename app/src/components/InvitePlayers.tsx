'use client';

import Link from 'next/link';
import { CopyButton } from '@/components/ui/CopyButton';
import { buildInviteMessage } from '@/lib/campaignForms';

/** Game master only: the two steps to get a friend into the campaign. */
export function InvitePlayers({
  campaignId,
  campaignName,
  isAdmin,
}: {
  campaignId: string;
  campaignName: string;
  isAdmin: boolean;
}) {
  return (
    <section aria-labelledby="invite-heading" className="mb-8 rounded-md border border-line bg-slate p-5">
      <h2 id="invite-heading" className="mb-3 text-section">
        Invite players
      </h2>
      <ol className="space-y-5 text-body">
        <li className="flex gap-3">
          <span className="num w-5 shrink-0 text-mist">1.</span>
          <div className="min-w-0">
            <p>
              Add their Google email on the{' '}
              {isAdmin ? (
                <Link href="/admin/invites" className="font-semibold text-teal underline underline-offset-2 hover:text-teal-hover">
                  Invites page
                </Link>
              ) : (
                'Invites page'
              )}
            </p>
            {!isAdmin && <p className="mt-1 text-aux text-mist">Only the site owner can open it.</p>}
          </div>
        </li>
        <li className="flex gap-3">
          <span className="num w-5 shrink-0 text-mist">2.</span>
          <div className="min-w-0 flex-1">
            <p>Send them this code</p>
            <code
              data-testid="invite-code"
              className="mt-2 block break-all rounded-md border border-line bg-ink px-3 py-2 font-mono text-aux text-bone"
            >
              {campaignId}
            </code>
            <div className="mt-3 flex flex-wrap items-start gap-3">
              <CopyButton text={campaignId} label="Copy invite code" variant="primary" />
              <CopyButton
                label="Copy invite message"
                getText={() =>
                  buildInviteMessage({ campaignName, siteUrl: window.location.origin, code: campaignId })
                }
              />
            </div>
          </div>
        </li>
      </ol>
    </section>
  );
}
