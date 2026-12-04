/**
 * @file packages/ui/src/components/studio-select-field.tsx
 * @description Reusable dropdown select built on @yuva-devlab/ui Select primitives.
 * @module @devlab-ai-studio/ui/studio-select-field
 */

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@yuva-devlab/ui";

export interface StudioSelectOption {
  value: string;
  label: string;
}

export interface StudioSelectFieldProps {
  /** Current selected value. */
  value: string;
  /** Change handler. */
  onValueChange: (value: string) => void;
  /** Options list. */
  options: StudioSelectOption[];
  /** Optional placeholder when empty. */
  placeholder?: string;
  /** Optional aria-label for accessibility. */
  ariaLabel?: string;
}

const EMPTY_OPTION_SENTINEL = "__studio_empty__";

/** Reusable dropdown list component wrapping @yuva-devlab/ui Select. */
export function StudioSelectField({
  value,
  onValueChange,
  options,
  placeholder,
  ariaLabel,
}: StudioSelectFieldProps) {
  const hasEmptyOption = options.some((o) => o.value === "");
  const selectValue = value === "" ? (hasEmptyOption ? EMPTY_OPTION_SENTINEL : undefined) : value;

  return (
    <Select
      value={selectValue}
      onValueChange={(next) => onValueChange(next === EMPTY_OPTION_SENTINEL ? "" : next)}
    >
      <SelectTrigger aria-label={ariaLabel}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => {
          const itemValue = option.value === "" ? EMPTY_OPTION_SENTINEL : option.value;
          return (
            <SelectItem key={itemValue} value={itemValue}>
              {option.label}
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}
