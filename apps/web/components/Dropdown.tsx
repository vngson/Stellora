"use client";

import { useCallback, useState } from "react";
import { Select } from "@base-ui/react/select";
import Icon from "./Icon";

// Adapted from Faedra/Perlora's ui/select.tsx, using Stellora's CSS tokens/icons.
export default function Dropdown({
  options,
  value,
  defaultValue,
  onValueChange,
  id,
  name,
  className = "",
  disabled,
  "aria-label": ariaLabel,
}: {
  options: { value: string; label: string }[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  id?: string;
  name?: string;
  className?: string;
  disabled?: boolean;
  "aria-label"?: string;
}) {
  const [container, setContainer] = useState<HTMLDialogElement | null>(null);
  const attachTrigger = useCallback((node: HTMLButtonElement | null) => {
    // Native dialogs occupy the top layer; their menus must stay inside it.
    if (node) setContainer(node.closest("dialog"));
  }, []);
  return (
    <Select.Root
      items={options}
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => onValueChange?.(next ?? "")}
      name={name}
      modal={!container}
      disabled={disabled || !options.length}
    >
      <Select.Trigger
        ref={attachTrigger}
        id={id}
        aria-label={ariaLabel}
        className={`dropdown-trigger ${className}`}
      >
        <Select.Value
          className="dropdown-value"
          placeholder="Chưa có thiết bị"
        />
        <Select.Icon className="dropdown-chevron">
          <Icon name="chevron" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal container={container ?? undefined}>
        <Select.Positioner
          sticky
          sideOffset={4}
          className="dropdown-positioner"
        >
          <Select.Popup className="dropdown-popup">
            <Select.List className="dropdown-list">
              {options.map((option) => (
                <Select.Item
                  key={option.value}
                  value={option.value}
                  className="dropdown-item"
                >
                  <Select.ItemText>{option.label}</Select.ItemText>
                  <Select.ItemIndicator className="dropdown-check">
                    <Icon name="check" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
