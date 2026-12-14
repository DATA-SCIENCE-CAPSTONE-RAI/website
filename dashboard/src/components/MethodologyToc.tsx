"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DOCS_URL, SECTIONS, glossary, type SectionId } from "@/lib/glossary";

/** Section list and search. `heading` = false leaves out the big "Methodology" title (phone menu). */
export function MethodologyToc({ heading = true }: { heading?: boolean }) {
  const [current, setCurrent] = useState<SectionId>(SECTIONS[0].id);
  const [query, setQuery] = useState("");
  const terms = useMemo(() => glossary(), []);
  const q = query.trim().toLowerCase();
  const sections = q ? SECTIONS.filter((section) => section.title.toLowerCase().includes(q)) : SECTIONS;
  const matches = q
    ? terms.filter((item) => `${item.term} ${item.text}`.toLowerCase().includes(q)).slice(0, 8)
    : [];

  useEffect(() => {
    const hash = window.location.hash.replace("#", "");
    if (SECTIONS.some((section) => section.id === hash)) setCurrent(hash as SectionId);

    const nodes = SECTIONS.map((section) => document.getElementById(section.id)).filter(
      (node): node is HTMLElement => node !== null,
    );
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        const id = visible?.target.id;
        if (id && SECTIONS.some((section) => section.id === id)) setCurrent(id as SectionId);
      },
      { rootMargin: "-15% 0px -55% 0px", threshold: [0.1, 0.25, 0.5] },
    );
    for (const node of nodes) observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <nav aria-label="On this page" className="flex h-full flex-col">
      {heading ? <p className="px-3 text-2xl font-semibold uppercase tracking-wide text-ink">Methodology</p> : null}
      <label className={`${heading ? "mt-4" : ""} block px-3`}>
        <span className="sr-only">Search this page</span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search"
          className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink"
        />
      </label>
      <ul className="mt-3 space-y-0.5">
        {sections.map((section) => {
          const active = current === section.id;
          return (
            <li key={section.id}>
              <a
                href={`#${section.id}`}
                aria-current={active ? "true" : undefined}
                onClick={() => setCurrent(section.id)}
                className={
                  active
                    ? "block rounded-lg bg-[#eef3f8] px-3 py-2 text-sm font-medium text-ink"
                    : "block rounded-lg px-3 py-2 text-sm text-muted hover:bg-[#f7f9fc] hover:text-ink"
                }
              >
                <span className="mr-2 tabular-nums text-muted">{SECTIONS.findIndex((item) => item.id === section.id) + 1}.</span>
                {section.title}
              </a>
            </li>
          );
        })}
      </ul>
      {q && matches.length > 0 ? (
        <div className="mt-4">
          <p className="px-3 text-xs font-semibold uppercase tracking-wide text-muted">Terms</p>
          <ul className="mt-1 space-y-0.5">
            {matches.map((item) => (
              <li key={item.id}>
                <a href={`#term-${item.id}`} className="block rounded-lg px-3 py-2 text-sm text-ink hover:bg-[#f7f9fc]">
                  {item.term}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {q && sections.length === 0 && matches.length === 0 ? (
        <p className="mt-3 px-3 text-sm text-muted">No matches.</p>
      ) : null}
      <a
        href={DOCS_URL}
        target="_blank"
        rel="noreferrer"
        className="mt-6 px-3 text-sm text-[#0B5CAB] underline underline-offset-4"
      >
        Full guide
      </a>
    </nav>
  );
}

/**
 * Phones and small tablets: the section list as a menu bar that stays at the top of the screen
 * (the sidebar would take most of the width). Choosing a section closes it.
 */
export function MethodologyMobileToc() {
  const menu = useRef<HTMLDetailsElement>(null);
  return (
    <details
      ref={menu}
      className="group sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur lg:hidden"
      onClick={(event) => {
        if ((event.target as HTMLElement).closest("a[href^='#']") && menu.current) menu.current.open = false;
      }}
    >
      <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-3 text-sm font-medium text-ink [&::-webkit-details-marker]:hidden">
        <span>On this page</span>
        <span aria-hidden className="text-muted transition-transform group-open:rotate-180">
          ▾
        </span>
      </summary>
      <div className="max-h-[70vh] overflow-y-auto px-2 pb-4">
        <MethodologyToc heading={false} />
      </div>
    </details>
  );
}
