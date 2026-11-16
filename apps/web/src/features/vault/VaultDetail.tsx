import { useState, type MouseEvent } from 'react';
import { isValidTotp, type VaultItem } from '@cache/core';
import { Icon } from '../../ui/Icon';
import { FieldRow } from './FieldRow';
import { OneTimeRow } from './OneTimeRow';
import { PaneBack } from './PaneBack';
import type { VaultActions } from './useVaultActions';
import { badgeLetter, changedLabel, openableUrl } from './vaultText';

/** Dots that say "a password" without saying how long it is. */
const MASK = '••••••••••••••••';

interface Props {
  item: VaultItem;
  /** The one line under the fields, when this login's password is reused or weak. */
  warn: string | null;
  actions: VaultActions;
  onMore: (e: MouseEvent<HTMLButtonElement>) => void;
  /** The dice: opens the generator from the button. */
  onGenerate: (e: MouseEvent<HTMLButtonElement>) => void;
  /** Phone: back to the list. */
  onBack: () => void;
}

/**
 * Keyed by the login, so the password is hidden again whenever the selection changes; the whole
 * screen goes away when secrets lock, which hides it too.
 */
export function VaultDetail({ item, warn, actions, onMore, onGenerate, onBack }: Props) {
  const [shown, setShown] = useState(false);
  const web = openableUrl(item.url) !== null;
  return (
    <div>
      <div className="detail-head">
        <PaneBack onClick={onBack} />
        <span className="mono-badge">{badgeLetter(item.title)}</span>
        <div className="grow">
          <h1 className="page-title" tabIndex={-1}>
            {item.title}
          </h1>
          <p className="page-meta">{changedLabel(item.updatedAt)}</p>
        </div>
        <button className="icon-btn" type="button" title="More" onClick={onMore}>
          <Icon name="more" />
        </button>
      </div>
      <div className="fields" data-ctx="login" data-id={item.id}>
        <FieldRow
          label="Username"
          acts={
            item.username && (
              <button
                className="icon-btn sm"
                type="button"
                title="Copy"
                onClick={() => actions.copyUsername(item.id)}
              >
                <Icon name="copy" />
              </button>
            )
          }
        >
          <span className="v">{item.username}</span>
        </FieldRow>
        <FieldRow
          label="Password"
          acts={
            <>
              <button
                className="icon-btn sm"
                type="button"
                title="Generate a new one"
                aria-haspopup="dialog"
                data-vault-pop=""
                onClick={onGenerate}
              >
                <Icon name="dice" />
              </button>
              {item.password && (
                <>
                  <button
                    className="icon-btn sm"
                    type="button"
                    title={shown ? 'Hide' : 'Show'}
                    onClick={() => setShown((s) => !s)}
                  >
                    <Icon name={shown ? 'eye-off' : 'eye'} />
                  </button>
                  <button
                    className="icon-btn sm"
                    type="button"
                    title="Copy"
                    onClick={() => actions.copyPassword(item.id)}
                  >
                    <Icon name="copy" />
                  </button>
                </>
              )}
            </>
          }
        >
          {item.password && shown ? (
            <span className="v mono" data-secret="">
              {item.password}
            </span>
          ) : (
            <span className="v mono masked">{item.password && MASK}</span>
          )}
        </FieldRow>
        {isValidTotp(item.totp) && (
          <OneTimeRow totp={item.totp} onCopy={() => actions.copyCode(item.id)} />
        )}
        {item.url && (
          <FieldRow
            label="Website"
            acts={
              web && (
                <button
                  className="icon-btn sm"
                  type="button"
                  title="Open"
                  onClick={() => actions.openSite(item.id)}
                >
                  <Icon name="globe" />
                </button>
              )
            }
          >
            <span className="v">{item.url}</span>
          </FieldRow>
        )}
        {item.notes && (
          <FieldRow label="Notes">
            <span className="v dim notes" data-secret="">
              {item.notes}
            </span>
          </FieldRow>
        )}
      </div>
      {warn && (
        <p className="warn-line">
          <Icon name="warn" />
          {warn}{' '}
          <button type="button" aria-haspopup="dialog" data-vault-pop="" onClick={onGenerate}>
            Generate a new one
          </button>
        </p>
      )}
    </div>
  );
}
