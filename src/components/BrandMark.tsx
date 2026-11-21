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
        d="M10 12H26M18 12V26M12.5 18.5H23.5"
        stroke="#463F39"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="10" cy="12" r="2.7" fill="#EE7C2B" />
      <circle cx="26" cy="12" r="2.7" fill="#2A9D8F" />
      <circle cx="18" cy="18.5" r="2.5" fill="#463F39" />
      <circle cx="18" cy="26" r="2.7" fill="#EE7C2B" />
    </svg>
  );
}
