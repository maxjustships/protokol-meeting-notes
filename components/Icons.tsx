import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function baseProps({ size = 16, ...props }: IconProps) {
  return {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    focusable: false,
    ...props,
  };
}

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="34"
      height="34"
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="64" height="64" rx="15" fill="#F7EFDF" />
      <path
        d="M22 46V18h20v28"
        fill="none"
        stroke="#17382F"
        strokeWidth="5.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function DocumentMark({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="92"
      height="108"
      viewBox="0 0 96 112"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <rect
        x="20"
        y="13"
        width="56"
        height="86"
        rx="6"
        transform="rotate(-5 20 13)"
        fill="#F7EFE0"
        stroke="#DED0B8"
      />
      <path
        d="M42 8h30l14 14v67a6 6 0 0 1-6 6H42a6 6 0 0 1-6-6V14a6 6 0 0 1 6-6z"
        fill="#FFFDF8"
        stroke="#CDBDA2"
      />
      <path d="M72 8v10a4 4 0 0 0 4 4h10" fill="#F7EFE0" stroke="#CDBDA2" />
      <path
        d="M48 38h29M48 49h29M48 60h18"
        stroke="#2B5A47"
        strokeWidth="1.8"
        strokeLinecap="round"
        opacity=".72"
      />
      <path d="M48 73h16" stroke="#B94F2B" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function ArrowUpRightIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M7 17L17 7" />
      <path d="M8 7h9v9" />
    </svg>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
      <path d="M5 15.5V6a2 2 0 012-2h9.5" />
    </svg>
  );
}

export function DownloadIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M12 3.5v11.5" />
      <path d="M7.5 10.5L12 15l4.5-4.5" />
      <path d="M4.5 20h15" />
    </svg>
  );
}

export function ShareIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <circle cx="17.5" cy="5.5" r="2.4" />
      <circle cx="6.5" cy="12" r="2.4" />
      <circle cx="17.5" cy="18.5" r="2.4" />
      <path d="M8.7 10.9l6.6-4.1M8.7 13.1l6.6 4.1" />
    </svg>
  );
}

export function AlertIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v6" />
      <circle cx="12" cy="16.7" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <svg {...baseProps(props)}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}
