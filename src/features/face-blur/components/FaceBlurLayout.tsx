import type { ReactNode } from "react";

export interface FaceBlurLayoutProps {
  left: ReactNode;
  right: ReactNode;
}

export default function FaceBlurLayout({ left, right }: FaceBlurLayoutProps) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.45fr)_460px] gap-10 items-start">
      <div className="min-w-0">{left}</div>
      <div className="xl:self-start">{right}</div>
    </div>
  );
}
