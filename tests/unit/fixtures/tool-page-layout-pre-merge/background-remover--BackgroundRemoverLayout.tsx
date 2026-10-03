import type { ReactNode } from "react";

export type BackgroundRemoverLayoutProps = {
  left: ReactNode;
  right: ReactNode;
};

export default function BackgroundRemoverLayout({
  left,
  right,
}: BackgroundRemoverLayoutProps) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.35fr)_380px] gap-8 items-start">
      <div className="min-w-0">{left}</div>
      <div className="xl:self-start">{right}</div>
    </div>
  );
}
