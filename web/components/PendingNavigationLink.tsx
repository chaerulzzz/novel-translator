"use client";

import Link from "next/link";
import { useState, type MouseEvent, type ReactNode } from "react";

export function PendingNavigationLink({
  href,
  className,
  loadingLabel = "Loading...",
  children,
}: {
  href: string;
  className?: string;
  loadingLabel?: ReactNode;
  children: ReactNode;
}) {
  const [isPending, setIsPending] = useState(false);

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.altKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.currentTarget.target === "_blank"
    ) {
      return;
    }

    setIsPending(true);
  }

  return (
    <Link
      href={href}
      onClick={handleClick}
      aria-busy={isPending}
      className={`${className ?? ""} ${isPending ? "cursor-wait opacity-80" : ""}`}
    >
      <span className="inline-flex items-center justify-center gap-2">
        {isPending ? (
          <>
            <span
              aria-hidden="true"
              className="h-3 w-3 shrink-0 animate-spin rounded-full border border-current border-t-transparent"
            />
            <span>{loadingLabel}</span>
          </>
        ) : (
          children
        )}
      </span>
    </Link>
  );
}
