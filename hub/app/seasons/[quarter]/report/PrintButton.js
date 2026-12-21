"use client";

export default function PrintButton() {
  return (
    <button
      type="button"
      className="accent min-h-11"
      onClick={() => window.print()}
    >
      Save as PDF
    </button>
  );
}
