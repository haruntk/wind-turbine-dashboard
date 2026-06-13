import { useEffect, useRef, useState } from 'react';
import { Activity, Pencil, Trash2 } from 'lucide-react';
import { ApiError, NetworkError } from '@/shared/api/problem';
import { type User } from '@/shared/api/schemas';
import { useSession } from '@/shared/auth/session';
import { formatInstant, formatRelative } from '@/shared/lib/time';
import { useDocumentTitle } from '@/shared/lib/useDocumentTitle';
import { Button } from '@/shared/ui/Button';
import { Panel } from '@/shared/ui/Panel';
import { TextField } from '@/shared/ui/TextField';
import { EmptyState, ErrorState, SkeletonRows } from '@/shared/ui/states';
import {
  useApiHealth,
  useDeleteUser,
  useUpdateUser,
  useUsers,
  type UpdateUserPayload,
} from './queries';

/**
 * Role ids follow the backend seeder's insert order (admin, operator, viewer).
 * There is no /api/roles endpoint to read them from, so this mapping is the
 * documented assumption; a failed update surfaces the API's message directly.
 */
const ROLE_OPTIONS = [
  { id: 1, name: 'admin' },
  { id: 2, name: 'operator' },
  { id: 3, name: 'viewer' },
];

export function UsersPage() {
  useDocumentTitle('Access control');
  const users = useUsers();
  const health = useApiHealth();
  const me = useSession((s) => s.session);
  const [editing, setEditing] = useState<User | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState<User | null>(null);

  return (
    <div className="page">
      <div className="page__toolbar">
        <div>
          <h1 className="page__title">Access control</h1>
          <p className="page__subtitle">Accounts, roles and service status.</p>
        </div>
        <HealthChip
          isPending={health.isPending}
          status={health.data?.status}
          error={health.error}
        />
      </div>

      <Panel flush>
        {users.isPending ? (
          <div style={{ padding: 16 }}>
            <SkeletonRows rows={5} />
          </div>
        ) : users.isError ? (
          <ErrorState error={users.error} onRetry={() => void users.refetch()} />
        ) : users.data.length === 0 ? (
          <EmptyState title="No accounts" hint="Registered users appear here." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">User</th>
                  <th scope="col">Email</th>
                  <th scope="col">Role</th>
                  <th scope="col">Status</th>
                  <th scope="col">Created</th>
                  <th scope="col">Last login</th>
                  <th scope="col">
                    <span className="visually-hidden">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {users.data.map((user) => (
                  <tr key={user.userId}>
                    <td>
                      <span className="mono">{user.username}</span>
                      {me?.username === user.username && (
                        <span className="microlabel" style={{ marginLeft: 8 }}>
                          you
                        </span>
                      )}
                    </td>
                    <td className="mono">{user.email}</td>
                    <td>
                      <span
                        className="sev"
                        style={{ color: 'var(--text-dim)', borderColor: 'var(--border-strong)' }}
                      >
                        {user.roleName.toUpperCase()}
                      </span>
                    </td>
                    <td>{user.active ? 'Active' : 'Disabled'}</td>
                    <td className="mono" title={formatInstant(user.createdAt)}>
                      {formatRelative(user.createdAt)}
                    </td>
                    <td
                      className="mono"
                      title={user.lastLogin ? formatInstant(user.lastLogin) : ''}
                    >
                      {user.lastLogin ? formatRelative(user.lastLogin) : 'never'}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                        <Button
                          size="sm"
                          onClick={() => setEditing(user)}
                          aria-label={`Edit ${user.username}`}
                        >
                          <Pencil size={12} aria-hidden="true" /> Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => setConfirmingDelete(user)}
                          aria-label={`Delete ${user.username}`}
                          disabled={me?.username === user.username}
                        >
                          <Trash2 size={12} aria-hidden="true" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {editing && <EditUserDialog user={editing} onClose={() => setEditing(null)} />}
      {confirmingDelete && (
        <DeleteUserDialog user={confirmingDelete} onClose={() => setConfirmingDelete(null)} />
      )}
    </div>
  );
}

/**
 * Live /actuator/health probe. Locally the backend serves actuator on the
 * separate management port (8081), so the main port answers with an error —
 * shown as N/A rather than pretending the API is down (the deployed service
 * merges actuator onto the public port and reports UP/DOWN normally).
 */
function HealthChip({
  isPending,
  status,
  error,
}: {
  isPending: boolean;
  status: string | undefined;
  error: unknown;
}) {
  let label = '…';
  let tone = 'sev--ok';
  let hint = 'Live /actuator/health probe';
  if (!isPending) {
    if (status === 'UP') {
      label = 'UP';
    } else if (error instanceof NetworkError) {
      label = 'DOWN';
      tone = 'sev--HIGH';
      hint = 'The API did not respond to the health probe.';
    } else if (error) {
      label = 'N/A';
      tone = 'sev--MEDIUM';
      hint =
        'Health endpoint not exposed on this port (local backends serve actuator on the management port 8081).';
    } else {
      label = status ?? 'UNKNOWN';
      tone = 'sev--MEDIUM';
    }
  }
  return (
    <span className={`sev ${tone}`} title={hint}>
      <Activity size={11} aria-hidden="true" />
      API {label}
    </span>
  );
}

function useDialog(onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    const handleCancel = () => onClose();
    dialog.addEventListener('close', handleCancel);
    return () => dialog.removeEventListener('close', handleCancel);
  }, [onClose]);
  return ref;
}

function EditUserDialog({ user, onClose }: { user: User; onClose: () => void }) {
  const ref = useDialog(onClose);
  const update = useUpdateUser();
  const [username, setUsername] = useState(user.username);
  const [email, setEmail] = useState(user.email);
  const [active, setActive] = useState(user.active);
  const [roleId, setRoleId] = useState(
    ROLE_OPTIONS.find((r) => r.name === user.roleName.toLowerCase())?.id ?? 3,
  );
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const payload: UpdateUserPayload = {};
    if (username !== user.username) payload.username = username;
    if (email !== user.email) payload.email = email;
    if (active !== user.active) payload.active = active;
    const currentRoleId = ROLE_OPTIONS.find((r) => r.name === user.roleName.toLowerCase())?.id;
    if (roleId !== currentRoleId) payload.roleId = roleId;

    if (Object.keys(payload).length === 0) {
      onClose();
      return;
    }
    try {
      await update.mutateAsync({ userId: user.userId, payload });
      onClose();
    } catch (e) {
      setError(e instanceof ApiError ? e.detail : 'Update failed.');
    }
  }

  return (
    <dialog ref={ref} className="dialog" aria-label={`Edit ${user.username}`}>
      <form onSubmit={onSubmit}>
        <div className="dialog__header">
          <h2 style={{ fontSize: '1rem' }}>
            Edit <span className="mono">{user.username}</span>
          </h2>
        </div>
        <div className="dialog__body">
          <TextField
            label="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            minLength={3}
            maxLength={50}
          />
          <TextField
            label="Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <div className="field">
            <label className="field__label" htmlFor={`role-${user.userId}`}>
              Role
            </label>
            <select
              id={`role-${user.userId}`}
              className="field__input"
              value={roleId}
              onChange={(e) => setRoleId(Number(e.target.value))}
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
          <label
            style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.875rem' }}
            htmlFor={`active-${user.userId}`}
          >
            <input
              id={`active-${user.userId}`}
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
            />
            Account active
          </label>
          {error && (
            <p className="banner banner--danger" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="dialog__footer">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={update.isPending}>
            {update.isPending ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

function DeleteUserDialog({ user, onClose }: { user: User; onClose: () => void }) {
  const ref = useDialog(onClose);
  const remove = useDeleteUser();
  const [error, setError] = useState<string | null>(null);

  async function onConfirm() {
    setError(null);
    try {
      await remove.mutateAsync(user.userId);
      onClose();
    } catch (e) {
      setError(e instanceof ApiError ? e.detail : 'Delete failed.');
    }
  }

  return (
    <dialog ref={ref} className="dialog" aria-label={`Delete ${user.username}`}>
      <div className="dialog__header">
        <h2 style={{ fontSize: '1rem' }}>Delete account</h2>
      </div>
      <div className="dialog__body">
        <p style={{ fontSize: '0.875rem' }}>
          Permanently delete <strong className="mono">{user.username}</strong> ({user.email})? This
          cannot be undone.
        </p>
        {error && (
          <p className="banner banner--danger" role="alert">
            {error}
          </p>
        )}
      </div>
      <div className="dialog__footer">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="danger" onClick={onConfirm} disabled={remove.isPending}>
          {remove.isPending ? 'Deleting…' : 'Delete'}
        </Button>
      </div>
    </dialog>
  );
}
