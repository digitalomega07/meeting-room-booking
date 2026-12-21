import { ensureSchema, getPool } from './db';
import { sendNewUserRegistrationEmails, sendUserApprovalEmail } from './mailer';
import type {
  AuthUserContext,
  UserApprovalRecord,
  UserApprovalStatus,
} from './types';

interface UserApprovalDbRow {
  clerk_user_id: string;
  email: string;
  full_name: string;
  status: UserApprovalStatus;
  decision_note: string | null;
  decided_by_user_id: string | null;
  decided_by_email: string | null;
  decided_at: string | null;
  created_at: string;
}

const USER_APPROVAL_SELECT_COLUMNS = `
  clerk_user_id,
  email,
  full_name,
  status,
  decision_note,
  decided_by_user_id,
  decided_by_email,
  TO_CHAR(decided_at, 'YYYY-MM-DD HH24:MI') AS decided_at,
  TO_CHAR(created_at, 'YYYY-MM-DD HH24:MI') AS created_at
`;

function sanitize(row: UserApprovalDbRow): UserApprovalRecord {
  return {
    userId: row.clerk_user_id,
    email: row.email,
    fullName: row.full_name,
    status: row.status,
    decisionNote: row.decision_note || '',
    decidedByEmail: row.decided_by_email || null,
    decidedAt: row.decided_at || null,
    createdAt: row.created_at || '',
  };
}

/** Creates the account record on first sign-in. Admins are approved automatically. */
export async function syncUserApproval(
  userCtx: Pick<AuthUserContext, 'userId' | 'email' | 'fullName' | 'isAdmin'>
): Promise<UserApprovalStatus> {
  await ensureSchema();

  const res = await getPool().query<{
    status: UserApprovalStatus;
    is_new_insert: boolean;
  }>(
    `INSERT INTO user_approvals (
       clerk_user_id, email, full_name, status,
       decided_by_user_id, decided_by_email, decision_note, decided_at
     )
     VALUES (
       $1::varchar, $2::varchar, $3::varchar,
       CASE WHEN $4::boolean THEN 'approved' ELSE 'pending' END,
       CASE WHEN $4::boolean THEN $1::varchar ELSE NULL::varchar END,
       CASE WHEN $4::boolean THEN $2::varchar ELSE NULL::varchar END,
       CASE WHEN $4::boolean THEN 'Auto-approved admin'::varchar ELSE NULL::varchar END,
       CASE WHEN $4::boolean THEN CURRENT_TIMESTAMP ELSE NULL::timestamp END
     )
     ON CONFLICT (clerk_user_id) DO UPDATE SET
       email = EXCLUDED.email,
       full_name = EXCLUDED.full_name,
       status = CASE
         WHEN user_approvals.status = 'approved' OR $4::boolean THEN 'approved'
         ELSE user_approvals.status
       END,
       decided_by_user_id = CASE
         WHEN $4::boolean AND user_approvals.status <> 'approved' THEN $1::varchar
         ELSE user_approvals.decided_by_user_id
       END,
       decided_by_email = CASE
         WHEN $4::boolean AND user_approvals.status <> 'approved' THEN $2::varchar
         ELSE user_approvals.decided_by_email
       END,
       decision_note = CASE
         WHEN $4::boolean AND user_approvals.status <> 'approved' THEN 'Auto-approved admin'::varchar
         ELSE user_approvals.decision_note
       END,
       decided_at = CASE
         WHEN $4::boolean AND user_approvals.status <> 'approved' THEN CURRENT_TIMESTAMP
         ELSE user_approvals.decided_at
       END,
       updated_at = CURRENT_TIMESTAMP
     RETURNING status, (xmax = 0) AS is_new_insert`,
    [userCtx.userId, userCtx.email, userCtx.fullName, userCtx.isAdmin]
  );

  const row = res.rows[0];
  const status = row?.status || (userCtx.isAdmin ? 'approved' : 'pending');

  if (row?.is_new_insert && status === 'pending' && !userCtx.isAdmin) {
    await sendNewUserRegistrationEmails({
      email: userCtx.email,
      fullName: userCtx.fullName,
    });
  }

  return status;
}

export async function listUserApprovals(): Promise<UserApprovalRecord[]> {
  await ensureSchema();
  const res = await getPool().query<UserApprovalDbRow>(
    `SELECT ${USER_APPROVAL_SELECT_COLUMNS}
     FROM user_approvals
     ORDER BY CASE status
                WHEN 'pending' THEN 0
                WHEN 'rejected' THEN 1
                ELSE 2
              END,
              created_at DESC
     LIMIT 100`
  );
  return res.rows.map(sanitize);
}

export async function decideUserApproval(
  targetUserId: string,
  decision: 'approve' | 'reject',
  note: string,
  adminCtx: AuthUserContext,
  fallbackBaseUrl = ''
): Promise<{ ok: boolean; message: string }> {
  await ensureSchema();
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');
    const found = await client.query<{
      status: UserApprovalStatus;
      email: string;
      full_name: string;
    }>(
      `SELECT status, email, full_name FROM user_approvals
       WHERE clerk_user_id = $1 FOR UPDATE`,
      [targetUserId]
    );
    const row = found.rows[0];
    if (!row) {
      await client.query('ROLLBACK');
      return { ok: false, message: 'User account record not found.' };
    }
    if (row.status !== 'pending') {
      await client.query('ROLLBACK');
      return { ok: false, message: 'This account has already been reviewed.' };
    }

    const nextStatus: UserApprovalStatus = decision === 'approve' ? 'approved' : 'rejected';
    await client.query(
      `UPDATE user_approvals
       SET status = $2,
           decision_note = $3,
           decided_by_user_id = $4,
           decided_by_email = $5,
           decided_at = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP
       WHERE clerk_user_id = $1`,
      [
        targetUserId,
        nextStatus,
        note.slice(0, 255),
        adminCtx.userId,
        adminCtx.email,
      ]
    );
    await client.query('COMMIT');

    const mailRes = await sendUserApprovalEmail({
      email: row.email,
      fullName: row.full_name,
      approvedByEmail: adminCtx.email,
      decision,
      note,
      fallbackBaseUrl,
    });
    const emailSuffix = mailRes.ok
      ? ' Email notification sent.'
      : ` Email notification failed: ${mailRes.message}`;

    return {
      ok: true,
      message:
        decision === 'approve'
          ? `${row.email} can now book meeting rooms.${emailSuffix}`
          : `${row.email} was not approved.${emailSuffix}`,
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
