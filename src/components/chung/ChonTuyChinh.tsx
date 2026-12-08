import React, { useState, useEffect, useRef, useMemo } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import { Portal } from './CongDichChuyen';

export interface SelectOptionItem {
  value: string;
  label: string;
  disabled?: boolean;
  group?: string;
}

export interface CustomSelectChangeEvent {
  target: {
    value: string;
    name?: string;
    id?: string;
  };
  currentTarget: {
    value: string;
    name?: string;
    id?: string;
  };
}

export interface CustomSelectProps {
  value?: string | number | readonly string[];
  defaultValue?: string | number;
  onChange?: (e: CustomSelectChangeEvent) => void;
  onValueChange?: (value: string) => void;
  options?: SelectOptionItem[];
  children?: React.ReactNode;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  menuClassName?: string;
  id?: string;
  name?: string;
  title?: string;
  'aria-label'?: string;
}

function extractText(node: React.ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractText).join('');
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractText(node.props.children);
  }
  return '';
}

function parseChildrenToOptions(
  children: React.ReactNode,
  groupLabel?: string
): SelectOptionItem[] {
  const result: SelectOptionItem[] = [];
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement<Record<string, any>>(child)) return;

    if (child.type === React.Fragment) {
      result.push(...parseChildrenToOptions(child.props.children, groupLabel));
      return;
    }

    if (child.type === 'optgroup') {
      const label = typeof child.props.label === 'string' ? child.props.label : undefined;
      result.push(...parseChildrenToOptions(child.props.children, label));
      return;
    }

    if (child.type === 'option') {
      const text = extractText(child.props.children).trim();
      const rawVal = child.props.value !== undefined ? String(child.props.value) : text;
      result.push({
        value: rawVal,
        label: text || rawVal,
        disabled: Boolean(child.props.disabled),
        group: groupLabel,
      });
    }
  });
  return result;
}

export const CustomSelect: React.FC<CustomSelectProps> = ({
  value,
  defaultValue,
  onChange,
  onValueChange,
  options,
  children,
  placeholder,
  disabled = false,
  required = false,
  className = '',
  menuClassName = '',
  id,
  name,
  title,
  'aria-label': ariaLabel,
}) => {
  const [internalValue, setInternalValue] = useState<string>(
    defaultValue !== undefined ? String(defaultValue) : ''
  );
  const [isOpen, setIsOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{
    top: number;
    left: number;
    minWidth: number;
    openUp: boolean;
  }>({
    top: 0,
    left: 0,
    minWidth: 140,
    openUp: false,
  });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const parsedOptions = useMemo(() => {
    if (options && options.length > 0) return options;
    return parseChildrenToOptions(children);
  }, [options, children]);

  const currentValue =
    value !== undefined
      ? Array.isArray(value)
        ? String(value[0] ?? '')
        : String(value)
      : internalValue;

  const selectedOption = useMemo(
    () => parsedOptions.find((opt) => opt.value === currentValue) || parsedOptions[0],
    [parsedOptions, currentValue]
  );

  const displayLabel =
    parsedOptions.find((opt) => opt.value === currentValue)?.label ??
    placeholder ??
    selectedOption?.label ??
    '';

  const handleToggle = () => {
    if (disabled) return;
    if (isOpen) {
      setIsOpen(false);
      return;
    }

    const trigger = triggerRef.current;
    if (trigger) {
      const rect = trigger.getBoundingClientRect();
      const estimatedHeight = Math.min(264, parsedOptions.length * 36 + 16);
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUp = spaceBelow < estimatedHeight + 12 && rect.top > estimatedHeight;
      const minWidth = Math.max(Math.round(rect.width), 132);
      const maxWidth = Math.min(window.innerWidth - 16, Math.max(minWidth, 260));
      const left = Math.min(Math.max(8, rect.left), window.innerWidth - Math.min(minWidth, maxWidth) - 8);
      setMenuPos({
        top: openUp ? rect.top - 6 : rect.bottom + 6,
        left,
        minWidth,
        openUp,
      });
    }
    setIsOpen(true);
  };

  const handleSelect = (nextValue: string) => {
    if (value === undefined) {
      setInternalValue(nextValue);
    }
    onValueChange?.(nextValue);
    if (onChange) {
      const syntheticEvent: CustomSelectChangeEvent = {
        target: { value: nextValue, name, id },
        currentTarget: { value: nextValue, name, id },
      };
      onChange(syntheticEvent);
    }
    setIsOpen(false);
  };

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setIsOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    const handleViewportChange = (e: Event) => {
      if (e.type === 'scroll' && menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      setIsOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [isOpen]);

  // Clean up native-only classes (appearance-none, oversized pr-7/8/9 meant for native arrows)
  const normalizedTriggerClass = className
    .replace(/\bappearance-none\b/g, '')
    .replace(/\bpr-(?:7|8|9)\b/g, 'pr-2.5')
    .trim();

  // Group options preserving original order
  const groupedEntries = useMemo(() => {
    const entries: Array<{ type: 'group'; label: string } | { type: 'option'; item: SelectOptionItem }> = [];
    let lastGroup: string | undefined;
    for (const item of parsedOptions) {
      if (item.group && item.group !== lastGroup) {
        entries.push({ type: 'group', label: item.group });
        lastGroup = item.group;
      }
      entries.push({ type: 'option', item });
    }
    return entries;
  }, [parsedOptions]);

  return (
    <>
      {name && (
        <input
          type="hidden"
          name={name}
          value={currentValue}
          required={required}
          disabled={disabled}
        />
      )}

      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        title={title || displayLabel}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={handleToggle}
        className={`inline-flex items-center justify-between gap-2 text-left transition-all select-none ${
          disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
        } ${
          isOpen
            ? 'border-brand-500/80 dark:border-brand-400/80 ring-2 ring-brand-500/15'
            : ''
        } ${
          normalizedTriggerClass ||
          'h-9 px-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200'
        }`}
      >
        <span className="truncate min-w-0 flex-1">{displayLabel}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
            isOpen
              ? 'rotate-180 text-brand-600 dark:text-brand-400'
              : 'text-slate-400 dark:text-slate-500'
          }`}
        />
      </button>

      {isOpen && (
        <Portal>
          <div
            ref={menuRef}
            role="listbox"
            aria-label={ariaLabel || title || 'Danh sách lựa chọn'}
            style={{
              position: 'fixed',
              top: menuPos.top,
              left: menuPos.left,
              minWidth: menuPos.minWidth,
              maxWidth: 'calc(100vw - 16px)',
              transform: menuPos.openUp ? 'translateY(-100%)' : undefined,
            }}
            className={`z-[130] max-h-64 overflow-y-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 shadow-xl shadow-slate-900/10 dark:shadow-black/50 p-1.5 space-y-0.5 ${menuClassName}`}
          >
            {groupedEntries.length === 0 ? (
              <div className="px-3 py-2 text-xs text-slate-400 text-center">Không có dữ liệu</div>
            ) : (
              groupedEntries.map((entry, idx) => {
                if (entry.type === 'group') {
                  return (
                    <div
                      key={`grp-${idx}-${entry.label}`}
                      className="px-2.5 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 select-none"
                    >
                      {entry.label}
                    </div>
                  );
                }

                const opt = entry.item;
                const isSelected = opt.value === currentValue;
                return (
                  <button
                    key={`${opt.value}-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    disabled={opt.disabled}
                    onClick={() => !opt.disabled && handleSelect(opt.value)}
                    className={`w-full min-h-[32px] flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left transition-colors ${
                      opt.disabled
                        ? 'opacity-45 cursor-not-allowed text-slate-400'
                        : isSelected
                          ? 'bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 font-semibold cursor-pointer'
                          : 'text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-100/80 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white cursor-pointer'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && (
                      <Check className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 shrink-0" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </Portal>
      )}
    </>
  );
};

export default CustomSelect;
