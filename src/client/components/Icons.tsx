import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

export function BladeMarkIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.85} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M4 20L19 5" />
      <path d="M14.5 5H19V9.5" />
      <path d="M4 12H8" />
      <path d="M16 18H20" />
    </svg>
  );
}

export function SoundOnIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M11 5L6 9H3V15H6L11 19V5Z" />
      <path d="M15.5 8.5C16.8 9.8 16.8 14.2 15.5 15.5" />
      <path d="M18.5 6C21 8.5 21 15.5 18.5 18" />
    </svg>
  );
}

export function SoundOffIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M11 5L6 9H3V15H6L11 19V5Z" />
      <path d="M16 9L21 15" />
      <path d="M21 9L16 15" />
    </svg>
  );
}

export function TrophyIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M8 21H16" />
      <path d="M12 17V21" />
      <path d="M7 4H17V10C17 12.8 14.8 15 12 15C9.2 15 7 12.8 7 10V4Z" />
      <path d="M7 6H4V8C4 9.7 5.3 11 7 11" />
      <path d="M17 6H20V8C20 9.7 18.7 11 17 11" />
    </svg>
  );
}

export function CalendarIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3V7" />
      <path d="M8 3V7" />
      <path d="M3 10H21" />
    </svg>
  );
}

export function CommentShareIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M21 12C21 16.4 17 20 12 20C10.4 20 8.9 19.6 7.6 19L3 20L4.3 15.8C3.5 14.7 3 13.4 3 12C3 7.6 7 4 12 4C17 4 21 7.6 21 12Z" />
      <path d="M8 12H16" />
      <path d="M12 8V16" />
    </svg>
  );
}

export function BadgeFlairIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="12" cy="9" r="5" />
      <path d="M9.5 13.5L8 21L12 18.8L16 21L14.5 13.5" />
    </svg>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4C3.4 15 3 14.6 3 14V4C3 3.4 3.4 3 4 3H14C14.6 3 15 3.4 15 4V5" />
    </svg>
  );
}
