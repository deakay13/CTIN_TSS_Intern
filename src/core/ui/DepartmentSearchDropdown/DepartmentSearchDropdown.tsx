import * as React from "react";
import styles from "./DepartmentSearchDropdown.module.scss";
import { Icon } from "@fluentui/react";

export interface DepartmentOption {
    label: string;
    value: string;
    subtitle?: string;
}

interface DepartmentSearchDropdownProps {
    label?: string;
    placeholder?: string;
    value: string | null;
    options: DepartmentOption[];
    onChange: (value: string | null) => void;
    noOptionsText?: string;
    disabled?: boolean;
    error?: string;
    searchPlaceholder?: string;
}

const DepartmentSearchDropdown: React.FC<DepartmentSearchDropdownProps> = ({
    label,
    placeholder = "Chọn phòng ban...",
    value,
    options,
    onChange,
    noOptionsText = "Không tìm thấy phòng ban",
    disabled = false,
    error,
    searchPlaceholder = "Tìm kiếm phòng ban...",
}) => {
    const [isOpen, setIsOpen] = React.useState(false);
    const [searchText, setSearchText] = React.useState("");
    const [filteredList, setFilteredList] = React.useState<DepartmentOption[]>(
        [],
    );
    const dropdownRef = React.useRef<HTMLDivElement>(null);

    React.useEffect(() => {
        if (!searchText.trim()) {
            setFilteredList(options);
        } else {
            const lower = searchText.toLowerCase();
            const result = options.filter((dept) => {
                const labelMatch = dept.label?.toLowerCase().includes(lower);
                const subtitleMatch = dept.subtitle?.toLowerCase().includes(lower);
                const valueMatch = dept.value?.toLowerCase().includes(lower);
                return labelMatch || subtitleMatch || valueMatch;
            });
            setFilteredList(result);
        }
    }, [options, searchText]);

    React.useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (
                dropdownRef.current &&
                !dropdownRef.current.contains(event.target as Node)
            ) {
                setIsOpen(false);
                setSearchText("");
            }
        };

        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const selectedDepartment = React.useMemo(() => {
        if (!value) return null;
        return options.find((o) => o.value === value) || null;
    }, [options, value]);

    const handleToggleDropdown = () => {
        if (disabled) return;
        if (!isOpen) {
            setSearchText("");
            setFilteredList(options);
        }
        setIsOpen(!isOpen);
    };

    const handleSelectDepartment = (dept: DepartmentOption) => {
        onChange(dept.value);
        setIsOpen(false);
        setSearchText("");
    };

    const handleClearSelection = (e: React.MouseEvent) => {
        e.stopPropagation();
        onChange(null);
        setSearchText("");
    };

    const handleSearchInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setSearchText(e.target.value);
    };

    return (
        <div className={styles.departmentDropdown} ref={dropdownRef}>
            {label && <label className={styles.label}>{label}</label>}

            <div
                className={`${styles.control} ${disabled ? styles.disabled : ""} ${error ? styles.controlError : ""
                    }`}
                onClick={handleToggleDropdown}
            >
                <div className={styles.displayValue}>
                    {selectedDepartment ? (
                        selectedDepartment.label
                    ) : (
                        <span className={styles.placeholder}>{placeholder}</span>
                    )}
                </div>

                <div className={styles.actions}>
                    {selectedDepartment && !disabled && (
                        <button
                            type="button"
                            className={styles.clearBtn}
                            onClick={handleClearSelection}
                        >
                            ×
                        </button>
                    )}
                    <span className={`${styles.arrow} ${isOpen ? styles.arrowOpen : ""}`}>
                        <Icon iconName="ChevronDown" />
                    </span>
                </div>
            </div>

            {isOpen && (
                <div
                    className={styles.dropdownMenu}
                    onClick={(e) => e.stopPropagation()}
                >
                    <input
                        type="text"
                        className={styles.searchInput}
                        placeholder={searchPlaceholder}
                        value={searchText}
                        onChange={handleSearchInputChange}
                        autoFocus
                    />
                    <div className={styles.optionsList}>
                        {filteredList.length === 0 ? (
                            <div className={styles.noResults}>{noOptionsText}</div>
                        ) : (
                            filteredList.map((dept, index) => (
                                <div
                                    key={`${dept.value}-${index}`}
                                    className={`${styles.optionItem} ${dept.value === value ? styles.selected : ""
                                        }`}
                                    onClick={() => handleSelectDepartment(dept)}
                                >
                                    <div className={styles.optionName}>{dept.label}</div>
                                    {dept.subtitle && (
                                        <div className={styles.optionSubtitle}>{dept.subtitle}</div>
                                    )}
                                </div>
                            ))
                        )}
                    </div>
                </div>
            )}

            {error && <span className={styles.errorMessage}>{error}</span>}
        </div>
    );
};

export default DepartmentSearchDropdown;
