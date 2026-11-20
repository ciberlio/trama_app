export function BrandMark({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect x="2" y="2" width="32" height="32" rx="10" fill="#FAF4EB" stroke="#EE7C2B" strokeWidth="2" />
      <path
        d="M11 13C15 10 21 10 25 13M11 13C11 19 14 23 18 25M25 13C25 19 22 23 18 25M11 13L18 18L25 13M18 18V25"
        stroke="#463F39"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="11" cy="13" r="2.7" fill="#EE7C2B" />
      <circle cx="25" cy="13" r="2.7" fill="#48A788" />
      <circle cx="18" cy="18" r="2.8" fill="#463F39" />
      <circle cx="18" cy="25" r="2.7" fill="#EE7C2B" />
    </svg>
  );
}
