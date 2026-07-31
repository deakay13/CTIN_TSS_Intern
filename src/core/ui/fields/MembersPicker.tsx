import * as React from 'react';
import { useState } from 'react';
import { Icon } from '@fluentui/react/lib/Icon';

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

  const wrapperClassName = [styles.fieldGroup, styles.fieldGroupFull, className].filter(Boolean).join(' ');
  const inputClassName = [styles.inputControl, error ? styles.inputControlError : ''].filter(Boolean).join(' ');

  return (
    <div className={wrapperClassName}>
      {label && <label className={styles.fieldLabel}>{label}</label>}
      {!disabled && (
        <div className={styles.memberPickerInputRow}>
          <div className={styles.memberInputWrapper}>
            <input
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
              onBlur={() => setTimeout(() => setIsDropdownOpen(false), 150)}
            />
            {isDropdownOpen && (
              <div className={styles.memberSuggestions}>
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
            )}
          </div>
        </div>
      )}
      {error && <span className={styles.fieldError}>{error}</span>}
      {members.length > 0 ? (
        <div className={styles.memberChips}>
          {members.map((member, index) => (
            <span key={`member-${member.id ?? member.loginName ?? member.email ?? member.title ?? index}`} className={styles.memberChip}>
              <Icon iconName="Contact" className={styles.memberChipIcon} />
              <span className={styles.memberChipText}>{member.title ?? member.displayName ?? member.email ?? member.loginName}</span>
              {!disabled && (
                <button type="button" className={styles.memberChipRemove} onClick={() => handleRemoveMember(index)}>
                  <Icon iconName="Cancel" />
                </button>
              )}
            </span>
          ))}
        </div>
      ) : disabled ? (
        <div style={{ fontSize: '14px', color: '#605e5c', paddingTop: '4px' }}>Chưa có thông tin.</div>
      ) : null}
    </div>
  );
};

function normalizeIdentifier(value: string): string {
  return value.trim().toLowerCase().replace(/^i:0#.f\|membership\|/, '');
}

export default MembersPicker;
