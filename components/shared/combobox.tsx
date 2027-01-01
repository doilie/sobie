"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { inputStyle } from "@/components/money/styles";

export type ComboboxOption = { id: string; name: string };

const CREATE_ID = "__create__";

// A drop-in replacement for a plain <select> of { id, name } options (UX-1): type to filter,
// or focus and use the arrow keys/click to browse the full list like a select. Pass onCreate to
// also offer creating a brand-new option for whatever's typed when nothing matches (UX-2) - the
// caller owns actually creating it and calling onChange with the new id.
export function Combobox({
  options,
  value,
  onChange,
  onCreate,
  createLabel,
  placeholder,
  disabled,
}: {
  options: ComboboxOption[];
  value: string;
  onChange: (id: string) => void;
  onCreate?: (text: string) => void;
  createLabel?: (text: string) => string;
  placeholder?: string;
  disabled?: boolean;
}) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const selectedName = options.find((o) => o.id === value)?.name ?? "";

  const [query, setQuery] = useState(selectedName);
  // Separate from `query`: stays "" from focus until the user actually types, so clicking into
  // an already-filled field shows every option rather than just the one already picked.
  const [filterText, setFilterText] = useState("");
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const lastValueRef = useRef(value);
  // What `revert()` should fall back to on blur. NOT derived from the `value` prop at revert
  // time: every caller in this app writes a selection straight into a mutable formRef without
  // forcing a parent re-render (same pattern as the plain <select>s this replaces), so `value`
  // can easily still be stale when the user blurs right after picking something. `select()`
  // keeps this in lockstep with what was actually chosen, independent of whether the parent
  // ever re-renders.
  const committedNameRef = useRef(selectedName);

  // The selected id can change from outside this component (a fresh form, T086-style default
  // resyncing, or a parent re-render after this component's own onCreate flow) - reflect that
  // in the displayed text, but only while the field isn't mid-edit, so it doesn't clobber what's
  // being typed.
  useEffect(() => {
    if (value !== lastValueRef.current) {
      lastValueRef.current = value;
      committedNameRef.current = selectedName;
      if (document.activeElement !== inputRef.current) {
        setQuery(selectedName);
      }
    }
  }, [value, selectedName]);

  const normalizedFilter = filterText.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      normalizedFilter
        ? options.filter((o) => o.name.toLowerCase().includes(normalizedFilter))
        : options,
    [options, normalizedFilter],
  );
  const canCreate =
    !!onCreate &&
    filterText.trim().length > 0 &&
    !options.some((o) => o.name.trim().toLowerCase() === normalizedFilter);
  const rows = canCreate
    ? [...filtered, { id: CREATE_ID, name: filterText.trim() }]
    : filtered;

  function select(opt: ComboboxOption) {
    if (opt.id === CREATE_ID) {
      onCreate?.(opt.name);
      setFilterText("");
      setOpen(false);
      return;
    }
    lastValueRef.current = opt.id;
    committedNameRef.current = opt.name;
    onChange(opt.id);
    setQuery(opt.name);
    setFilterText("");
    setOpen(false);
  }

  function revert() {
    setQuery(committedNameRef.current);
    setFilterText("");
    setOpen(false);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setHighlighted(0);
        return;
      }
      setHighlighted((h) => Math.min(h + 1, rows.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlighted((h) => Math.max(h - 1, 0));
    } else if (e.key === "Enter") {
      if (open && rows[highlighted]) {
        e.preventDefault();
        select(rows[highlighted]);
      }
    } else if (e.key === "Escape") {
      if (open) {
        // Close just the listbox first - don't let the FormSheet dialog's own Escape-to-close
        // handler see this keystroke too.
        e.stopPropagation();
        revert();
      }
    }
  }

  return (
    <div style={{ position: "relative" }}>
      <input
        ref={inputRef}
        style={inputStyle}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          open && rows[highlighted] ? `${listId}-${highlighted}` : undefined
        }
        disabled={disabled}
        placeholder={placeholder}
        value={query}
        onFocus={(e) => {
          setOpen(true);
          setFilterText("");
          e.target.select();
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setFilterText(e.target.value);
          setOpen(true);
          setHighlighted(0);
        }}
        onKeyDown={handleKeyDown}
        onBlur={revert}
      />
      {open && rows.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          style={{
            position: "absolute",
            top: "calc(100% + 4px)",
            left: 0,
            right: 0,
            zIndex: 20,
            margin: 0,
            padding: "6px",
            listStyle: "none",
            background: "#FFFFFF",
            border: "1px solid #E4DFD3",
            borderRadius: "14px",
            maxHeight: "220px",
            overflowY: "auto",
            boxShadow: "0 8px 24px rgba(58, 54, 48, 0.12)",
          }}
        >
          {rows.map((opt, idx) => (
            <li
              key={opt.id}
              id={`${listId}-${idx}`}
              role="option"
              aria-selected={idx === highlighted}
              // Not a click/blur race: preventDefault here keeps focus on the input, so the
              // input's onBlur (which would otherwise revert the typed text) never fires.
              onMouseDown={(e) => {
                e.preventDefault();
                select(opt);
              }}
              onMouseEnter={() => setHighlighted(idx)}
              style={{
                padding: "8px 10px",
                borderRadius: "10px",
                fontSize: "14px",
                cursor: "pointer",
                background: idx === highlighted ? "#FAEAD3" : "transparent",
                color: opt.id === CREATE_ID ? "#3D6F40" : "#3A3630",
              }}
            >
              {opt.id === CREATE_ID
                ? (createLabel?.(opt.name) ?? `Create "${opt.name}"`)
                : opt.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
