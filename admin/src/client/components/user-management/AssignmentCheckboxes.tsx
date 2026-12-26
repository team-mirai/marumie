"use client";
import "client-only";
import { Checkbox, Label } from "@/client/components/ui";
import { cn, toggleAssignment } from "@/client/lib";

export interface AssignmentOption {
  id: string;
  name: string;
}

interface AssignmentCheckboxesProps {
  idPrefix: string;
  ariaLabelPrefix: string;
  options: readonly AssignmentOption[];
  selectedIds: readonly string[];
  disabled: boolean;
  onChange: (selectedIds: string[]) => void;
  className?: string;
}

export function AssignmentCheckboxes({
  idPrefix,
  ariaLabelPrefix,
  options,
  selectedIds,
  disabled,
  onChange,
  className,
}: AssignmentCheckboxesProps) {
  return (
    <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-2", className)}>
      {options.map((option) => {
        const id = `${idPrefix}-${option.id}`;
        return (
          <div key={option.id} className="flex items-center gap-1.5">
            <Checkbox
              id={id}
              aria-label={`${ariaLabelPrefix}${option.name}`}
              checked={selectedIds.includes(option.id)}
              onCheckedChange={(checked) =>
                onChange(toggleAssignment(selectedIds, option.id, checked === true, options))
              }
              disabled={disabled}
            />
            <Label htmlFor={id} className="font-normal">
              {option.name}
            </Label>
          </div>
        );
      })}
    </div>
  );
}
