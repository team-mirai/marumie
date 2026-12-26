"use client";
import "client-only";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

const CARD_FLASH_MS = 1800;
const CARD_SCROLL_OFFSET = 120;

interface RowsFilter {
  groupId: string;
  nonce: number;
}

interface CrossLinkValue {
  flashedCardId: string | null;
  rowsFilter: RowsFilter | null;
  showCard: (groupId: string) => void;
  showRows: (groupId: string) => void;
  clearRowsFilter: () => void;
}

const CrossLinkContext = createContext<CrossLinkValue | null>(null);

export function useResearchFundCrossLink(): CrossLinkValue {
  const value = useContext(CrossLinkContext);
  if (!value) throw new Error("ResearchFundCrossLinkProvider の外では使えません");
  return value;
}

export function ResearchFundCrossLinkProvider({ children }: { children: React.ReactNode }) {
  const [flashedCardId, setFlashedCardId] = useState<string | null>(null);
  const [rowsFilter, setRowsFilter] = useState<RowsFilter | null>(null);
  const cardTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (cardTimer.current) clearTimeout(cardTimer.current);
    },
    [],
  );

  const showCard = useCallback((groupId: string) => {
    const card = document.getElementById(`highlight-${groupId}`);
    if (!card) return;
    window.scrollTo({
      top: card.getBoundingClientRect().top + window.scrollY - CARD_SCROLL_OFFSET,
      behavior: "smooth",
    });
    setFlashedCardId(groupId);
    if (cardTimer.current) clearTimeout(cardTimer.current);
    cardTimer.current = setTimeout(() => setFlashedCardId(null), CARD_FLASH_MS);
  }, []);

  const showRows = useCallback((groupId: string) => {
    setRowsFilter((previous) => ({ groupId, nonce: (previous?.nonce ?? 0) + 1 }));
  }, []);

  const clearRowsFilter = useCallback(() => setRowsFilter(null), []);

  const value = useMemo(
    () => ({ flashedCardId, rowsFilter, showCard, showRows, clearRowsFilter }),
    [flashedCardId, rowsFilter, showCard, showRows, clearRowsFilter],
  );

  return <CrossLinkContext.Provider value={value}>{children}</CrossLinkContext.Provider>;
}

export function ResearchFundHighlightRow({
  groupId,
  className,
  children,
}: {
  groupId: string;
  className: string;
  children: React.ReactNode;
}) {
  const { flashedCardId } = useResearchFundCrossLink();
  const flashed = flashedCardId === groupId;
  return (
    <article
      id={`highlight-${groupId}`}
      data-flashed={flashed}
      className={`${className} transition-[background-color,box-shadow] duration-[400ms] ${
        flashed ? "bg-[#E2F6F3] shadow-[0_0_0_12px_#E2F6F3]" : ""
      }`}
    >
      {children}
    </article>
  );
}

const noopSubscribe = () => () => {};

export function ResearchFundGroupRowsLink({
  groupId,
  className,
  children,
}: {
  groupId: string;
  className: string;
  children: React.ReactNode;
}) {
  const { showRows } = useResearchFundCrossLink();
  // why: SSR した HTML のボタンは、React のハイドレーションが終わるまで押しても onClick が呼ばれない
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  return (
    <button
      type="button"
      disabled={!hydrated}
      onClick={() => showRows(groupId)}
      className={`enabled:cursor-pointer ${className}`}
    >
      {children}
    </button>
  );
}
