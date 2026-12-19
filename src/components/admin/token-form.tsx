'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  defaultRateLimit, maxExpiryDays, maxNameLength, maxRateLimit, permissionGroups, presets,
  type Grants, type Scope, type TokenInfo,
} from '@/lib/api-permissions';
import styles from './tokens.module.css';

const expiryOptions = { '7d': 7, '30d': 30, '90d': 90, '1y': 365, never: 0 };

export function TokenForm({ token, busy, submit, cancel }: {
  token?: TokenInfo;
  busy: boolean;
  submit: (values: Record<string, unknown>) => void;
  cancel: () => void;
}) {
  const t = useTranslations('admin.tokens');
  const [preset, setPreset] = useState(token ? 'custom' : 'writer');
  const [grants, setGrants] = useState<Grants>(token ? { scopes: token.scopes, postRange: token.postRange } : presets.writer);
  const [expiry, setExpiry] = useState(token ? 'keep' : '90d');
  const { scopes, postRange } = grants;
  const customize = (next: Partial<Grants>) => {
    setGrants({ ...grants, ...next });
    setPreset('custom');
  };
  return (
    <form onSubmit={event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const expiresInDays = expiry === 'custom' ? Number(form.get('days')) : expiryOptions[expiry as keyof typeof expiryOptions];
      submit({ name: form.get('name'), expiresInDays, rateLimit: Number(form.get('rate')), ...grants });
    }}>
      <div className={styles.formGrid}>
        <label>{t('name')}
          <input required name="name" defaultValue={token?.name} maxLength={maxNameLength} placeholder={t('namePlaceholder')} />
        </label>
        <label>{t('expiry.label')}
          <select value={expiry} onChange={e => setExpiry(e.target.value)}>
            {token && <option value="keep">{t('unchanged')}</option>}
            {Object.keys(expiryOptions).map(key => <option key={key} value={key}>{t('expiry.' + key)}</option>)}
            <option value="custom">{t('custom')}</option>
          </select>
        </label>
        {expiry === 'custom' && <label>{t('days')}<input type="number" name="days" required min={1} max={maxExpiryDays} /></label>}
        <label>{t('preset')}
          <select value={preset} onChange={e => {
            const value = e.target.value;
            setPreset(value);
            if (value !== 'custom') setGrants(presets[value]);
          }}>
            {Object.keys(presets).map(key => <option key={key} value={key}>{t('presets.' + key)}</option>)}
            <option value="custom">{t('custom')}</option>
          </select>
        </label>
        <label>{t('limit')}
          <input type="number" name="rate" min={1} max={maxRateLimit} required defaultValue={token?.rateLimit ?? defaultRateLimit} />
        </label>
      </div>
      <div className={styles.matrix}>
        {Object.entries(permissionGroups).map(([resource, actions]) => (
          <fieldset key={resource} className={styles.resource}>
            <legend>{t('groups.' + resource)}</legend>
            <div>{actions.map(action => {
              const scope = `${resource}:${action}` as Scope;
              return <label title={scope} key={scope}>
                <input type="checkbox" value={scope} checked={scopes.includes(scope)}
                  onChange={e => customize({ scopes: e.target.checked ? [...scopes, scope] : scopes.filter(s => s !== scope) })} />
                {t('grants.' + action)}
              </label>;
            })}</div>
          </fieldset>
        ))}
      </div>
      {scopes.some(scope => scope.startsWith('posts:') && scope !== 'posts:read') &&
        <div className={styles.range}>
          <label>{t('range')}
            <select value={postRange} onChange={e => customize({ postRange: e.target.value === 'all' ? 'all' : 'own' })}>
              <option value="own">{t('own')}</option>
              <option value="all">{t('rangeAll')}</option>
            </select>
          </label>
          <p>{t(scopes.includes('posts:publish') ? 'publicPolicy' : 'policy')}</p>
        </div>}
      <footer className={styles.footer}>
        <span>{t('grantCount', { count: scopes.length })}</span>
        <button type="button" disabled={busy} onClick={cancel}>{t('create.cancel')}</button>
        <button className={styles.primary} type="submit" disabled={busy || !scopes.length}>
          {t(busy ? 'working' : token ? 'save' : 'create.submit')}
        </button>
      </footer>
    </form>
  );
}
