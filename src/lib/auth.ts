import { auth, currentUser } from '@clerk/nextjs/server';
import { getConfig } from './config';
import { syncUserApproval } from './userApprovalService';
import type { AuthUserContext } from './types';

export async function getAuthContext(): Promise<AuthUserContext | null> {
  const { userId } = await auth();
  if (!userId) return null;

  const user = await currentUser();
  if (!user) return null;

  const cfg = getConfig();
  const emails = user.emailAddresses.map((e) => e.emailAddress.trim().toLowerCase());
  const primaryEmail = (
    user.primaryEmailAddress?.emailAddress?.trim() ||
    user.emailAddresses[0]?.emailAddress?.trim() ||
    ''
  ).toLowerCase();

  const fullName =
    [user.firstName, user.lastName].filter(Boolean).join(' ').trim() ||
    user.username ||
    primaryEmail ||
    'Team Member';

  const hasAdminMetadata =
    typeof user.publicMetadata?.role === 'string' &&
    user.publicMetadata.role.toLowerCase() === 'admin';
  const hasAdminEmail = emails.some((em) => cfg.adminEmails.includes(em));
  const isAdmin = hasAdminMetadata || hasAdminEmail;
  const approvalStatus = await syncUserApproval({
    userId,
    email: primaryEmail,
    fullName,
    isAdmin,
  });

  return {
    userId,
    email: primaryEmail,
    fullName,
    isAdmin,
    approvalStatus,
  };
}
