'use client';

import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { useTranslations } from 'next-intl';
import { FiActivity, FiCopy, FiEdit2, FiPause, FiPlay, FiRefreshCw, FiRepeat, FiTrash2, FiX } from 'react-icons/fi';
import { tokenStatus, type TokenActivity, type TokenSummary } from '@/lib/api-permissions';
import { TokenForm } from './token-form';
import styles from './tokens.module.css';

export type TokenControls = { create: () => void };
type Panel = { kind: 'create' } | { kind: 'result'; secret: string } |
  { kind: 'delete' | 'rotate' | 'edit' | 'activity'; token: TokenSummary };
const states = ['all', 'active', 'paused', 'expired'] as const;
const endpoint = '/api/admin/tokens';

function Activity({ id, expire }: { id: string; expire: () => void }) {
  const t = useTranslations('admin.tokens');
  const [data, setData] = useState<TokenActivity | null>();
  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint + '?activity=' + encodeURIComponent(id), { signal: controller.signal })
      .then(async response => {
        if (response.status === 401) return expire();
        setData(response.ok ? await response.json() : null);
      }).catch(() => { if (!controller.signal.aborted) setData(null); });
    return () => controller.abort();
  }, [id, expire]);
  if (!data) return <p>{t(data === null ? 'failed' : 'working')}</p>;
  return <>
    <p className={styles.muted}>{t('logHelp')}</p>
    {!data.usage.length && !data.events.length && <p className={styles.empty}>{t('logEmpty')}</p>}
    {(['events', 'usage'] as const).map(key => data[key].length > 0 &&
      <section className={styles.log} key={key}>
        <h3>{t(key)}</h3>
        <ul>{data[key].map((item, i) => <li key={i}>
          <span className={styles.muted}>{'day' in item ? item.day : item.createdAt}</span>
          <span>{item.operation}</span>
          <span>{'calls' in item ? t('calls', { count: item.calls }) : item.target}</span>
          <strong className={item.status >= 400 ? styles.danger : ''}>{item.status}</strong>
        </li>)}</ul>
      </section>)}
  </>;
}

function TokenCard({ token, now, disabled, open, toggle }: {
  token: TokenSummary;
  now: number;
  disabled: boolean;
  open: (panel: Panel) => void;
  toggle: () => void;
}) {
  const t = useTranslations('admin.tokens');
  const status = tokenStatus(token, now);
  const toggleLabel = t(token.isActive ? 'pause' : 'resume');
  return <article className={styles.card}>
    <div className={styles.row}>
      <h3>{token.name}</h3>
      <code>{token.tokenPrefix}…</code>
      <span className={styles.badge} data-state={status}>{t(status)}</span>
      {token.isLegacy && <span className={styles.badge} data-state="legacy">{t('legacy')}</span>}
      <div className={styles.actions}>
        <button disabled={disabled} onClick={() => open({ kind: 'edit', token })}><FiEdit2 />{t('edit')}</button>
        <button disabled={disabled} onClick={() => open({ kind: 'activity', token })}><FiActivity />{t('activity')}</button>
        <button disabled={disabled} onClick={toggle} title={toggleLabel} aria-label={toggleLabel}>{token.isActive ? <FiPause /> : <FiPlay />}</button>
        <button disabled={disabled} onClick={() => open({ kind: 'rotate', token })} title={t('rotate')} aria-label={t('rotate')}><FiRepeat /></button>
        <button disabled={disabled} onClick={() => open({ kind: 'delete', token })} title={t('delete')} aria-label={t('delete')}><FiTrash2 /></button>
      </div>
    </div>
    <div className={styles.chips}>
      {token.scopes.map(scope => {
        const [group, action] = scope.split(':');
        return <span key={scope} className={styles.chip} title={scope} data-alert={action === 'delete' || action === 'publish'}>
          {t('groups.' + group)} · {t('grants.' + action)}
        </span>;
      })}
      {token.scopes.some(s => s.startsWith('posts:') && s !== 'posts:read') &&
        <span className={styles.badge}>{t(token.postRange === 'own' ? 'own' : 'rangeAll')}</span>}
    </div>
    <dl className={styles.stats}>
      <div><dt>{t('today')} · UTC</dt><dd>{token.today}</dd></div>
      <div><dt>{t('limit')}</dt><dd>{token.rateLimit}</dd></div>
      <div><dt>{t('lastUsed')} · UTC</dt><dd>{token.lastUsedAt ?? t('neverUsed')}</dd></div>
      <div><dt>{t('expires')} · UTC</dt><dd>{token.expiresAt ?? t('neverExpires')}</dd></div>
      <div><dt>{t('created')} · UTC</dt><dd>{token.createdAt}</dd></div>
    </dl>
  </article>;
}

export function TokensView({ ref, onSessionExpired, onNotify }: {
  ref: Ref<TokenControls>;
  onSessionExpired: () => void;
  onNotify: (text: string, error?: boolean) => void;
}) {
  const t = useTranslations('admin.tokens');
  const [tokens, setTokens] = useState<TokenSummary[]>();
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<typeof states[number]>('all');
  const [now, setNow] = useState(Date.now);
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const refresh = useCallback(async () => {
    try {
      const response = await fetch(endpoint);
      if (response.status === 401) return onSessionExpired();
      if (!response.ok) throw new Error();
      setTokens((await response.json()).tokens);
      setNow(Date.now());
      setFailed(false);
    } catch { setFailed(true); }
  }, [onSessionExpired]);
  useEffect(() => {
    const initial = window.setTimeout(refresh, 0);
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => { clearTimeout(initial); clearInterval(timer); };
  }, [refresh]);
  const open = (next: Panel | null) => {
    setError('');
    setCopied(false);
    setPanel(next);
  };
  useImperativeHandle(ref, () => ({ create: () => open({ kind: 'create' }) }));
  useEffect(() => {
    const element = dialog.current;
    if (!panel || !element) return;
    element.showModal();
    element.scrollTop = 0;
    return () => element.close();
  }, [panel]);

  async function change(method: string, values: Record<string, unknown>) {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(endpoint, {
        method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values),
      });
      if (response.status === 401) return onSessionExpired();
      if (!response.ok) throw new Error(response.status === 400 ? 'invalid' : 'failed');
      const result = await response.json();
      open(result.token ? { kind: 'result', secret: result.token } : null);
      if (method === 'POST') setFilter('all');
      if (!result.token) onNotify(t('updated'));
      await refresh();
    } catch (e) {
      const text = t(e instanceof Error && e.message === 'invalid' ? 'invalid' : 'failed');
      if (panel) setError(text);
      else onNotify(text, true);
    } finally { setBusy(false); }
  }
  const visible = (state: typeof filter) => tokens?.filter(token => state === 'all' || tokenStatus(token, now) === state) ?? [];
  const origin = typeof window === 'undefined' ? '' : window.location.origin;

  return <div className={styles.root}>
    <div className={styles.tabs}>
      {states.map(state => <button key={state} aria-pressed={filter === state} onClick={() => setFilter(state)}>
        {t(state)} <span>{visible(state).length}</span>
      </button>)}
      <button disabled={busy} aria-label={t('refresh')} title={t('refresh')} onClick={refresh}><FiRefreshCw /></button>
    </div>
    {failed ? <p role="alert" className={styles.empty}>{t('needDb')}</p> :
      !tokens || !visible(filter).length ? <p className={styles.empty}>{t(!tokens ? 'working' : tokens.length ? 'filterEmpty' : 'empty')}</p> :
      visible(filter).map(token => <TokenCard key={token.id} {...{ token, now, open }} disabled={busy}
        toggle={() => change('PATCH', { id: token.id, isActive: !token.isActive })} />)}
    <details className={styles.docs}>
      <summary>{t('docsTitle')}</summary>
      <p>{t('intro')}</p>
      <pre>{`curl -H "Authorization: Bearer $TYPOS_TOKEN" ${origin}/api/v1/me

curl -H "Authorization: Bearer $TYPOS_TOKEN" -H "Content-Type: text/markdown" --data-binary @post.md ${origin}/api/v1/posts`}</pre>
      <a href="/api/v1/openapi.json" target="_blank" rel="noreferrer">OpenAPI 3.1 ↗</a>
    </details>
    {panel && <dialog ref={dialog} className={styles.dialog} aria-labelledby="token-panel-title"
      onCancel={event => { event.preventDefault(); if (!busy) open(null); }}>
      <div className={styles.header}>
        <h2 id="token-panel-title">{t(panel.kind === 'create' || panel.kind === 'result' ? panel.kind + '.title' : panel.kind)}
          {'token' in panel && ' · ' + panel.token.name}</h2>
        <button disabled={busy} onClick={() => open(null)} aria-label={t('close')}><FiX size={16} /></button>
      </div>
      {error && <p role="alert" className={styles.danger}>{error}</p>}
      {(panel.kind === 'create' || panel.kind === 'edit') && <TokenForm token={'token' in panel ? panel.token : undefined}
        busy={busy} cancel={() => open(null)} submit={values => 'token' in panel
          ? change('PATCH', { id: panel.token.id, ...values }) : change('POST', values)} />}
      {panel.kind === 'activity' && <Activity id={panel.token.id} expire={onSessionExpired} />}
      {panel.kind === 'result' && <>
        <code className={styles.secret}>{panel.secret}</code>
        <p className="mt-3">{t('result.warning')}</p>
        <footer className={styles.footer}>
          <button onClick={async () => {
            try { await navigator.clipboard.writeText(panel.secret); setCopied(true); }
            catch { setError(t('copyFailed')); }
          }}><FiCopy />{t(copied ? 'result.copied' : 'result.copy')}</button>
          <button className={styles.primary} onClick={() => open(null)}>{t('result.done')}</button>
        </footer>
      </>}
      {(panel.kind === 'rotate' || panel.kind === 'delete') && <>
        <p>{t(panel.kind === 'delete' ? 'confirmDelete' : 'confirmRotate')}</p>
        <footer className={styles.footer}>
          <button disabled={busy} onClick={() => open(null)}>{t('create.cancel')}</button>
          <button disabled={busy} className={styles.danger} onClick={() => panel.kind === 'delete'
            ? change('DELETE', { id: panel.token.id }) : change('PATCH', { id: panel.token.id, rotate: true })}>{t(panel.kind)}</button>
        </footer>
      </>}
    </dialog>}
  </div>;
}
