import type { ReactNode } from 'react';

export type IconProps = {
  size?: number;
  className?: string;
  strokeWidth?: number;
};

function Svg({ size = 18, className, strokeWidth = 1.7, children }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export const IconUpload = (props: IconProps) => (
  <Svg {...props}>
    <path d="M12 15.5V4.5" />
    <path d="m8.25 8.25 3.75-3.75 3.75 3.75" />
    <path d="M4.5 15v3a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-3" />
  </Svg>
);

export const IconMusic = (props: IconProps) => (
  <Svg {...props}>
    <path d="M9 18V6.5l10-2V16" />
    <circle cx="6.5" cy="18" r="2.5" />
    <circle cx="16.5" cy="16" r="2.5" />
  </Svg>
);

export const IconFilm = (props: IconProps) => (
  <Svg {...props}>
    <rect x="3" y="5" width="18" height="14" rx="2.5" />
    <path d="M10.5 9.75 14.5 12l-4 2.25z" />
  </Svg>
);

export const IconSearch = (props: IconProps) => (
  <Svg {...props}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4 4" />
  </Svg>
);

export const IconChevronDown = (props: IconProps) => (
  <Svg {...props}>
    <path d="m6 9.5 6 6 6-6" />
  </Svg>
);

export const IconCheck = (props: IconProps) => (
  <Svg {...props}>
    <path d="m4.75 12.5 5 5L19.5 7" />
  </Svg>
);

export const IconCopy = (props: IconProps) => (
  <Svg {...props}>
    <rect x="9" y="9" width="11" height="11" rx="2.5" />
    <path d="M15 5.5A2.5 2.5 0 0 0 12.5 3h-6A2.5 2.5 0 0 0 4 5.5v6A2.5 2.5 0 0 0 6.5 14" />
  </Svg>
);

export const IconDownload = (props: IconProps) => (
  <Svg {...props}>
    <path d="M12 4.5v11" />
    <path d="m7.5 11 4.5 4.5 4.5-4.5" />
    <path d="M4.5 19.5h15" />
  </Svg>
);

export const IconClose = (props: IconProps) => (
  <Svg {...props}>
    <path d="m6.5 6.5 11 11M17.5 6.5l-11 11" />
  </Svg>
);

export const IconAlert = (props: IconProps) => (
  <Svg {...props}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.75V13" />
    <path d="M12 16.35v.1" />
  </Svg>
);

export const IconKey = (props: IconProps) => (
  <Svg {...props}>
    <circle cx="8" cy="15" r="3.5" />
    <path d="m10.75 12.5 8-8" />
    <path d="m15.5 7.75 2.25 2.25" />
    <path d="m18 5.25 2.25 2.25" />
  </Svg>);

export const IconSpinner = (props: IconProps) => (
  <Svg {...props}>
    <path d="M12 3.75a8.25 8.25 0 1 0 8.25 8.25" />
  </Svg>
);

export const IconClock = (props: IconProps) => (
  <Svg {...props}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 1.8" />
  </Svg>
);

export const IconFileText = (props: IconProps) => (
  <Svg {...props}>
    <path d="M13.75 3.5H7.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8.25z" />
    <path d="M13.75 3.5v4.75H18.5" />
    <path d="M9 12.5h6M9 16h4" />
  </Svg>
);

export const IconGlobe = (props: IconProps) => (
  <Svg {...props}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M3.5 12h17" />
    <path d="M12 3.5c2.15 2.3 3.25 5.2 3.25 8.5S14.15 18.2 12 20.5c-2.15-2.3-3.25-5.2-3.25-8.5S9.85 5.8 12 3.5Z" />
  </Svg>
);
