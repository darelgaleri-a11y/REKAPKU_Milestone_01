import type { ReactNode } from "react";

type Props = {
  tone?: "blue" | "green" | "amber" | "red" | "neutral";
  children: ReactNode;
};

export default function StatusPill({ tone = "neutral", children }: Props) {
  return <span className={`status-pill ${tone}`}>{children}</span>;
}
