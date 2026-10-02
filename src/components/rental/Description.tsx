"use client";

import { useState } from "react";

export default function Description({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const long = text.length > 520;
  return (
    <div>
      <p className={`whitespace-pre-line text-[15px] leading-7 text-body ${long && !expanded ? "line-clamp-6" : ""}`}>{text}</p>
      {long && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-2 text-sm font-semibold underline underline-offset-2 hover:text-scarlet"
        >
          {expanded ? "Show less" : "Read more"}
        </button>
      )}
    </div>
  );
}
