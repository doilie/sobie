"use client";

export function Toast({
  message,
  wide,
  onUndo,
}: {
  message: string;
  wide: boolean;
  onUndo?: () => void;
}) {
  return (
    <div
      role="status"
      style={{
        position: "absolute",
        zIndex: 6,
        left: "50%",
        transform: "translateX(-50%)",
        bottom: wide ? "28px" : "84px",
        maxWidth: "calc(100% - 32px)",
        boxSizing: "border-box",
        display: "flex",
        alignItems: "center",
        gap: "10px",
        padding: "14px 18px",
        borderRadius: "18px",
        background: "#1B1B1F",
        color: "#FFFFFF",
        fontSize: "14px",
        fontWeight: 600,
        boxShadow: "0 12px 32px rgba(0,0,0,0.25)",
      }}
    >
      <svg
        width={22}
        height={22}
        viewBox="0 0 24 24"
        aria-hidden="true"
        fill="none"
        stroke="#F2B544"
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
      <span>{message}</span>
      {onUndo && (
        <button
          type="button"
          onClick={onUndo}
          style={{
            minHeight: "44px",
            marginLeft: "6px",
            padding: "0 14px",
            border: 0,
            borderRadius: "12px",
            background: "#F2B544",
            color: "#1B1B1F",
            fontFamily: "inherit",
            fontSize: "13px",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          Undo
        </button>
      )}
    </div>
  );
}
