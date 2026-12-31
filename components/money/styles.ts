import type { CSSProperties } from "react";
import type { Liquidity } from "@/lib/engine/ledger";

export const LIQUIDITY_LABEL: Record<Liquidity, string> = {
  liquid: "Liquid",
  long_term: "Long-Term",
  invested: "Invested",
};

export const cardStyle: CSSProperties = {
  borderRadius: "24px",
  border: "1px solid #ECE7DC",
  background: "#FFFFFF",
};

export const inputStyle: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "12px 14px",
  borderRadius: "14px",
  border: "1px solid #DAD6CB",
  fontSize: "15px",
  fontFamily: "inherit",
};

export const labelStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "6px",
  fontSize: "13px",
  fontWeight: 600,
  color: "#5B6661",
};

export const primaryButtonStyle: CSSProperties = {
  border: 0,
  borderRadius: "999px",
  minHeight: "44px",
  padding: "10px 18px",
  background: "#F2B544",
  color: "#1B1B1F",
  fontWeight: 700,
  cursor: "pointer",
};

export const secondaryButtonStyle: CSSProperties = {
  ...primaryButtonStyle,
  background: "#FFFFFF",
  border: "1px solid #DAD6CB",
};
