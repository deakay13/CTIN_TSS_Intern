import * as React from 'react';
import { useState, useRef } from 'react';
import { Icon } from '@fluentui/react/lib/Icon';
import { Callout, DirectionalHint } from '@fluentui/react';

import type { IUserInfo } from '../../models';
import styles from '../styles/FormControls.module.scss';

export interface IMembersPickerProps {
  label?: string;
  members: IUserInfo[];
  ensureUser?: (input: string) => Promise<IUserInfo | undefined>;
  suggestions?: IUserInfo[];
  onSearch?: (keyword: string) => void;
  onChange?: (members: IUserInfo[]) => void;
  className?: string;
  isLoading?: boolean;
  disabled?: boolean;
  placeholder?: string;
  badgeVariant?: 'primary' | 'backup';
}

const MembersPicker: React.FC<IMembersPickerProps> = ({
  label = 'Thành viên tham dự',
  members,
  ensureUser,
  suggestions = [],
  onSearch,
  onChange,
  className,
  isLoading = false,
  disabled = false,
  placeholder = 'Nhập email hoặc tên đăng nhập và nhấn Enter',
  badgeVariant = 'primary',
}) => {
  const [inputValue, setInputValue] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [isEnsuring, setIsEnsuring] = useState<boolean>(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState<boolean>(false);

  const filteredSuggestions = suggestions
    .filter((user) => !members.some((member) => member.id === user.id || (member.loginName && user.loginName && normalizeIdentifier(member.loginName) === normalizeIdentifier(user.loginName))))
    .filter((user) => {
      if (!inputValue.trim()) {
        return true;
      }
      const keyword = inputValue.trim().toLowerCase();
      return (
        (user.title && user.title.toLowerCase().includes(keyword)) ||
        (user.email && user.email.toLowerCase().includes(keyword)) ||
        (user.loginName && user.loginName.toLowerCase().includes(keyword))
      );
    })
    .slice(0, 10);

  const handleAddMember = async () => {
    if (disabled) return;
    const value = inputValue.trim();
    if (!value) {
      setError('Vui lòng nhập email hoặc tên đăng nhập.');
      return;
    }

    if (members.some((member) => member.loginName && normalizeIdentifier(member.loginName) === normalizeIdentifier(value))) {
      setInputValue('');
      setError('Người dùng đã được thêm.');
      return;
    }

    setIsEnsuring(true);
    setError('');

    try {
      let ensuredUser: IUserInfo | undefined;
      if (ensureUser) {
        ensuredUser = await ensureUser(value);
      }

      if (!ensuredUser || ensuredUser.id === undefined || ensuredUser.id === null || ensuredUser.id === '') {
        setError('Không tìm thấy người dùng tương ứng.');
        return;
      }

      if (members.some((member) => member.id === ensuredUser.id)) {
        setError('Người dùng đã được thêm.');
        return;
      }

      onChange?.([
        ...members,
        {
          id: ensuredUser.id,
          title: ensuredUser.title ?? value,
          email: ensuredUser.email,
          loginName: ensuredUser.loginName ?? value
        }
      ]);
      setInputValue('');
      onSearch?.('');
      setIsDropdownOpen(false);
    } catch (err) {
      setError('Không thể xác nhận người dùng. Vui lòng thử lại.');
    } finally {
      setIsEnsuring(false);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      void handleAddMember();
    }
  };

  const handleSelectSuggestion = async (user: IUserInfo) => {
    if (disabled) return;
    setIsEnsuring(true);
    setError('');

    try {
      let ensuredUser = user;
      if (ensureUser) {
        ensuredUser = await ensureUser(user.loginName ?? user.email ?? user.title ?? '') ?? user;
      }

      if (ensuredUser.id === undefined || ensuredUser.id === null || ensuredUser.id === '') {
        setError('Không thể xác nhận người dùng.');
        return;
      }

      const duplicate = members.some((member) => member.id === ensuredUser.id);
      if (duplicate) {
        setError('Người dùng đã được thêm.');
        return;
      }

      onChange?.([
        ...members,
        {
          id: ensuredUser.id,
          title: ensuredUser.title ?? user.title ?? ensuredUser.loginName,
          email: ensuredUser.email ?? user.email,
          loginName: ensuredUser.loginName ?? user.loginName
        }
      ]);
      setInputValue('');
      onSearch?.('');
      setIsDropdownOpen(false);
    } catch (error) {
      setError('Không thể xác nhận người dùng. Vui lòng thử lại.');
    } finally {
      setIsEnsuring(false);
    }
  };

  const handleRemoveMember = (index: number) => {
    if (disabled) return;
    const nextMembers = [...members];
    nextMembers.splice(index, 1);
    onChange?.(nextMembers);
  };

  const inputRef = useRef<HTMLInputElement>(null);

  const wrapperClassName = [styles.fieldGroup, styles.fieldGroupFull, className].filter(Boolean).join(' ');
  const inputClassName = [styles.inputControl, error ? styles.inputControlError : ''].filter(Boolean).join(' ');

  return (
    <div className={wrapperClassName}>
      {label && <label className={styles.fieldLabel}>{label}</label>}
      {!disabled && (
        <div className={styles.memberPickerInputRow}>
          <div className={styles.memberInputWrapper}>
            <input
              ref={inputRef}
              className={inputClassName}
              placeholder={placeholder}
              value={inputValue}
              onChange={(event) => {
                setInputValue(event.target.value);
                setError('');
                onSearch?.(event.target.value);
                setIsDropdownOpen(true);
              }}
              onKeyDown={handleKeyDown}
              disabled={isEnsuring || disabled}
              onFocus={() => setIsDropdownOpen(true)}
              onClick={() => setIsDropdownOpen(true)}
            />
            {isDropdownOpen && inputRef.current && (
              <Callout
                target={inputRef.current}
                onDismiss={() => setIsDropdownOpen(false)}
                directionalHint={DirectionalHint.bottomLeftEdge}
                directionalHintFixed={true}
                isBeakVisible={false}
                gapSpace={4}
                preventDismissOnScroll={true}
                setInitialFocus={false}
                calloutMaxHeight={260}
                calloutWidth={inputRef.current.clientWidth || 320}
                className="adm-dropdown-callout"
                styles={{
                  root: { zIndex: 100000 },
                  calloutMain: {
                    borderRadius: '8px',
                    boxShadow: '0 10px 25px rgba(15, 23, 42, 0.18)',
                    border: '1px solid #cbd5e1',
                    overflow: 'hidden',
                    backgroundColor: '#ffffff',
                    display: 'flex',
                    flexDirection: 'column'
                  },
                }}
              >
                <div className={styles.optionsList} style={{ position: 'relative', top: 'auto', left: 'auto', right: 'auto', boxShadow: 'none', border: 'none', maxHeight: '100%' }}>
                  {isLoading ? (
                    <div className={styles.memberSuggestionLoading}>Đang tải người dùng...</div>
                  ) : (
                    filteredSuggestions.map((user) => (
                      <button
                        key={user.id ?? user.loginName ?? user.email ?? user.title}
                        type="button"
                        className={styles.memberSuggestionItem}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => void handleSelectSuggestion(user)}
                      >
                        <span className={styles.memberSuggestionName}>{user.title ?? user.email ?? user.loginName}</span>
                        {user.email && <span className={styles.memberSuggestionEmail}>{user.email}</span>}
                      </button>
                    ))
                  )}
                  {!isLoading && filteredSuggestions.length === 0 && (
                    <div className={styles.memberSuggestionEmpty}>Không có gợi ý phù hợp.</div>
                  )}
                </div>
              </Callout>
            )}
          </div>
        </div>
      )}
      {error && <span className={styles.fieldError}>{error}</span>}
      {members.length > 0 ? (
        <div className={styles.memberChips}>
          {members.map((member, index) => {
            const { name, code, initials } = parseUserInfo(member);
            const isPrimary = badgeVariant === 'primary';
            const avatarBg = isPrimary ? '#0078d4' : '#d97706';
            const pillBg = isPrimary ? '#eff6ff' : '#fffbe strain';
            const pillBgColor = isPrimary ? '#eff6ff' : '#fff7ed';
            const pillBorder = isPrimary ? '#bfdbfe' : '#fed7aa';
            const codeBg = isPrimary ? '#dbeafe' : '#ffedd5';
            const codeColor = isPrimary ? '#0078d4' : '#c2410c';

            return (
              <div
                key={`member-${member.id ?? member.loginName ?? member.email ?? member.title ?? index}`}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '4px 10px 4px 5px',
                  borderRadius: '20px',
                  backgroundColor: pillBgColor,
                  border: `1px solid ${pillBorder}`,
                  transition: 'all 0.15s ease-in-out',
                  boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
                  maxWidth: '100%',
                }}
              >
                <div
                  style={{
                    width: '24px',
                    height: '24px',
                    borderRadius: '50%',
                    backgroundColor: avatarBg,
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '10px',
                    fontWeight: 700,
                    flexShrink: 0,
                  }}
                >
                  {initials}
                </div>
                <span style={{ fontSize: '13px', fontWeight: 600, color: '#0f172a', whiteSpace: 'nowrap' }}>
                  {name}
                </span>
                {code && (
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      fontFamily: 'Consolas, Monaco, monospace',
                      padding: '1px 6px',
                      borderRadius: '4px',
                      backgroundColor: codeBg,
                      color: codeColor,
                      whiteSpace: 'nowrap',
                      lineHeight: '1.3',
                    }}
                  >
                    {code}
                  </span>
                )}
                {!disabled && (
                  <button
                    type="button"
                    title="Xóa thành viên"
                    onClick={() => handleRemoveMember(index)}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      color: '#64748b',
                      cursor: 'pointer',
                      padding: '2px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: '50%',
                      marginLeft: '2px',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = '#f1f5f9';
                      e.currentTarget.style.color = '#ef4444';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = 'transparent';
                      e.currentTarget.style.color = '#64748b';
                    }}
                  >
                    <Icon iconName="Cancel" style={{ fontSize: '10px' }} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : disabled ? (
        <div style={{ fontSize: '14px', color: '#605e5c', paddingTop: '4px' }}>Chưa có thông tin.</div>
      ) : null}
    </div>
  );
};

function parseUserInfo(member: IUserInfo): { name: string; code: string; initials: string } {
  let name = member.displayName || '';
  let code = member.loginName || member.email || '';

  if (!name && member.title) {
    const match = member.title.match(/^(.*?)(?:\s*\((.*?)\))?$/);
    if (match) {
      name = match[1].trim();
      if (!code && match[2]) {
        code = match[2].trim();
      }
    } else {
      name = member.title;
    }
  }

  if (!name) {
    name = String(member.id || 'N/A');
  }

  const parts = name.trim().split(/\s+/);
  let initials = 'U';
  if (parts.length === 1) {
    initials = parts[0].substring(0, 2).toUpperCase();
  } else if (parts.length > 1) {
    initials = (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  return { name, code, initials };
}

function normalizeIdentifier(value: string): string {
  return value.trim().toLowerCase().replace(/^i:0#.f\|membership\|/, '');
}

export default MembersPicker;
