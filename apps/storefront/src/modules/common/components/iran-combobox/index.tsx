"use client"

import { useEffect, useRef, useState } from "react"

export interface ComboboxOption {
  value: string
  label: string
}

interface IranComboboxProps {
  label: string
  placeholder: string
  options: ComboboxOption[]
  value: string
  onChange: (value: string) => void
  name: string
  required?: boolean
  disabled?: boolean
  error?: string
  dataTestid?: string
}

const IranCombobox = ({
  label,
  placeholder,
  options,
  value,
  onChange,
  name,
  required,
  disabled,
  error,
  dataTestid,
}: IranComboboxProps) => {
  const [isOpen, setIsOpen] = useState(false)
  const [search, setSearch] = useState("")
  const [highlightedIndex, setHighlightedIndex] = useState(-1)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const filteredOptions = options.filter((opt) =>
    opt.label.includes(search)
  )

  // Close on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false)
        setSearch("")
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  // Reset highlight when filtered list changes
  useEffect(() => {
    setHighlightedIndex(-1)
  }, [filteredOptions.length])

  const selectedLabel = options.find((o) => o.value === value)?.label || ""

  const handleSelect = (option: ComboboxOption) => {
    onChange(option.value)
    setIsOpen(false)
    setSearch("")
    inputRef.current?.blur()
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === "ArrowDown" || e.key === "Enter") {
        setIsOpen(true)
        e.preventDefault()
      }
      return
    }

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault()
        setHighlightedIndex((prev) =>
          prev < filteredOptions.length - 1 ? prev + 1 : 0
        )
        break
      case "ArrowUp":
        e.preventDefault()
        setHighlightedIndex((prev) =>
          prev > 0 ? prev - 1 : filteredOptions.length - 1
        )
        break
      case "Enter":
        e.preventDefault()
        if (highlightedIndex >= 0 && highlightedIndex < filteredOptions.length) {
          handleSelect(filteredOptions[highlightedIndex])
        }
        break
      case "Escape":
        e.preventDefault()
        setIsOpen(false)
        setSearch("")
        break
    }
  }

  // Scroll highlighted item into view
  useEffect(() => {
    if (highlightedIndex >= 0 && listRef.current) {
      const itemEl = listRef.current.children[highlightedIndex] as HTMLElement | null
      itemEl?.scrollIntoView({ block: "nearest" })
    }
  }, [highlightedIndex])

  return (
    <div className="flex flex-col w-full" ref={containerRef}>
      <label className="text-sm font-medium text-gray-700 mb-1.5 block text-right">
        {label}
        {required && <span className="text-rose-500 mr-0.5">*</span>}
      </label>
      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          name={name}
          readOnly={!isOpen}
          value={isOpen ? search : selectedLabel}
          placeholder={selectedLabel || placeholder}
          onFocus={() => {
            setIsOpen(true)
            setSearch("")
          }}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          autoComplete="off"
          className={`
            flex items-center w-full h-11 px-4 text-sm bg-white border rounded-xl
            transition-colors duration-150
            placeholder:text-gray-400
            ${disabled ? "opacity-50 cursor-not-allowed bg-gray-50" : "cursor-pointer"}
            ${
              error
                ? "border-rose-400 focus:ring-rose-200"
                : "border-gray-200 focus:ring-amber-200/60"
            }
            focus:outline-none focus:ring-2 focus:border-amber-400
            text-right
          `}
          data-testid={dataTestid}
        />
        {/* Chevron icon */}
        <div className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
          <svg
            className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
              isOpen ? "rotate-180" : ""
            }`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M19 9l-7 7-7-7"
            />
          </svg>
        </div>

        {/* Dropdown */}
        {isOpen && !disabled && (
          <div
            ref={listRef}
            className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-xl shadow-lg overflow-y-auto"
            style={{
              maxHeight: "min(260px, 40vh)",
            }}
            dir="rtl"
          >
            {filteredOptions.length === 0 ? (
              <div className="px-4 py-3 text-sm text-gray-400 text-center">
                نتیجه‌ای یافت نشد
              </div>
            ) : (
              filteredOptions.map((option, index) => {
                const isHighlighted = index === highlightedIndex
                const isSelected = option.value === value
                return (
                  <div
                    key={`${option.value}-${index}`}
                    className={`
                      flex items-center px-4 py-2.5 text-sm cursor-pointer select-none
                      transition-colors duration-75
                      ${
                        isHighlighted
                          ? "bg-amber-50 text-amber-900"
                          : isSelected
                            ? "bg-amber-50/50 text-gray-900"
                            : "text-gray-700 hover:bg-gray-50"
                      }
                    `}
                    onMouseDown={(e) => {
                      e.preventDefault()
                      handleSelect(option)
                    }}
                    onMouseEnter={() => setHighlightedIndex(index)}
                  >
                    <span className="truncate">{option.label}</span>
                    {isSelected && (
                      <span className="mr-auto text-amber-500">
                        <svg
                          className="w-4 h-4"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path
                            fillRule="evenodd"
                            d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                            clipRule="evenodd"
                          />
                        </svg>
                      </span>
                    )}
                  </div>
                )
              })
            )}
          </div>
        )}
      </div>
      {error && (
        <p className="text-xs text-rose-500 mt-1 text-right">{error}</p>
      )}
    </div>
  )
}

export default IranCombobox